import { asc, between, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../../infrastructure/database/client.js';
import type { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { dateUnderlineMarker } from '../../infrastructure/database/schema/index.js';
import type { DateUnderlineMarkerRepository } from './date-underline-marker.repository.js';
import type { DateUnderlineMarker, SetDateUnderlineMarkerInput } from './types.js';

function nowIso(): string {
  return new Date().toISOString();
}

export class DrizzleDateUnderlineMarkerRepository implements DateUnderlineMarkerRepository {
  constructor(private readonly provider: DatabaseProvider) {}

  private get db(): AppDatabase {
    return this.provider.db;
  }

  async findByRange(from: string, to: string): Promise<DateUnderlineMarker[]> {
    return this.db.query.dateUnderlineMarker.findMany({
      where: between(dateUnderlineMarker.date, from, to),
      orderBy: [asc(dateUnderlineMarker.date)],
    });
  }

  // 按 date 做 upsert：无则插入，有则只改 color。set 中不含 id 与 createdAt，
  // 因此改色沿用同一行（id 与 createdAt 均不变），表里也不会出现同日第二条。
  // color 为 null 走删除分支：表里不存在空色值记录，返回值 null 表示该日已无横线。
  async setByDate(input: SetDateUnderlineMarkerInput): Promise<DateUnderlineMarker | null> {
    if (input.color === null) {
      await this.db.delete(dateUnderlineMarker).where(eq(dateUnderlineMarker.date, input.date));
      return null;
    }

    const rows = await this.db
      .insert(dateUnderlineMarker)
      .values({
        id: randomUUID(),
        date: input.date,
        color: input.color,
        createdAt: nowIso(),
      })
      .onConflictDoUpdate({
        target: dateUnderlineMarker.date,
        set: { color: input.color },
      })
      .returning();
    return rows[0];
  }
}