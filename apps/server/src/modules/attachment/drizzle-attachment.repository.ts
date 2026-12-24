import { asc, count, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { AppDatabase } from '../../infrastructure/database/client.js';
import type { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { journalAttachment } from '../../infrastructure/database/schema/index.js';
import type { JournalAttachmentRepository } from './attachment.repository.js';
import type { CreateAttachmentInput, JournalAttachment } from './types.js';

function nowIso(): string {
  return new Date().toISOString();
}

export class DrizzleJournalAttachmentRepository implements JournalAttachmentRepository {
  constructor(private readonly provider: DatabaseProvider) {}

  private get db(): AppDatabase {
    return this.provider.db;
  }

  async findById(id: string): Promise<JournalAttachment | null> {
    const row = await this.db.query.journalAttachment.findFirst({
      where: eq(journalAttachment.id, id),
    });
    return row ?? null;
  }

  async findByJournalId(journalId: string): Promise<JournalAttachment[]> {
    return this.db.query.journalAttachment.findMany({
      where: eq(journalAttachment.journalId, journalId),
      orderBy: [asc(journalAttachment.createdAt)],
    });
  }

  async create(input: CreateAttachmentInput): Promise<JournalAttachment> {
    const id = input.id ?? randomUUID();
    const rows = await this.db
      .insert(journalAttachment)
      .values({
        id,
        journalId: input.journalId,
        filePath: input.filePath,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
        createdAt: nowIso(),
      })
      .returning();
    return rows[0];
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.db
      .delete(journalAttachment)
      .where(eq(journalAttachment.id, id));
    return (result.changes ?? 0) > 0;
  }

  async deleteByJournalId(journalId: string): Promise<number> {
    const result = await this.db
      .delete(journalAttachment)
      .where(eq(journalAttachment.journalId, journalId));
    return result.changes ?? 0;
  }

  async countByJournalId(journalId: string): Promise<number> {
    const rows = await this.db
      .select({ value: count() })
      .from(journalAttachment)
      .where(eq(journalAttachment.journalId, journalId));
    return rows[0]?.value ?? 0;
  }
}