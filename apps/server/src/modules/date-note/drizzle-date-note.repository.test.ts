import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleDateNoteRepository } from './drizzle-date-note.repository.js';
import { TestDatabase } from '../../test/test-db.js';

// 仓储集成测试：使用内存 SQLite，覆盖创建 / upsert 去重 / 查询 / 删除。
describe('DrizzleDateNoteRepository', () => {
  let tdb: TestDatabase;
  let repo: DrizzleDateNoteRepository;

  // 所有用例共享一个内存库实例；每个用例前重置全部表，避免相互污染。
  beforeAll(() => {
    tdb = new TestDatabase();
    repo = new DrizzleDateNoteRepository(tdb.provider);
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  // 首次写入应新建一条笔记。
  it('upsert creates a note', async () => {
    const note = await repo.upsert({ date: '2026-12-22', content: 'hello' });
    expect(note.id).toBeTruthy();
    expect((await repo.findByDate('2026-12-22'))?.content).toBe('hello');
  });

  // 相同日期再次写入应更新内容，而非插入重复记录（date 唯一约束）。
  it('upsert on same date updates content instead of creating duplicate', async () => {
    const first = await repo.upsert({ date: '2026-12-22', content: 'hello' });
    const second = await repo.upsert({ date: '2026-12-22', content: 'world' });
    expect(second.id).toBe(first.id);
    expect(second.content).toBe('world');
  });

  // 日期无笔记时应返回 null。
  it('findByDate returns null when no note exists', async () => {
    expect(await repo.findByDate('2026-12-22')).toBeNull();
  });

  // 删除存在的笔记返回 true；再次删除（已不存在）返回 false。
  it('deleteByDate removes a note', async () => {
    await repo.upsert({ date: '2026-12-22', content: 'hello' });
    expect(await repo.deleteByDate('2026-12-22')).toBe(true);
    expect(await repo.deleteByDate('2026-12-22')).toBe(false);
    expect(await repo.findByDate('2026-12-22')).toBeNull();
  });

  // 范围查询：含端点、按日期升序，区间外记录不返回。
  it('findByRange returns only notes inside the inclusive range', async () => {
    await repo.upsert({ date: '2025-12-31', content: 'before' });
    await repo.upsert({ date: '2026-06-15', content: 'inside' });
    await repo.upsert({ date: '2027-01-01', content: 'after' });

    const notes = await repo.findByRange('2026-01-01', '2026-12-31');
    expect(notes.map((n) => n.date)).toEqual(['2026-06-15']);
  });
});