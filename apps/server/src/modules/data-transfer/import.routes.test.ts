// D3-2 导入路由的集成测试：走真实 HTTP 与真实 multipart 上传，
// 覆盖成功导入、缺少文件、坏包、上传超限、字段名错误，以及导入期间业务请求被阻断。
// 应用装配顺序与 app/index.ts 保持一致：健康检查与导入路由挂在门禁之外，业务路由在门禁之内。
import express from 'express';
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { ZipFile } from 'yazl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ok } from '@daylight/contracts';
import { resolvePaths, type DataPaths } from '../../app/paths.js';
import { RequestGate } from '../../app/request-gate.js';
import { createGateMiddleware, errorHandler, notFound, requestId } from '../../app/middleware.js';
import { createDb, type DbHandle } from '../../infrastructure/database/client.js';
import { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { runMigrations } from '../../infrastructure/database/migrate.js';
import { createExportZip, DATABASE_ENTRY } from '../../infrastructure/backup/export.js';
import { readImportMarker } from '../../infrastructure/backup/import-marker.js';
import { createImportRouter, type ImportRouterOptions } from './import.routes.js';
import { ImportService } from './import.service.js';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';
const ATTACHMENT_PATH = '2026/01/pic.png';

interface ErrorPayload {
  success: boolean;
  error: { code: string; message: string };
}

async function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('condition was not met before timeout');
}

async function buildZip(zipPath: string, entries: [string, Buffer][]): Promise<string> {
  mkdirSync(dirname(zipPath), { recursive: true });
  const zip = new ZipFile();
  for (const [name, bytes] of entries) zip.addBuffer(bytes, name);
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(zipPath));
  return zipPath;
}

