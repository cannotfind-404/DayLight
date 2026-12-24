import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleJournalRepository } from './journal/drizzle-journal.repository.js';
import { DrizzleDateMarkerRepository } from './date-marker/drizzle-date-marker.repository.js';
import { TestDatabase } from '../test/test-db.js';

describe('journal ↔ date-marker independence', () => {
  let tdb: TestDatabase;
  let journals: DrizzleJournalRepository;
  let markers: DrizzleDateMarkerRepository;

  beforeAll(() => {
    tdb = new TestDatabase();
    journals = new DrizzleJournalRepository(tdb.provider);
    markers = new DrizzleDateMarkerRepository(tdb.provider);
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('soft-deleting a journal does not remove its date marker', async () => {
    await markers.upsert({ date: '2026-07-01', color: 'blue' });
    const j = await journals.create({ date: '2026-07-01', content: 'x' });

    await journals.softDelete(j.id);

    const found = await markers.findByRange('2026-07-01', '2026-07-01');
    expect(found).toHaveLength(1);
    expect(found[0].date).toBe('2026-07-01');
    expect(found[0].color).toBe('blue');
  });

  it('hard-deleting a journal does not remove its date marker', async () => {
    await markers.upsert({ date: '2026-08-01', color: 'sage' });
    const j = await journals.create({ date: '2026-08-01', content: 'x' });
    await journals.softDelete(j.id);
    await journals.hardDelete(j.id);

    expect(await journals.findByIdIncludingDeleted(j.id)).toBeNull();
    const found = await markers.findByRange('2026-08-01', '2026-08-01');
    expect(found).toHaveLength(1);
    expect(found[0].color).toBe('sage');
  });

  it('deleting a date marker does not remove the journal on that date', async () => {
    await markers.upsert({ date: '2026-09-01', color: 'rose' });
    await journals.create({ date: '2026-09-01', content: 'keep me' });

    await markers.deleteByDate('2026-09-01');

    expect(await markers.findByRange('2026-09-01', '2026-09-01')).toHaveLength(0);
    expect((await journals.findByDate('2026-09-01'))?.content).toBe('keep me');
  });
});