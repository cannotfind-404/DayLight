import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleJournalRepository } from './drizzle-journal.repository.js';
import { JournalService } from './journal.service.js';
import { JournalAlreadyExistsError, NotFoundError } from '../../shared/errors.js';
import { TestDatabase } from '../../test/test-db.js';

describe('JournalService', () => {
  let tdb: TestDatabase;
  let service: JournalService;

  beforeAll(() => {
    tdb = new TestDatabase();
    service = new JournalService(new DrizzleJournalRepository(tdb.db));
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('getByDate returns an active journal mapped to the contract shape', async () => {
    const created = await service.create({ date: '2026-12-22', content: 'hello' });
    expect(created).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        date: '2026-12-22',
        content: 'hello',
        deletedAt: null,
      }),
    );
    expect(await service.getByDate('2026-12-22')).not.toBeNull();
  });

  it('getByDate returns null when no active journal exists', async () => {
    expect(await service.getByDate('2026-01-01')).toBeNull();
  });

  it('create rejects a duplicate date with JOURNAL_ALREADY_EXISTS', async () => {
    await service.create({ date: '2026-06-01', content: 'first' });
    await expect(service.create({ date: '2026-06-01', content: 'second' })).rejects.toBeInstanceOf(
      JournalAlreadyExistsError,
    );
  });

  it('create allows a new journal on a date after soft-deleting the previous one', async () => {
    const first = await service.create({ date: '2026-06-02', content: 'old' });
    await service.softDelete(first.id);
    const second = await service.create({ date: '2026-06-02', content: 'new' });
    expect((await service.getByDate('2026-06-02'))?.id).toBe(second.id);
  });

  it('softDelete hides the journal from active queries', async () => {
    const created = await service.create({ date: '2026-05-01', content: 'x' });
    await service.softDelete(created.id);
    expect(await service.getByDate('2026-05-01')).toBeNull();
  });

  it('softDelete throws NotFoundError when the journal does not exist', async () => {
    await expect(service.softDelete('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('update modifies content of an active journal', async () => {
    const created = await service.create({ date: '2026-03-10', content: 'v1' });
    const updated = await service.update(created.id, { content: 'v2' });
    expect(updated.content).toBe('v2');
    expect((await service.getByDate('2026-03-10'))?.content).toBe('v2');
  });

  it('update throws NotFoundError for a missing journal', async () => {
    await expect(service.update('missing', { content: 'x' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('update throws NotFoundError for a soft-deleted journal', async () => {
    const created = await service.create({ date: '2026-03-11', content: 'v1' });
    await service.softDelete(created.id);
    await expect(service.update(created.id, { content: 'v2' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});