describe('import route', () => {
  let rootDir: string;
  let paths: DataPaths;
  let handle: DbHandle;
  let provider: DatabaseProvider;
  let gate: RequestGate;
  let service: ImportService;
  const servers: Server[] = [];
  // /test/slow 的真实事件序记录：用于断言「客户端断开只触发 close、不触发 finish」
  let slowFinished = false;
  let slowClosed = false;

  beforeEach(() => {
    rootDir = join(tmpdir(), `daylight-import-route-test-${randomUUID()}`);
    paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
    handle = createDb(paths.databaseFile);
    runMigrations(handle.db);

    const journalId = randomUUID();
    handle.sqlite
      .prepare(
        'INSERT INTO journal (id, date, content, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)',
      )
      .run(journalId, '2026-01-01', '导入路由', TIMESTAMP, TIMESTAMP);
    handle.sqlite
      .prepare(
        `INSERT INTO journal_attachment (id, journal_id, file_path, mime_type, file_size, created_at)
         VALUES (?, ?, ?, 'image/png', ?, ?)`,
      )
      .run(randomUUID(), journalId, ATTACHMENT_PATH, 5, TIMESTAMP);
    mkdirSync(join(paths.attachmentsDir, '2026', '01'), { recursive: true });
    writeFileSync(join(paths.attachmentsDir, ATTACHMENT_PATH), 'image');

    provider = new DatabaseProvider(handle);
    gate = new RequestGate();
    service = new ImportService(provider, paths);
  });

  afterEach(async () => {
    for (const server of servers.splice(0)) {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    if (provider.sqlite.open) provider.sqlite.close();
    rmSync(rootDir, { recursive: true, force: true });
  });

  // 装配顺序与 createApp 一致：导入路由在门禁之前，业务路由在门禁之后
  function buildTestApp(options: ImportRouterOptions = {}): express.Express {
    slowFinished = false;
    slowClosed = false;
    const app = express();
    app.use(express.json());
    app.use(requestId);

    app.get('/api/v1/health', (_req, res) => {
      res.json(ok({ status: 'ok' }));
    });
    app.use('/api/v1/import', createImportRouter(service, gate, options));

    app.use(createGateMiddleware(gate));
    app.get('/api/v1/journals', (_req, res) => {
      res.json(ok([]));
    });
    // 测试专用业务路由（位于门禁内），用于制造真实的事件序：
    // - boom：处理函数抛错 → errorHandler 返回 500，响应仍正常 finish
    // - slow：延迟响应，便于客户端中途断开，只触发 close 不触发 finish
    app.get('/api/v1/test/boom', (_req, _res, next) => {
      next(new Error('boom'));
    });
    app.get('/api/v1/test/slow', (_req, res) => {
      const timer = setTimeout(() => {
        if (!res.writableEnded && !res.destroyed) res.json(ok({ slow: true }));
      }, 400);
      res.once('finish', () => {
        slowFinished = true;
        clearTimeout(timer);
      });
      res.once('close', () => {
        slowClosed = true;
        clearTimeout(timer);
      });
    });

    app.use(notFound);
    app.use(errorHandler);
    return app;
  }

  async function startServer(options: ImportRouterOptions = {}): Promise<string> {
    const server = buildTestApp(options).listen(0, '127.0.0.1');
    servers.push(server);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('failed to bind test server');
    return `http://127.0.0.1:${address.port}`;
  }

  async function postPackage(baseUrl: string, bytes: Buffer, fieldName = 'file'): Promise<Response> {
    const form = new FormData();
    form.append(fieldName, new Blob([bytes]), 'package.zip');
    return fetch(`${baseUrl}/api/v1/import`, { method: 'POST', body: form });
  }

  // 导入成功或失败都必须清理上传文件与临时解压目录
  function expectNoUploadLeftovers(): void {
    expect(readdirSync(paths.importTmpDir)).toEqual([]);
    expect(readImportMarker(paths.importMarkerFile)).toBeNull();
  }

  it('RT1 returns 400 when the request carries no file', async () => {
    const baseUrl = await startServer();

    const response = await fetch(`${baseUrl}/api/v1/import`, {
      method: 'POST',
      body: new FormData(),
    });

    expect(response.status).toBe(400);
    const payload = (await response.json()) as ErrorPayload;
    expect(payload.success).toBe(false);
    expect(payload.error.code).toBe('VALIDATION_ERROR');
    expect(payload.error.message).toMatch(/no file provided/);
    expectNoUploadLeftovers();
    expect(readdirSync(paths.backupsDir)).toEqual([]);
  });

  it('RT2 imports a real exported package and cleans the uploaded file afterwards', async () => {
    const baseUrl = await startServer();
    // 用真实导出包做导入，等价于 export → import 往返
    const exported = await createExportZip(provider.sqlite, paths, { appVersion: '0.1.0' });

    const response = await postPackage(baseUrl, readFileSync(exported.zipFile));

    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      success: boolean;
      data: { attachmentCount: number; backupDir: string };
    };
    expect(payload.success).toBe(true);
    expect(payload.data.attachmentCount).toBe(1);
    expect(existsSync(payload.data.backupDir)).toBe(true);

    // 上传文件在 finally 中删除，临时解压目录与标记也都清理干净
    expectNoUploadLeftovers();
    expect(gate.current).toBe('idle');
    expect(provider.sqlite.prepare('SELECT COUNT(*) AS count FROM journal').get()).toEqual({ count: 1 });
    expect(readdirSync(paths.attachmentsDir)).toEqual(['2026']);
  });

  it('RT3 returns 400 for an invalid package and leaves the current data untouched', async () => {
    const baseUrl = await startServer();
    const zipFile = await buildZip(join(rootDir, 'package-no-manifest.zip'), [
      [DATABASE_ENTRY, Buffer.from('not really a database', 'utf8')],
    ]);

    const response = await postPackage(baseUrl, readFileSync(zipFile));

    expect(response.status).toBe(400);
    const payload = (await response.json()) as ErrorPayload;
    expect(payload.success).toBe(false);
    expect(payload.error.code).toBe('VALIDATION_ERROR');
    expect(payload.error.message).toMatch(/missing manifest/);

    expectNoUploadLeftovers();
    expect(gate.current).toBe('idle');
    expect(readdirSync(paths.backupsDir)).toEqual([]);
    expect(provider.sqlite.prepare('SELECT COUNT(*) AS count FROM journal').get()).toEqual({ count: 1 });
  });

  it('RT4 blocks business requests with 503 while importing and keeps health checks available', async () => {
    const baseUrl = await startServer();
    const exported = await createExportZip(provider.sqlite, paths, { appVersion: '0.1.0' });

    // 占住一个在途业务写请求：导入进入 importing 后必须等它排空
    const releaseBusiness = gate.begin('POST');
    const importing = postPackage(baseUrl, readFileSync(exported.zipFile));
    await waitFor(() => gate.current === 'importing');

    const business = await fetch(`${baseUrl}/api/v1/journals`);
    expect(business.status).toBe(503);
    const blocked = (await business.json()) as ErrorPayload;
    expect(blocked.error.code).toBe('SERVICE_UNAVAILABLE');

    const health = await fetch(`${baseUrl}/api/v1/health`);
    expect(health.status).toBe(200);

    releaseBusiness();
    const response = await importing;
    expect(response.status).toBe(200);
    expect(gate.current).toBe('idle');

    // 导入结束后业务请求恢复
    const resumed = await fetch(`${baseUrl}/api/v1/journals`);
    expect(resumed.status).toBe(200);
  });

  it('RT5 rejects an upload larger than the configured limit without importing', async () => {
    const baseUrl = await startServer({ maxUploadSize: 10 });

    const response = await postPackage(baseUrl, Buffer.from(`PK${'x'.repeat(100)}`, 'utf8'));

    expect(response.status).toBe(400);
    const payload = (await response.json()) as ErrorPayload;
    expect(payload.error.code).toBe('VALIDATION_ERROR');
    expect(payload.error.message).toMatch(/upload failed: LIMIT_FILE_SIZE/);

    // multer 会删掉写了一半的上传文件，不能留下垃圾
    expectNoUploadLeftovers();
    expect(readdirSync(paths.backupsDir)).toEqual([]);
  });

  it('RT6 rejects a file sent under an unexpected field name', async () => {
    const baseUrl = await startServer();
    const exported = await createExportZip(provider.sqlite, paths, { appVersion: '0.1.0' });

    const response = await postPackage(baseUrl, readFileSync(exported.zipFile), 'wrong');

    expect(response.status).toBe(400);
    const payload = (await response.json()) as ErrorPayload;
    expect(payload.error.code).toBe('VALIDATION_ERROR');
    expect(payload.error.message).toMatch(/upload failed: LIMIT_UNEXPECTED_FILE/);
    expectNoUploadLeftovers();
  });

  it(
    'RT7 keeps the gate counter at-most-once across real finish / error / close lifecycles',
    async () => {
      const baseUrl = await startServer();

      // 1) 三个正常请求：Node 对成功响应会先 finish 再 close（双触发路径）
      const normal = await Promise.all([
        fetch(`${baseUrl}/api/v1/journals`),
        fetch(`${baseUrl}/api/v1/journals`),
        fetch(`${baseUrl}/api/v1/journals`),
      ]);
      for (const response of normal) {
        expect(response.status).toBe(200);
        await response.json();
      }

      // 2) 处理函数抛错的请求：走 errorHandler 返回 500，响应仍正常 finish
      const failed = await fetch(`${baseUrl}/api/v1/test/boom`);
      expect(failed.status).toBe(500);
      await failed.json();

      // 3) 客户端中途断开：只触发 close，不触发 finish
      const controller = new AbortController();
      const pending = fetch(`${baseUrl}/api/v1/test/slow`, { signal: controller.signal });
      await new Promise((resolve) => setTimeout(resolve, 100));
      controller.abort();
      await expect(pending).rejects.toBeDefined();
      // 断开由客户端发起，服务端感知 close 是异步的，留出事件回传时间
      await waitFor(() => slowClosed);

      // 先确认真实事件序符合预期：断开只触发 close，不触发 finish。
      // 否则后面的「计数未泄漏」结论可能只是事件没触发导致的假绿。
      expect(slowClosed).toBe(true);
      expect(slowFinished).toBe(false);

      // 计数必须已归零：正数泄漏会让 acquire 永远等不到排空，负数泄漏会让 active === 0 永不成立
      const entered = await Promise.race([
        gate
          .acquire('importing')
          .then((release) => ({ acquired: true as const, release })),
        new Promise<{ acquired: false }>((resolve) =>
          setTimeout(() => resolve({ acquired: false }), 500),
        ),
      ]);
      expect(entered.acquired).toBe(true);
      if (!entered.acquired) return;
      entered.release();
      expect(gate.current).toBe('idle');

      // 计数未泄漏时，真实导入仍能完成（acquire 不会卡在等待排空）
      const exported = await createExportZip(provider.sqlite, paths, { appVersion: '0.1.0' });
      const response = await postPackage(baseUrl, readFileSync(exported.zipFile));
      expect(response.status).toBe(200);
      expect(gate.current).toBe('idle');

      // 导入结束后业务请求恢复，说明门禁没有因计数泄漏而永久卡死
      const resumed = await fetch(`${baseUrl}/api/v1/journals`);
      expect(resumed.status).toBe(200);
      await resumed.json();
      expectNoUploadLeftovers();
    },
    15_000,
  );
});