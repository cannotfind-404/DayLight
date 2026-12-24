import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleJournalRepository } from './drizzle-journal.repository.js';
import { UniqueConstraintError } from '../../shared/errors.js';
import { TestDatabase } from '../../test/test-db.js';

describe('DrizzleJournalRepository', () => {
  let tdb: TestDatabase;
  let repo: DrizzleJournalRepository;

  beforeAll(() => {
    tdb = new TestDatabase();
    repo = new DrizzleJournalRepository(tdb.provider);
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('creates a journal and finds it by date (active only)', async () => {
    const created = await repo.create({ date: '2026-12-22', content: 'hello' });
    expect(created.id).toBeTruthy();
    expect(created.deletedAt).toBeNull();

    const found = await repo.findByDate('2026-12-22');
    expect(found?.content).toBe('hello');
  });

  it('rejects duplicate active journal for the same date', async () => {
    await repo.create({ date: '2026-12-01', content: 'a' });
    await expect(repo.create({ date: '2026-12-01', content: 'b' })).rejects.toBeInstanceOf(
      UniqueConstraintError,
    );
  });

  it('allows creating a new journal on a date after the previous one was soft-deleted', async () => {
    const first = await repo.create({ date: '2026-06-15', content: 'old' });
    await repo.softDelete(first.id);
    const second = await repo.create({ date: '2026-06-15', content: 'new' });
    expect(second.deletedAt).toBeNull();

    const found = await repo.findByDate('2026-06-15');
    expect(found?.id).toBe(second.id);
    expect(await repo.findDeleted()).toHaveLength(1);
  });

  it('softDelete hides journal from active queries but keeps it in recycle bin', async () => {
    const created = await repo.create({ date: '2026-05-01', content: 'x' });
    expect(await repo.softDelete(created.id)).toBe(true);

    expect(await repo.findByDate('2026-05-01')).toBeNull();
    expect(await repo.findById(created.id)).toBeNull();
    expect(await repo.findByIdIncludingDeleted(created.id)).not.toBeNull();

    const deleted = await repo.findDeleted();
    expect(deleted).toHaveLength(1);
    expect(deleted[0].deletedAt).not.toBeNull();
  });

  it('softDelete on missing journal returns false', async () => {
    expect(await repo.softDelete('nonexistent')).toBe(false);
  });

  it('restore returns the journal to active queries', async () => {
    const created = await repo.create({ date: '2026-04-01', content: 'r' });
    await repo.softDelete(created.id);
    expect(await repo.restore(created.id)).toBe(true);
    expect((await repo.findByDate('2026-04-01'))?.id).toBe(created.id);
  });

  it('restore conflicts when an active journal already occupies the date', async () => {
    const first = await repo.create({ date: '2026-03-01', content: 'first' });
    await repo.softDelete(first.id);
    const second = await repo.create({ date: '2026-03-01', content: 'second' });

    await expect(repo.restore(first.id)).rejects.toBeInstanceOf(UniqueConstraintError);
    expect((await repo.findByDate('2026-03-01'))?.id).toBe(second.id);
  });

  it('hardDelete removes the journal entirely', async () => {
    const created = await repo.create({ date: '2026-02-01', content: 'gone' });
    await repo.softDelete(created.id);
    await repo.hardDelete(created.id);
    expect(await repo.findByIdIncludingDeleted(created.id)).toBeNull();
    expect(await repo.findDeleted()).toHaveLength(0);
  });

  it('update modifies content and refreshes updatedAt', async () => {
    const created = await repo.create({ date: '2026-01-10', content: 'v1' });
    await new Promise((resolve) => setTimeout(resolve, 2));
    const updated = await repo.update(created.id, { content: 'v2' });
    expect(updated?.content).toBe('v2');
    expect(updated?.updatedAt).not.toBe(created.updatedAt);
  });

  it('findExistingDates excludes deleted journals', async () => {
    const a = await repo.create({ date: '2026-01-01', content: 'a' });
    await repo.create({ date: '2026-01-15', content: 'b' });
    await repo.softDelete(a.id);
    const dates = await repo.findExistingDates('2026-01-01', '2026-01-31');
    expect(dates).toEqual(['2026-01-15']);
  });
});