// A4 日期横线路由的集成测试：走真实 HTTP 与真实装配（createApp），
// 覆盖三个端点的契约形状、PUT null 与 DELETE 等价、非法颜色 / 非法日期统一 400。
import { mkdtempSync, rmSync } from 'node:fs';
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

interface SuccessPayload<T> {
  success: true;
  data: T;
}

interface ErrorPayload {
  success: false;
  error: { code: string; message: string };
}

type Marker = {
  id: string;
  date: string;
  color: string;
  createdAt: string;
};

describe('date-underline-marker routes', () => {
  let rootDir: string;
  let paths: DataPaths;
  let handle: DbHandle;
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    rootDir = mkdtempSync(join(tmpdir(), `daylight-underline-${randomUUID()}-`));
    paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
    handle = createDb(paths.databaseFile);
    runMigrations(handle.db);
    const app = createApp(new DatabaseProvider(handle), paths);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('failed to bind');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (handle.sqlite.open) handle.sqlite.close();
    rmSync(rootDir, { recursive: true, force: true });
  });

  function countRows(): number {
    return (
      handle.sqlite.prepare('SELECT COUNT(*) AS n FROM date_underline_marker').get() as { n: number }
    ).n;
  }

  it('GET returns an empty list on a fresh database', async () => {
    const res = await fetch(`${baseUrl}/api/v1/date-underline-markers`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as SuccessPayload<Marker[]>;
    expect(body.success).toBe(true);
    expect(body.data).toEqual([]);
  });

  it('PUT creates an underline and GET returns it in the contract shape', async () => {
    const putRes = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ color: 'sage' }),
    });
    expect(putRes.status).toBe(200);
    const putBody = (await putRes.json()) as SuccessPayload<Marker>;
    expect(putBody.data).toEqual({
      id: expect.any(String),
      date: '2026-12-22',
      color: 'sage',
      createdAt: expect.any(String),
    });
    expect(putBody.data).not.toHaveProperty('updatedAt');

    const getRes = await fetch(`${baseUrl}/api/v1/date-underline-markers`);
    const getBody = (await getRes.json()) as SuccessPayload<Marker[]>;
    expect(getBody.data).toHaveLength(1);
    expect(getBody.data[0]).toEqual(putBody.data);
  });

  it('PUT on the same date changes color without creating a second row', async () => {
    const first = (await (
      await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ color: 'sage' }),
      })
    ).json()) as SuccessPayload<Marker>;

    const second = (await (
      await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ color: 'lavender' }),
      })
    ).json()) as SuccessPayload<Marker>;

    expect(second.data.id).toBe(first.data.id);
    expect(second.data.color).toBe('lavender');
    expect(countRows()).toBe(1);
  });

  it('GET honours from and to and returns dates in ascending order', async () => {
    for (const [date, color] of [
      ['2026-12-15', 'blue'],
      ['2026-12-01', 'sage'],
      ['2026-11-30', 'rose'],
    ] as const) {
      await fetch(`${baseUrl}/api/v1/date-underline-markers/${date}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ color }),
      });
    }

    const res = await fetch(
      `${baseUrl}/api/v1/date-underline-markers?from=2026-12-01&to=2026-12-31`,
    );
    const body = (await res.json()) as SuccessPayload<Marker[]>;
    expect(body.data.map((m) => m.date)).toEqual(['2026-12-01', '2026-12-15']);
  });

  it('PUT with color null and DELETE leave the same state', async () => {
    await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ color: 'rose' }),
    });
    await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-01`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ color: 'sage' }),
    });

    const putNullRes = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ color: null }),
    });
    expect(putNullRes.status).toBe(200);
    expect(((await putNullRes.json()) as SuccessPayload<null>).data).toBeNull();

    const deleteRes = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-01`, {
      method: 'DELETE',
    });
    expect(deleteRes.status).toBe(200);
    expect(((await deleteRes.json()) as SuccessPayload<{ deleted: boolean }>).data).toEqual({
      deleted: true,
    });

    const list = (await (
      await fetch(`${baseUrl}/api/v1/date-underline-markers`)
    ).json()) as SuccessPayload<Marker[]>;
    expect(list.data).toEqual([]);
    expect(countRows()).toBe(0);
  });

  it('DELETE is idempotent and does not return 404 for a date without an underline', async () => {
    const res = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
      method: 'DELETE',
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as SuccessPayload<{ deleted: boolean }>).data).toEqual({
      deleted: true,
    });
    expect(countRows()).toBe(0);
  });

  it('PUT rejects an invalid color with 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ color: 'red' }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as ErrorPayload;
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(countRows()).toBe(0);
  });

  it('PUT rejects an array of colors with 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ color: ['sage', 'blue'] }),
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as ErrorPayload).error.code).toBe('VALIDATION_ERROR');
    expect(countRows()).toBe(0);
  });

  it('PUT rejects a missing color key with 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as ErrorPayload).error.code).toBe('VALIDATION_ERROR');
  });

  it('PUT and DELETE reject a malformed date with 400 VALIDATION_ERROR', async () => {
    const putRes = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22x`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ color: 'sage' }),
    });
    expect(putRes.status).toBe(400);
    expect(((await putRes.json()) as ErrorPayload).error.code).toBe('VALIDATION_ERROR');

    const deleteRes = await fetch(`${baseUrl}/api/v1/date-underline-markers/2026-12-22x`, {
      method: 'DELETE',
    });
    expect(deleteRes.status).toBe(400);
    expect(((await deleteRes.json()) as ErrorPayload).error.code).toBe('VALIDATION_ERROR');
  });

  it('GET rejects a malformed from with 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${baseUrl}/api/v1/date-underline-markers?from=bad`);
    expect(res.status).toBe(400);
    expect(((await res.json()) as ErrorPayload).error.code).toBe('VALIDATION_ERROR');
  });
});