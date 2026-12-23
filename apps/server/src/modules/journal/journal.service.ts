import type {
  Journal as ContractJournal,
  JournalDetail,
  Attachment as ContractAttachment,
  RecycleBinJournalItem,
} from '@daylight/contracts';
import type { FileStorage } from '../../infrastructure/storage/file-storage.js';
import {
  JournalAlreadyExistsError,
  JournalRestoreConflictError,
  NotFoundError,
  UniqueConstraintError,
} from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import type { JournalAttachmentRepository } from '../attachment/attachment.repository.js';
import type { JournalAttachment as DomainAttachment } from '../attachment/types.js';
import type { JournalRepository } from './journal.repository.js';
import type { Journal as DomainJournal } from './types.js';

const DEFAULT_FROM = '0000-01-01';
const DEFAULT_TO = '9999-12-31';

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

function toContractAttachment(a: DomainAttachment): ContractAttachment {
  return {
    id: a.id,
    journalId: a.journalId,
    filePath: a.filePath,
    mimeType: a.mimeType,
    fileSize: a.fileSize,
    createdAt: a.createdAt,
  };
}

export class JournalService {
  constructor(
    private readonly repo: JournalRepository,
    private readonly attachmentRepo: JournalAttachmentRepository,
    private readonly storage: FileStorage,
  ) {}

  async getByDate(date: string): Promise<JournalDetail | null> {
    const journal = await this.repo.findByDate(date);
    if (!journal) return null;
    const attachments = await this.attachmentRepo.findByJournalId(journal.id);
    return { ...toContract(journal), attachments: attachments.map(toContractAttachment) };
  }

  // 返回指定日期范围内存在正常日记的日期列表（升序），用于日历日记存在标记
  async listExistingDates(from?: string, to?: string): Promise<string[]> {
    const start = from ?? DEFAULT_FROM;
    const end = to ?? DEFAULT_TO;
    return this.repo.findExistingDates(start, end);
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

  async listRecycleBin(): Promise<RecycleBinJournalItem[]> {
    const deleted = await this.repo.findDeleted();
    const items: RecycleBinJournalItem[] = [];
    for (const journal of deleted) {
      const attachmentCount = await this.attachmentRepo.countByJournalId(journal.id);
      items.push({ ...toContract(journal), attachmentCount });
    }
    return items;
  }

  async restore(id: string): Promise<ContractJournal> {
    let restored: boolean;
    try {
      restored = await this.repo.restore(id);
    } catch (err) {
      if (err instanceof UniqueConstraintError) {
        throw new JournalRestoreConflictError();
      }
      throw err;
    }
    if (!restored) {
      throw new NotFoundError('journal not found');
    }
    const journal = await this.repo.findById(id);
    if (!journal) {
      throw new NotFoundError('journal not found');
    }
    return toContract(journal);
  }

  async hardDelete(id: string): Promise<void> {
    const journal = await this.repo.findByIdIncludingDeleted(id);
    if (!journal || journal.deletedAt === null) {
      throw new NotFoundError('journal not found');
    }

    const attachments = await this.attachmentRepo.findByJournalId(id);
    const fileRefs = attachments.map((a) => ({ attachmentId: a.id, filePath: a.filePath }));

    await this.attachmentRepo.deleteByJournalId(id);
    await this.repo.hardDelete(id);

    for (const { attachmentId, filePath } of fileRefs) {
      try {
        const deleted = await this.storage.delete(filePath);
        if (!deleted) {
          logger.warn('journal_hard_delete_attachment_file_missing', {
            journalId: id,
            attachmentId,
            filePath,
          });
        }
      } catch (err) {
        logger.error('journal_hard_delete_attachment_file_delete_failed', {
          journalId: id,
          attachmentId,
          filePath,
          reason: (err as Error).message,
        });
      }
    }
  }
}