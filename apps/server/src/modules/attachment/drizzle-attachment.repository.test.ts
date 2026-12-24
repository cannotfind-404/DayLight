import { describe, expect, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { DrizzleJournalAttachmentRepository } from './drizzle-attachment.repository.js';
import { TestDatabase } from '../../test/test-db.js';

describe('DrizzleJournalAttachmentRepository', () => {
  let tdb: TestDatabase;
  let repo: DrizzleJournalAttachmentRepository;

  beforeAll(() => {
    tdb = new TestDatabase();
    repo = new DrizzleJournalAttachmentRepository(tdb.provider);
  });

  afterAll(() => tdb.close());

  beforeEach(() => tdb.reset());

  it('creates and lists attachments by journal id', async () => {
    await repo.create({
      journalId: 'j1',
      filePath: '2026/12/abc.png',
      mimeType: 'image/png',
      fileSize: 1024,
    });
    await repo.create({
      journalId: 'j1',
      filePath: '2026/12/def.jpg',
      mimeType: 'image/jpeg',
      fileSize: 2048,
    });

    const list = await repo.findByJournalId('j1');
    expect(list).toHaveLength(2);
    expect(list[0].filePath).toBe('2026/12/abc.png');
  });

  it('finds a single attachment by id', async () => {
    const created = await repo.create({
      journalId: 'j1',
      filePath: '2026/12/x.png',
      mimeType: 'image/png',
      fileSize: 1,
    });
    expect(await repo.findById(created.id)).not.toBeNull();
    expect(await repo.findById('missing')).toBeNull();
  });

  it('delete removes one attachment and reports whether it existed', async () => {
    const created = await repo.create({
      journalId: 'j1',
      filePath: '2026/12/x.png',
      mimeType: 'image/png',
      fileSize: 1,
    });
    expect(await repo.delete(created.id)).toBe(true);
    expect(await repo.delete(created.id)).toBe(false);
    expect(await repo.findByJournalId('j1')).toHaveLength(0);
  });

  it('deleteByJournalId removes all attachments of a journal', async () => {
    await repo.create({ journalId: 'j1', filePath: '2026/12/a.png', mimeType: 'image/png', fileSize: 1 });
    await repo.create({ journalId: 'j1', filePath: '2026/12/b.png', mimeType: 'image/png', fileSize: 1 });
    await repo.create({ journalId: 'j2', filePath: '2026/12/c.png', mimeType: 'image/png', fileSize: 1 });

    expect(await repo.deleteByJournalId('j1')).toBe(2);
    expect(await repo.countByJournalId('j1')).toBe(0);
    expect(await repo.countByJournalId('j2')).toBe(1);
  });
});