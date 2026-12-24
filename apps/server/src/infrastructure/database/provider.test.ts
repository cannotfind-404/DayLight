import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestDatabase } from '../../test/test-db.js';
import { DatabaseProvider } from './provider.js';

describe('DatabaseProvider', () => {
  let first: TestDatabase;
  let second: TestDatabase;

  beforeAll(() => {
    first = new TestDatabase();
    second = new TestDatabase();
  });

  afterAll(() => {
    if (second.sqlite.open) second.close();
    if (first.sqlite.open) first.close();
  });

  it('通过 getter 暴露当前句柄的 db 与 sqlite', () => {
    const provider = new DatabaseProvider({ sqlite: first.sqlite, db: first.db });
    expect(provider.db).toBe(first.db);
    expect(provider.sqlite).toBe(first.sqlite);
  });

  it('swap 后 getter 指向新句柄，依赖方自动使用新连接', () => {
    const provider = new DatabaseProvider({ sqlite: first.sqlite, db: first.db });
    expect(provider.db).toBe(first.db);

    provider.swap({ sqlite: second.sqlite, db: second.db });
    expect(provider.db).toBe(second.db);
    expect(provider.sqlite).toBe(second.sqlite);
  });

  it('swap 前的旧句柄由调用方关闭，provider 只改引用', () => {
    const provider = new DatabaseProvider({ sqlite: first.sqlite, db: first.db });
    provider.swap({ sqlite: second.sqlite, db: second.db });
    // 旧句柄不受 swap 影响，调用方仍可自行关闭
    expect(first.sqlite.open).toBe(true);
    expect(second.sqlite.open).toBe(true);
  });

  it('close 关闭当前句柄', () => {
    const provider = new DatabaseProvider({ sqlite: first.sqlite, db: first.db });
    provider.close();
    expect(first.sqlite.open).toBe(false);
  });
});