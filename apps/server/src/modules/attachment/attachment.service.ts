import type { Attachment as ContractAttachment } from '@daylight/contracts';
import type { FileStorage, ReadFile } from '../../infrastructure/storage/file-storage.js';
import { NotFoundError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import type { JournalRepository } from '../journal/journal.repository.js';
import type { JournalAttachmentRepository } from './attachment.repository.js';
import type { JournalAttachment as DomainAttachment } from './types.js';

function toContract(a: DomainAttachment): ContractAttachment {
  return {
    id: a.id,
    journalId: a.journalId,
    filePath: a.filePath,
    mimeType: a.mimeType,
    fileSize: a.fileSize,
    createdAt: a.createdAt,
  };
}

export class AttachmentService {
  constructor(
    private readonly attachmentRepo: JournalAttachmentRepository,
    private readonly storage: FileStorage,
    private readonly journalRepo: JournalRepository,
  ) {}

  async upload(input: {
    journalId: string;
    data: Buffer;
    mimeType: string;
  }): Promise<ContractAttachment> {
    const journal = await this.journalRepo.findById(input.journalId);
    if (!journal) {
      throw new NotFoundError('journal not found');
    }

    const stored = await this.storage.save({
      data: input.data,
      mimeType: input.mimeType,
    });

    let created: DomainAttachment;
    try {
      created = await this.attachmentRepo.create({
        journalId: input.journalId,
        filePath: stored.filePath,
        mimeType: stored.mimeType,
        fileSize: stored.fileSize,
      });
    } catch (err) {
      try {
        await this.storage.delete(stored.filePath);
      } catch (cleanupErr) {
        logger.error('attachment_cleanup_failed', {
          filePath: stored.filePath,
          reason: (cleanupErr as Error).message,
        });
      }
      throw err;
    }

    return toContract(created);
  }

  async read(id: string): Promise<{ data: Buffer; mimeType: string }> {
    const attachment = await this.attachmentRepo.findById(id);
    if (!attachment) {
      throw new NotFoundError('attachment not found');
    }

    let stored: ReadFile | null;
    try {
      stored = await this.storage.get(attachment.filePath);
    } catch (err) {
      logger.error('attachment_file_read_failed', {
        id,
        filePath: attachment.filePath,
        reason: (err as Error).message,
      });
      throw err;
    }

    if (!stored) {
      logger.warn('attachment_file_missing_on_read', {
        id,
        filePath: attachment.filePath,
      });
      throw new NotFoundError('attachment file not found');
    }

    return {
      data: stored.data,
      mimeType: attachment.mimeType,
    };
  }

  async delete(id: string): Promise<void> {
    const attachment = await this.attachmentRepo.findById(id);
    if (!attachment) {
      throw new NotFoundError('attachment not found');
    }

    await this.attachmentRepo.delete(id);

    try {
      const deleted = await this.storage.delete(attachment.filePath);
      if (!deleted) {
        logger.warn('attachment_file_missing_on_delete', {
          id,
          filePath: attachment.filePath,
        });
      }
    } catch (err) {
      logger.error('attachment_file_delete_failed', {
        id,
        filePath: attachment.filePath,
        reason: (err as Error).message,
      });
      throw err;
    }
  }
}