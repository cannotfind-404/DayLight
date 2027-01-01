import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleDateUnderlineMarkerRepository } from './drizzle-date-underline-marker.repository.js';
import { TestDatabase } from '../../test/test-db.js';

describe('DrizzleDateUnderlineMarkerRepository', () => {
  let tdb: TestDatabase;
  let repo: DrizzleDateUnderlineMarkerRepository;

  beforeAll(() => {
    tdb = new TestDatabase();
    repo = new DrizzleDateUnderlineMarkerRepository(tdb.provider);
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  function countRows(): number {
    return (
      tdb.sqlite.prepare('SELECT COUNT(*) AS n FROM date_underline_marker').get() as { n: number }
    ).n;
  }

  function countByDate(date: string): number {
    return (
      tdb.sqlite
        .prepare('SELECT COUNT(*) AS n FROM date_underline_marker WHERE date = ?')
        .get(date) as { n: number }
    ).n;
  }

  it('setByDate creates a marker when the date has none', async () => {
    const marker = await repo.setByDate({ date: '2026-12-22', color: 'sage' });
    expect(marker).not.toBeNull();
    expect(marker?.id).toBeTruthy();
    expect(marker?.date).toBe('2026-12-22');
    expect(marker?.color).toBe('sage');
    expect(countRows()).toBe(1);
  });

  it('changing color keeps a single row and reuses the same id and createdAt', async () => {
    const first = await repo.setByDate({ date: '2026-12-22', color: 'sage' });
    const second = await repo.setByDate({ date: '2026-12-22', color: 'blue' });

    expect(second?.id).toBe(first?.id);
    expect(second?.color).toBe('blue');
    expect(second?.createdAt).toBe(first?.createdAt);
    expect(countByDate('2026-12-22')).toBe(1);
    expect(countRows()).toBe(1);
  });

  it('setByDate(null) deletes the row and reports no underline', async () => {
    await repo.setByDate({ date: '2026-12-22', color: 'rose' });
    const result = await repo.setByDate({ date: '2026-12-22', color: null });

    expect(result).toBeNull();
    expect(countByDate('2026-12-22')).toBe(0);
  });

  it('setByDate(null) on a date without a marker writes nothing', async () => {
    await repo.setByDate({ date: '2026-12-01', color: 'sage' });
    const before = countRows();

    const result = await repo.setByDate({ date: '2026-12-22', color: null });

    expect(result).toBeNull();
    expect(countRows()).toBe(before);
    expect(countByDate('2026-12-22')).toBe(0);
  });

  it('findByRange includes both endpoints and orders by date ascending', async () => {
    await repo.setByDate({ date: '2026-12-15', color: 'blue' });
    await repo.setByDate({ date: '2026-12-01', color: 'sage' });
    await repo.setByDate({ date: '2026-11-30', color: 'rose' });
    await repo.setByDate({ date: '2027-01-01', color: 'lavender' });

    const markers = await repo.findByRange('2026-12-01', '2026-12-31');

    expect(markers.map((m) => m.date)).toEqual(['2026-12-01', '2026-12-15']);
    expect(markers.map((m) => m.color)).toEqual(['sage', 'blue']);
  });

  it('findByRange returns an empty list when nothing falls inside', async () => {
    await repo.setByDate({ date: '2026-11-30', color: 'rose' });
    expect(await repo.findByRange('2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('findByRange does not leak markers from adjacent dates across the boundary', async () => {
    await repo.setByDate({ date: '2026-11-30', color: 'rose' });
    await repo.setByDate({ date: '2026-12-01', color: 'sage' });
    await repo.setByDate({ date: '2026-12-31', color: 'blue' });
    await repo.setByDate({ date: '2027-01-01', color: 'lavender' });

    const markers = await repo.findByRange('2026-12-01', '2026-12-31');
    expect(markers.map((m) => m.date)).toEqual(['2026-12-01', '2026-12-31']);
  });
});