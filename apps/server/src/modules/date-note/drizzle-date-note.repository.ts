import { asc, between, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../../infrastructure/database/client.js';
import type { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { dateNote } from '../../infrastructure/database/schema/index.js';
import type { DateNoteRepository } from './date-note.repository.js';
import type { DateNote, UpsertDateNoteInput } from './types.js';

// 统一的 ISO 时间戳，供 created_at / updated_at 复用。
function nowIso(): string {
  return new Date().toISOString();
}

// Drizzle（SQLite）实现：与 date-marker 的 DrizzleDateMarkerRepository 结构对齐，无额外业务逻辑。
export class DrizzleDateNoteRepository implements DateNoteRepository {
  constructor(private readonly provider: DatabaseProvider) {}

  private get db(): AppDatabase {
    return this.provider.db;
  }

  // 按日期查询笔记，无则返回 null。
  async findByDate(date: string): Promise<DateNote | null> {
    const row = await this.db.query.dateNote.findFirst({
      where: eq(dateNote.date, date),
    });
    return row ?? null;
  }

  // 按日期范围查询笔记（含端点），按日期升序；与 date-marker 的范围查询实现对齐。
  async findByRange(from: string, to: string): Promise<DateNote[]> {
    return this.db.query.dateNote.findMany({
      where: between(dateNote.date, from, to),
      orderBy: [asc(dateNote.date)],
    });
  }

  // 按日期唯一写入：已存在则更新内容，否则新建（date 唯一约束保证每日期仅一条）。
  async upsert(input: UpsertDateNoteInput): Promise<DateNote> {
    const now = nowIso();
    const rows = await this.db
      .insert(dateNote)
      .values({
        id: randomUUID(),
        date: input.date,
        content: input.content,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: dateNote.date,
        set: { content: input.content, updatedAt: now },
      })
      .returning();
    return rows[0];
  }

  // 按日期删除笔记，返回是否有记录被删除。
  async deleteByDate(date: string): Promise<boolean> {
    const result = await this.db.delete(dateNote).where(eq(dateNote.date, date));
    return (result.changes ?? 0) > 0;
  }
}