import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleDateNoteRepository } from './drizzle-date-note.repository.js';
import { DateNoteService } from './date-note.service.js';
import { NotFoundError } from '../../shared/errors.js';
import { TestDatabase } from '../../test/test-db.js';

// 服务层测试：使用内存 SQLite，覆盖 upsert / 空内容清空 / 查询 / 删除语义。
describe('DateNoteService', () => {
  let tdb: TestDatabase;
  let service: DateNoteService;

  beforeAll(() => {
    tdb = new TestDatabase();
    service = new DateNoteService(new DrizzleDateNoteRepository(tdb.provider));
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('upsert creates a note and returns the contract shape', async () => {
    const note = await service.upsert('2026-12-22', 'hello');
    expect(note).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        date: '2026-12-22',
        content: 'hello',
      }),
    );
  });

  it('upsert on the same date updates content without creating a duplicate', async () => {
    const first = await service.upsert('2026-12-22', 'hello');
    const second = await service.upsert('2026-12-22', 'world');
    expect(second?.id).toBe(first?.id);
    expect(second?.content).toBe('world');
    expect(await service.getByDate('2026-12-22')).not.toBeNull();
  });

  it('upsert with empty content clears the note', async () => {
    await service.upsert('2026-12-22', 'hello');
    const result = await service.upsert('2026-12-22', '');
    expect(result).toBeNull();
    expect(await service.getByDate('2026-12-22')).toBeNull();
  });

  it('upsert with whitespace-only content also clears the note', async () => {
    await service.upsert('2026-12-22', 'hello');
    await service.upsert('2026-12-22', '   ');
    expect(await service.getByDate('2026-12-22')).toBeNull();
  });

  it('upsert preserves original content without trimming', async () => {
    await service.upsert('2026-12-22', '  padded  ');
    const note = await service.getByDate('2026-12-22');
    expect(note?.content).toBe('  padded  ');
  });

  it('getByDate returns null when no note exists', async () => {
    expect(await service.getByDate('2026-12-22')).toBeNull();
  });

  it('deleteByDate removes a note', async () => {
    await service.upsert('2026-12-22', 'hello');
    await service.deleteByDate('2026-12-22');
    expect(await service.getByDate('2026-12-22')).toBeNull();
  });

  it('deleteByDate throws NotFoundError when the note does not exist', async () => {
    await expect(service.deleteByDate('2026-01-01')).rejects.toBeInstanceOf(NotFoundError);
  });

  // 范围列表：仅返回区间内（含端点）的笔记，按日期升序，不串日。
  it('findByRange returns notes within the inclusive range in date order', async () => {
    await service.upsert('2025-12-31', 'before');
    await service.upsert('2026-01-01', 'start');
    await service.upsert('2026-06-15', 'middle');
    await service.upsert('2026-12-31', 'end');
    await service.upsert('2027-01-01', 'after');

    const notes = await service.findByRange('2026-01-01', '2026-12-31');
    expect(notes.map((n) => n.date)).toEqual(['2026-01-01', '2026-06-15', '2026-12-31']);
    expect(notes.map((n) => n.content)).toEqual(['start', 'middle', 'end']);
  });

  // 未传端点时退化为全量范围。
  it('findByRange falls back to full range when bounds are omitted', async () => {
    await service.upsert('2024-03-01', 'a');
    await service.upsert('2026-12-22', 'b');

    const notes = await service.findByRange();
    expect(notes.map((n) => n.date)).toEqual(['2024-03-01', '2026-12-22']);
  });

  // 无笔记时返回空数组而非 null。
  it('findByRange returns an empty array when nothing matches', async () => {
    expect(await service.findByRange('2026-01-01', '2026-12-31')).toEqual([]);
  });
});