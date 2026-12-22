import type { Journal as ContractJournal } from '@daylight/contracts';
import { JournalAlreadyExistsError, NotFoundError, UniqueConstraintError } from '../../shared/errors.js';
import type { JournalRepository } from './journal.repository.js';
import type { Journal as DomainJournal } from './types.js';

function toContract(j: DomainJournal): ContractJournal {
  return {
    id: j.id,
    date: j.date,
    content: j.content,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
    deletedAt: j.deletedAt,
  };
}

export class JournalService {
  constructor(private readonly repo: JournalRepository) {}

  async getByDate(date: string): Promise<ContractJournal | null> {
    const journal = await this.repo.findByDate(date);
    return journal ? toContract(journal) : null;
  }

  async create(input: { date: string; content: string }): Promise<ContractJournal> {
    const existing = await this.repo.findByDate(input.date);
    if (existing) {
      throw new JournalAlreadyExistsError();
    }
    try {
      const created = await this.repo.create(input);
      return toContract(created);
    } catch (err) {
      if (err instanceof UniqueConstraintError) {
        throw new JournalAlreadyExistsError();
      }
      throw err;
    }
  }

  async update(id: string, input: { content: string }): Promise<ContractJournal> {
    const updated = await this.repo.update(id, input);
    if (!updated) {
      throw new NotFoundError('journal not found');
    }
    return toContract(updated);
  }

  async softDelete(id: string): Promise<void> {
    const deleted = await this.repo.softDelete(id);
    if (!deleted) {
      throw new NotFoundError('journal not found');
    }
  }
}