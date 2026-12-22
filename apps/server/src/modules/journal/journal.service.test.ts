import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DrizzleJournalRepository } from './drizzle-journal.repository.js';
import { DrizzleJournalAttachmentRepository } from '../attachment/drizzle-attachment.repository.js';
import { JournalService } from './journal.service.js';
import { LocalFileStorage } from '../../infrastructure/storage/local-file-storage.js';
import type { FileStorage } from '../../infrastructure/storage/file-storage.js';
import { JournalAlreadyExistsError, NotFoundError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { TestDatabase } from '../../test/test-db.js';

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

class ThrowingDeleteStorage implements FileStorage {
  constructor(private readonly inner: FileStorage) {}
  save = (i: Parameters<FileStorage['save']>[0]) => this.inner.save(i);
  get = (p: string) => this.inner.get(p);
  exists = (p: string) => this.inner.exists(p);
  async delete(): Promise<boolean> {
    throw new Error('simulated file delete failure');
  }
}

class ThrowingHardDeleteJournalRepo extends DrizzleJournalRepository {
  async hardDelete(): Promise<void> {
    throw new Error('simulated db failure');
  }
}

describe('JournalService', () => {
  let tdb: TestDatabase;
  let tmpDir: string;
  let storage: LocalFileStorage;
  let journalRepo: DrizzleJournalRepository;
  let attachmentRepo: DrizzleJournalAttachmentRepository;
  let service: JournalService;

  beforeAll(() => {
    tdb = new TestDatabase();
    tmpDir = mkdtempSync(join(tmpdir(), 'daylight-jrn-svc-'));
    storage = new LocalFileStorage(tmpDir);
    journalRepo = new DrizzleJournalRepository(tdb.db);
    attachmentRepo = new DrizzleJournalAttachmentRepository(tdb.db);
    service = new JournalService(journalRepo, attachmentRepo, storage);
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

  async function addAttachment(journalId: string) {
    const stored = await storage.save({
      data: Buffer.from('fake-png'),
      mimeType: 'image/png',
    });
    return attachmentRepo.create({
      journalId,
      filePath: stored.filePath,
      mimeType: stored.mimeType,
      fileSize: stored.fileSize,
    });
  }

  it('getByDate returns an active journal mapped to the contract shape', async () => {
    const created = await service.create({ date: '2026-12-22', content: 'hello' });
    expect(created).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        date: '2026-12-22',
        content: 'hello',
        deletedAt: null,
      }),
    );
    expect(await service.getByDate('2026-12-22')).not.toBeNull();
  });

  it('getByDate returns null when no active journal exists', async () => {
    expect(await service.getByDate('2026-01-01')).toBeNull();
  });

  it('create rejects a duplicate date with JOURNAL_ALREADY_EXISTS', async () => {
    await service.create({ date: '2026-06-01', content: 'first' });
    await expect(service.create({ date: '2026-06-01', content: 'second' })).rejects.toBeInstanceOf(
      JournalAlreadyExistsError,
    );
  });

  it('create allows a new journal on a date after soft-deleting the previous one', async () => {
    const first = await service.create({ date: '2026-06-02', content: 'old' });
    await service.softDelete(first.id);
    const second = await service.create({ date: '2026-06-02', content: 'new' });
    expect((await service.getByDate('2026-06-02'))?.id).toBe(second.id);
  });

  it('softDelete hides the journal from active queries', async () => {
    const created = await service.create({ date: '2026-05-01', content: 'x' });
    await service.softDelete(created.id);
    expect(await service.getByDate('2026-05-01')).toBeNull();
  });

  it('softDelete throws NotFoundError when the journal does not exist', async () => {
    await expect(service.softDelete('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('update modifies content of an active journal', async () => {
    const created = await service.create({ date: '2026-03-10', content: 'v1' });
    const updated = await service.update(created.id, { content: 'v2' });
    expect(updated.content).toBe('v2');
    expect((await service.getByDate('2026-03-10'))?.content).toBe('v2');
  });

  it('update throws NotFoundError for a missing journal', async () => {
    await expect(service.update('missing', { content: 'x' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('update throws NotFoundError for a soft-deleted journal', async () => {
    const created = await service.create({ date: '2026-03-11', content: 'v1' });
    await service.softDelete(created.id);
    await expect(service.update(created.id, { content: 'v2' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('softDelete keeps attachment records and physical files intact', async () => {
    const journal = await service.create({ date: '2026-09-01', content: 'x' });
    const att = await addAttachment(journal.id);
    await service.softDelete(journal.id);
    expect(await attachmentRepo.findByJournalId(journal.id)).toHaveLength(1);
    expect(await storage.exists(att.filePath)).toBe(true);
    expect(await journalRepo.findByIdIncludingDeleted(journal.id)).not.toBeNull();
  });

  it('hardDelete removes the journal, its attachment records and all physical files', async () => {
    const journal = await service.create({ date: '2026-09-02', content: 'x' });
    await addAttachment(journal.id);
    await addAttachment(journal.id);
    await service.softDelete(journal.id);

    await service.hardDelete(journal.id);

    expect(await journalRepo.findByIdIncludingDeleted(journal.id)).toBeNull();
    expect(await attachmentRepo.findByJournalId(journal.id)).toHaveLength(0);
    expect(countFiles(tmpDir)).toBe(0);
  });

  it('hardDelete throws NotFoundError when the journal does not exist', async () => {
    await expect(service.hardDelete('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('hardDelete throws NotFoundError for an active (non-deleted) journal', async () => {
    const journal = await service.create({ date: '2026-09-03', content: 'x' });
    await addAttachment(journal.id);
    await expect(service.hardDelete(journal.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await journalRepo.findById(journal.id)).not.toBeNull();
    expect(await attachmentRepo.findByJournalId(journal.id)).toHaveLength(1);
  });

  it('hardDelete succeeds and logs a warning when a physical file is already missing', async () => {
    const journal = await service.create({ date: '2026-09-04', content: 'x' });
    const att = await addAttachment(journal.id);
    await storage.delete(att.filePath);
    await service.softDelete(journal.id);

    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    await expect(service.hardDelete(journal.id)).resolves.toBeUndefined();

    expect(await attachmentRepo.findByJournalId(journal.id)).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalledWith(
      'journal_hard_delete_attachment_file_missing',
      expect.objectContaining({
        journalId: journal.id,
        attachmentId: att.id,
        filePath: att.filePath,
      }),
    );
    warnSpy.mockRestore();
  });

  it('hardDelete does not throw and logs an error when storage.delete throws, without leaking journal content', async () => {
    const journal = await service.create({
      date: '2026-09-05',
      content: 'super-secret-diary-content',
    });
    const att = await addAttachment(journal.id);
    await service.softDelete(journal.id);

    const failingService = new JournalService(
      journalRepo,
      attachmentRepo,
      new ThrowingDeleteStorage(storage),
    );

    const errSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    await expect(failingService.hardDelete(journal.id)).resolves.toBeUndefined();

    expect(await journalRepo.findByIdIncludingDeleted(journal.id)).toBeNull();
    expect(await attachmentRepo.findByJournalId(journal.id)).toHaveLength(0);
    expect(errSpy).toHaveBeenCalledWith(
      'journal_hard_delete_attachment_file_delete_failed',
      expect.objectContaining({
        journalId: journal.id,
        attachmentId: att.id,
        filePath: att.filePath,
      }),
    );
    for (const [, fields] of errSpy.mock.calls) {
      expect(JSON.stringify(fields)).not.toContain('super-secret-diary-content');
    }
    errSpy.mockRestore();
  });

  it('hardDelete propagates a database deletion failure', async () => {
    const journal = await service.create({ date: '2026-09-06', content: 'x' });
    await addAttachment(journal.id);
    await service.softDelete(journal.id);

    const failingService = new JournalService(
      new ThrowingHardDeleteJournalRepo(tdb.db),
      attachmentRepo,
      storage,
    );

    await expect(failingService.hardDelete(journal.id)).rejects.toThrow('simulated db failure');
    expect(await journalRepo.findByIdIncludingDeleted(journal.id)).not.toBeNull();
  });
});