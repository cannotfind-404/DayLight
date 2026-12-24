import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleDateMarkerRepository } from './drizzle-date-marker.repository.js';
import { TestDatabase } from '../../test/test-db.js';

describe('DrizzleDateMarkerRepository', () => {
  let tdb: TestDatabase;
  let repo: DrizzleDateMarkerRepository;

  beforeAll(() => {
    tdb = new TestDatabase();
    repo = new DrizzleDateMarkerRepository(tdb.provider);
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('upsert creates a marker', async () => {
    const marker = await repo.upsert({ date: '2026-12-22', color: 'red' });
    expect(marker.id).toBeTruthy();
    expect((await repo.findByDate('2026-12-22'))?.color).toBe('red');
  });

  it('upsert on same date updates color instead of creating duplicate', async () => {
    const first = await repo.upsert({ date: '2026-12-22', color: 'red' });
    const second = await repo.upsert({ date: '2026-12-22', color: 'blue' });
    expect(second.id).toBe(first.id);
    expect(second.color).toBe('blue');
  });

  it('findByRange returns markers within inclusive bounds', async () => {
    await repo.upsert({ date: '2026-12-01', color: 'red' });
    await repo.upsert({ date: '2026-12-15', color: 'blue' });
    await repo.upsert({ date: '2026-11-30', color: 'green' });

    const markers = await repo.findByRange('2026-12-01', '2026-12-31');
    expect(markers.map((m) => m.date)).toEqual(['2026-12-01', '2026-12-15']);
  });

  it('deleteByDate removes a marker', async () => {
    await repo.upsert({ date: '2026-12-22', color: 'red' });
    expect(await repo.deleteByDate('2026-12-22')).toBe(true);
    expect(await repo.deleteByDate('2026-12-22')).toBe(false);
    expect(await repo.findByDate('2026-12-22')).toBeNull();
  });
});