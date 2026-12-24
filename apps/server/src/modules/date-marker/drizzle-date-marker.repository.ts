import { asc, between, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../../infrastructure/database/client.js';
import type { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { dateMarker } from '../../infrastructure/database/schema/index.js';
import type { DateMarkerRepository } from './date-marker.repository.js';
import type { DateMarker, UpsertDateMarkerInput } from './types.js';

function nowIso(): string {
  return new Date().toISOString();
}

export class DrizzleDateMarkerRepository implements DateMarkerRepository {
  constructor(private readonly provider: DatabaseProvider) {}

  private get db(): AppDatabase {
    return this.provider.db;
  }

  async findByDate(date: string): Promise<DateMarker | null> {
    const row = await this.db.query.dateMarker.findFirst({
      where: eq(dateMarker.date, date),
    });
    return row ?? null;
  }

  async findByRange(from: string, to: string): Promise<DateMarker[]> {
    return this.db.query.dateMarker.findMany({
      where: between(dateMarker.date, from, to),
      orderBy: [asc(dateMarker.date)],
    });
  }

  async upsert(input: UpsertDateMarkerInput): Promise<DateMarker> {
    const now = nowIso();
    const rows = await this.db
      .insert(dateMarker)
      .values({
        id: randomUUID(),
        date: input.date,
        color: input.color,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: dateMarker.date,
        set: { color: input.color, updatedAt: now },
      })
      .returning();
    return rows[0];
  }

  async deleteByDate(date: string): Promise<boolean> {
    const result = await this.db.delete(dateMarker).where(eq(dateMarker.date, date));
    return (result.changes ?? 0) > 0;
  }
}