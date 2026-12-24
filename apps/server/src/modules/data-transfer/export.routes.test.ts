// D2 导出路由的集成测试：走真实 HTTP，验证浏览器能拿到 zip 附件，
// 且下载结束后 exports/ 下的临时 zip 会被清理（导出副本不长期保留）。
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolvePaths, type DataPaths } from '../../app/paths.js';
import { createApp } from '../../app/index.js';
import { createDb, type DbHandle } from '../../infrastructure/database/client.js';
import { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { runMigrations } from '../../infrastructure/database/migrate.js';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';
const ATTACHMENT_PATH = '2026/01/pic.png';

// 轮询等待条件成立：下载结束与文件清理之间存在极短的异步间隔
async function waitFor(predicate: () => boolean, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('export route', () => {
  let rootDir: string;
  let paths: DataPaths;
  let handle: DbHandle;
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    rootDir = join(tmpdir(), `daylight-export-route-test-${randomUUID()}`);
    paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
    handle = createDb(paths.databaseFile);
    runMigrations(handle.db);

    const journalId = randomUUID();
    handle.sqlite
      .prepare(
        'INSERT INTO journal (id, date, content, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)',
      )
      .run(journalId, '2026-01-01', '导出路由', TIMESTAMP, TIMESTAMP);
    handle.sqlite
      .prepare(
        `INSERT INTO journal_attachment (id, journal_id, file_path, mime_type, file_size, created_at)
         VALUES (?, ?, ?, 'image/png', ?, ?)`,
      )
      .run(randomUUID(), journalId, ATTACHMENT_PATH, 5, TIMESTAMP);
    mkdirSync(join(paths.attachmentsDir, '2026', '01'), { recursive: true });
    writeFileSync(join(paths.attachmentsDir, ATTACHMENT_PATH), 'image');

    const app = createApp(new DatabaseProvider(handle), paths);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('failed to bind test server');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (handle.sqlite.open) handle.sqlite.close();
    rmSync(rootDir, { recursive: true, force: true });
  });

  it('downloads the data package as a zip attachment and cleans the temp file afterwards', async () => {
    const response = await fetch(`${baseUrl}/api/v1/export`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/zip');
    expect(response.headers.get('content-disposition')).toContain('attachment');
    expect(response.headers.get('content-disposition')).toContain('daylight-export-');

    const body = await response.arrayBuffer();
    expect(body.byteLength).toBeGreaterThan(0);
    // zip 魔数：确认返回的是真实 zip 而不是 JSON 错误
    expect(Buffer.from(body).subarray(0, 2).toString('utf8')).toBe('PK');

    // 下载完成后临时 zip 被删除，exports/ 不保留历史包
    await waitFor(() => !existsSync(paths.exportsDir) || readdirSync(paths.exportsDir).length === 0);
    expect(readdirSync(paths.exportsDir)).toEqual([]);
  });

  it('returns a STORAGE_ERROR response and keeps no file when an attachment is missing', async () => {
    rmSync(join(paths.attachmentsDir, ATTACHMENT_PATH), { force: true });

    const response = await fetch(`${baseUrl}/api/v1/export`);
    expect(response.status).toBe(500);
    const payload = (await response.json()) as { success: boolean; error: { code: string } };
    expect(payload.success).toBe(false);
    expect(payload.error.code).toBe('STORAGE_ERROR');

    // 失败不留下任何 zip 或暂存目录
    expect(readdirSync(paths.exportsDir)).toEqual([]);
  });
});