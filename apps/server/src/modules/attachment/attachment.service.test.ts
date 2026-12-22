import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DrizzleJournalAttachmentRepository } from './drizzle-attachment.repository.js';
import { DrizzleJournalRepository } from '../journal/drizzle-journal.repository.js';
import { AttachmentService } from './attachment.service.js';
import { LocalFileStorage } from '../../infrastructure/storage/local-file-storage.js';
import { MAX_FILE_SIZE } from '../../infrastructure/storage/file-storage.js';
import { NotFoundError, ValidationError } from '../../shared/errors.js';
import { TestDatabase } from '../../test/test-db.js';
import type { JournalAttachmentRepository } from './attachment.repository.js';
import type { JournalAttachment } from './types.js';

function countFiles(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      n += countFiles(full);
    } else {
      n++;
    }
  }
  return n;
}

class ThrowingCreateRepo implements JournalAttachmentRepository {
  async create(): Promise<JournalAttachment> {
    throw new Error('simulated db failure');
  }
  async findById(): Promise<JournalAttachment | null> {
    return null;
  }
  async findByJournalId(): Promise<JournalAttachment[]> {
    return [];
  }
  async delete(): Promise<boolean> {
    return false;
  }
  async deleteByJournalId(): Promise<number> {
    return 0;
  }
  async countByJournalId(): Promise<number> {
    return 0;
  }
}

describe('AttachmentService', () => {
  let tdb: TestDatabase;
  let tmpDir: string;
  let storage: LocalFileStorage;
  let journalRepo: DrizzleJournalRepository;
  let attachmentRepo: DrizzleJournalAttachmentRepository;
  let service: AttachmentService;

  beforeAll(() => {
    tdb = new TestDatabase();
    tmpDir = mkdtempSync(join(tmpdir(), 'daylight-att-svc-'));
    storage = new LocalFileStorage(tmpDir);
    journalRepo = new DrizzleJournalRepository(tdb.db);
    attachmentRepo = new DrizzleJournalAttachmentRepository(tdb.db);
    service = new AttachmentService(attachmentRepo, storage, journalRepo);
  });

  afterAll(() => {
    tdb.close();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    tdb.reset();
    rmSync(tmpDir, { recursive: true, force: true });
    mkdirSync(tmpDir, { recursive: true });
  });

  const png = Buffer.from('fake-png-bytes');

  it('upload persists the file and returns the contract shape', async () => {
    const journal = await journalRepo.create({ date: '2026-12-22', content: 'x' });
    const attachment = await service.upload({
      journalId: journal.id,
      data: png,
      mimeType: 'image/png',
    });
    expect(attachment).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        journalId: journal.id,
        mimeType: 'image/png',
        fileSize: png.length,
      }),
    );
    expect(attachment.filePath).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]+\.png$/);
    expect(await storage.exists(attachment.filePath)).toBe(true);
    expect(await attachmentRepo.findById(attachment.id)).not.toBeNull();
  });

  it('upload rejects a non-existent journal with NotFoundError and leaves no file', async () => {
    await expect(
      service.upload({ journalId: 'missing', data: png, mimeType: 'image/png' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(countFiles(tmpDir)).toBe(0);
  });

  it('upload rejects a soft-deleted journal with NotFoundError', async () => {
    const journal = await journalRepo.create({ date: '2026-06-01', content: 'x' });
    await journalRepo.softDelete(journal.id);
    await expect(
      service.upload({ journalId: journal.id, data: png, mimeType: 'image/png' }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('upload rejects an unsupported mime type with ValidationError and leaves no file', async () => {
    const journal = await journalRepo.create({ date: '2026-06-02', content: 'x' });
    await expect(
      service.upload({ journalId: journal.id, data: png, mimeType: 'text/plain' }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(countFiles(tmpDir)).toBe(0);
  });

  it('upload rejects an oversized file with ValidationError and leaves no file', async () => {
    const journal = await journalRepo.create({ date: '2026-06-03', content: 'x' });
    const tooBig = Buffer.alloc(MAX_FILE_SIZE + 1);
    await expect(
      service.upload({ journalId: journal.id, data: tooBig, mimeType: 'image/png' }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(countFiles(tmpDir)).toBe(0);
  });

  it('delete removes the db record and the physical file', async () => {
    const journal = await journalRepo.create({ date: '2026-07-01', content: 'x' });
    const attachment = await service.upload({
      journalId: journal.id,
      data: png,
      mimeType: 'image/png',
    });
    await service.delete(attachment.id);
    expect(await attachmentRepo.findById(attachment.id)).toBeNull();
    expect(await storage.exists(attachment.filePath)).toBe(false);
  });

  it('delete rejects a missing attachment with NotFoundError', async () => {
    await expect(service.delete('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('delete succeeds (no throw) when the physical file is already missing', async () => {
    const journal = await journalRepo.create({ date: '2026-07-02', content: 'x' });
    const attachment = await service.upload({
      journalId: journal.id,
      data: png,
      mimeType: 'image/png',
    });
    await storage.delete(attachment.filePath);
    await expect(service.delete(attachment.id)).resolves.toBeUndefined();
    expect(await attachmentRepo.findById(attachment.id)).toBeNull();
  });

  it('upload rolls back the saved file when db create fails and rethrows the original error', async () => {
    const journal = await journalRepo.create({ date: '2026-08-01', content: 'x' });
    const failingService = new AttachmentService(
      new ThrowingCreateRepo(),
      storage,
      journalRepo,
    );
    await expect(
      failingService.upload({ journalId: journal.id, data: png, mimeType: 'image/png' }),
    ).rejects.toThrow('simulated db failure');
    expect(countFiles(tmpDir)).toBe(0);
  });
});