import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleDateMarkerRepository } from './drizzle-date-marker.repository.js';
import { DateMarkerService } from './date-marker.service.js';
import { NotFoundError } from '../../shared/errors.js';
import { TestDatabase } from '../../test/test-db.js';

describe('DateMarkerService', () => {
  let tdb: TestDatabase;
  let service: DateMarkerService;

  beforeAll(() => {
    tdb = new TestDatabase();
    service = new DateMarkerService(new DrizzleDateMarkerRepository(tdb.provider));
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('upsert creates a marker and returns the contract shape', async () => {
    const marker = await service.upsert('2026-12-22', 'sage');
    expect(marker).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        date: '2026-12-22',
        color: 'sage',
      }),
    );
  });

  it('upsert on the same date updates color without creating a duplicate', async () => {
    const first = await service.upsert('2026-12-22', 'sage');
    const second = await service.upsert('2026-12-22', 'rose');
    expect(second.id).toBe(first.id);
    expect(second.color).toBe('rose');
  });

  it('findByRange with no params returns all markers (default bounds)', async () => {
    await service.upsert('2026-12-01', 'sage');
    await service.upsert('2025-01-15', 'rose');
    const all = await service.findByRange();
    expect(all.map((m) => m.date)).toEqual(['2025-01-15', '2026-12-01']);
  });

  it('findByRange filters with both from and to (inclusive)', async () => {
    await service.upsert('2026-12-01', 'sage');
    await service.upsert('2026-12-15', 'blue');
    await service.upsert('2026-11-30', 'rose');
    const result = await service.findByRange('2026-12-01', '2026-12-31');
    expect(result.map((m) => m.date)).toEqual(['2026-12-01', '2026-12-15']);
  });

  it('findByRange with only from filters the lower bound', async () => {
    await service.upsert('2026-12-01', 'sage');
    await service.upsert('2026-01-01', 'rose');
    const result = await service.findByRange('2026-06-01');
    expect(result.map((m) => m.date)).toEqual(['2026-12-01']);
  });

  it('findByRange with only to filters the upper bound', async () => {
    await service.upsert('2026-12-01', 'sage');
    await service.upsert('2026-01-01', 'rose');
    const result = await service.findByRange(undefined, '2026-06-01');
    expect(result.map((m) => m.date)).toEqual(['2026-01-01']);
  });

  it('findByRange returns an empty array when nothing matches', async () => {
    await service.upsert('2026-12-01', 'sage');
    expect(await service.findByRange('2030-01-01', '2030-12-31')).toEqual([]);
  });

  it('deleteByDate removes an existing marker', async () => {
    await service.upsert('2026-12-22', 'sage');
    await service.deleteByDate('2026-12-22');
    expect(await service.findByRange('2026-12-22', '2026-12-22')).toEqual([]);
  });

  it('deleteByDate throws NotFoundError when the marker does not exist', async () => {
    await expect(service.deleteByDate('2026-01-01')).rejects.toBeInstanceOf(NotFoundError);
  });
});