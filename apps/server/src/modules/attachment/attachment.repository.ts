import type { CreateAttachmentInput, JournalAttachment } from './types.js';

export interface JournalAttachmentRepository {
  findById(id: string): Promise<JournalAttachment | null>;
  findByJournalId(journalId: string): Promise<JournalAttachment[]>;
  create(input: CreateAttachmentInput): Promise<JournalAttachment>;
  delete(id: string): Promise<boolean>;
  deleteByJournalId(journalId: string): Promise<number>;
  countByJournalId(journalId: string): Promise<number>;
}