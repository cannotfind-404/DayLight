import { and, asc, between, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../../infrastructure/database/client.js';
import type { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { journal } from '../../infrastructure/database/schema/index.js';
import { UniqueConstraintError } from '../../shared/errors.js';
import type { JournalRepository } from './journal.repository.js';
import type { CreateJournalInput, Journal, UpdateJournalInput } from './types.js';

function nowIso(): string {
  return new Date().toISOString();
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  if (typeof e.code === 'string') {
    return e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT';
  }
  return typeof e.message === 'string' && /UNIQUE constraint failed/i.test(e.message);
}

export class DrizzleJournalRepository implements JournalRepository {
  constructor(private readonly provider: DatabaseProvider) {}

  private get db(): AppDatabase {
    return this.provider.db;
  }

  async findByDate(date: string): Promise<Journal | null> {
    const row = await this.db.query.journal.findFirst({
      where: and(eq(journal.date, date), isNull(journal.deletedAt)),
    });
    return row ?? null;
  }

  async findById(id: string): Promise<Journal | null> {
    const row = await this.db.query.journal.findFirst({
      where: and(eq(journal.id, id), isNull(journal.deletedAt)),
    });
    return row ?? null;
  }

  async findByIdIncludingDeleted(id: string): Promise<Journal | null> {
    const row = await this.db.query.journal.findFirst({
      where: eq(journal.id, id),
    });
    return row ?? null;
  }

  async create(input: CreateJournalInput): Promise<Journal> {
    const id = input.id ?? randomUUID();
    const now = nowIso();
    try {
      const rows = await this.db
        .insert(journal)
        .values({
          id,
          date: input.date,
          content: input.content,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        })
        .returning();
      return rows[0];
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new UniqueConstraintError('a journal already exists for this date', 'journal');
      }
      throw err;
    }
  }

  async update(id: string, input: UpdateJournalInput): Promise<Journal | null> {
    const rows = await this.db
      .update(journal)
      .set({ content: input.content, updatedAt: nowIso() })
      .where(and(eq(journal.id, id), isNull(journal.deletedAt)))
      .returning();
    return rows[0] ?? null;
  }

  async softDelete(id: string): Promise<boolean> {
    const now = nowIso();
    const result = await this.db
      .update(journal)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(journal.id, id), isNull(journal.deletedAt)));
    return (result.changes ?? 0) > 0;
  }

  async restore(id: string): Promise<boolean> {
    try {
      const result = await this.db
        .update(journal)
        .set({ deletedAt: null, updatedAt: nowIso() })
        .where(and(eq(journal.id, id), isNotNull(journal.deletedAt)));
      return (result.changes ?? 0) > 0;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new UniqueConstraintError(
          'cannot restore: an active journal already exists for this date',
          'journal',
        );
      }
      throw err;
    }
  }

  async hardDelete(id: string): Promise<void> {
    await this.db.delete(journal).where(eq(journal.id, id));
  }

  async findDeleted(): Promise<Journal[]> {
    return this.db.query.journal.findMany({
      where: isNotNull(journal.deletedAt),
      orderBy: [desc(journal.deletedAt)],
    });
  }

  async findExistingDates(from: string, to: string): Promise<string[]> {
    const rows = await this.db
      .select({ date: journal.date })
      .from(journal)
      .where(and(between(journal.date, from, to), isNull(journal.deletedAt)))
      .orderBy(asc(journal.date));
    return rows.map((row) => row.date);
  }
}