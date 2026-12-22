import type { CreateJournalInput, Journal, UpdateJournalInput } from './types.js';

export interface JournalRepository {
  findByDate(date: string): Promise<Journal | null>;
  findById(id: string): Promise<Journal | null>;
  findByIdIncludingDeleted(id: string): Promise<Journal | null>;
  create(input: CreateJournalInput): Promise<Journal>;
  update(id: string, input: UpdateJournalInput): Promise<Journal | null>;
  softDelete(id: string): Promise<boolean>;
  restore(id: string): Promise<boolean>;
  hardDelete(id: string): Promise<void>;
  findDeleted(): Promise<Journal[]>;
  findExistingDates(from: string, to: string): Promise<string[]>;
}