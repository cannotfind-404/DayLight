import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleDateUnderlineMarkerRepository } from './drizzle-date-underline-marker.repository.js';
import { DateUnderlineMarkerService } from './date-underline-marker.service.js';
import { TestDatabase } from '../../test/test-db.js';

describe('DateUnderlineMarkerService', () => {
  let tdb: TestDatabase;
  let service: DateUnderlineMarkerService;

  beforeAll(() => {
    tdb = new TestDatabase();
    service = new DateUnderlineMarkerService(new DrizzleDateUnderlineMarkerRepository(tdb.provider));
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('setByDate returns the contract shape with no updatedAt field', async () => {
    const marker = await service.setByDate('2026-12-22', 'sage');
    expect(marker).toEqual({
      id: expect.any(String),
      date: '2026-12-22',
      color: 'sage',
      createdAt: expect.any(String),
    });
    expect(marker).not.toHaveProperty('updatedAt');
  });

  it('setByDate on the same date changes color and keeps the same id', async () => {
    const first = await service.setByDate('2026-12-22', 'sage');
    const second = await service.setByDate('2026-12-22', 'blue');
    expect(second?.id).toBe(first?.id);
    expect(second?.color).toBe('blue');
  });

  it('setByDate(null) clears the underline and returns null', async () => {
    await service.setByDate('2026-12-22', 'rose');
    expect(await service.setByDate('2026-12-22', null)).toBeNull();
    expect(await service.findByRange()).toEqual([]);
  });

  it('clearByDate is idempotent and matches setByDate(date, null)', async () => {
    await service.setByDate('2026-12-22', 'rose');

    await service.clearByDate('2026-12-22');
    expect(await service.findByRange()).toEqual([]);

    await expect(service.clearByDate('2026-12-22')).resolves.toBeUndefined();
    expect(await service.findByRange()).toEqual([]);
  });

  it('findByRange with no params returns all markers (default bounds)', async () => {
    await service.setByDate('2026-12-01', 'sage');
    await service.setByDate('2025-01-15', 'rose');
    const all = await service.findByRange();
    expect(all.map((m) => m.date)).toEqual(['2025-01-15', '2026-12-01']);
  });

  it('findByRange filters with both from and to (inclusive)', async () => {
    await service.setByDate('2026-12-01', 'sage');
    await service.setByDate('2026-12-15', 'blue');
    await service.setByDate('2026-11-30', 'rose');
    const result = await service.findByRange('2026-12-01', '2026-12-31');
    expect(result.map((m) => m.date)).toEqual(['2026-12-01', '2026-12-15']);
  });

  it('findByRange with only from filters the lower bound', async () => {
    await service.setByDate('2026-12-01', 'sage');
    await service.setByDate('2026-01-01', 'rose');
    expect((await service.findByRange('2026-06-01')).map((m) => m.date)).toEqual(['2026-12-01']);
  });

  it('findByRange with only to filters the upper bound', async () => {
    await service.setByDate('2026-12-01', 'sage');
    await service.setByDate('2026-01-01', 'rose');
    expect((await service.findByRange(undefined, '2026-06-01')).map((m) => m.date)).toEqual([
      '2026-01-01',
    ]);
  });

  it('findByRange returns an empty array when nothing matches', async () => {
    await service.setByDate('2026-12-01', 'sage');
    expect(await service.findByRange('2030-01-01', '2030-12-31')).toEqual([]);
  });
});