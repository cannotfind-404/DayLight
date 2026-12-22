import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LocalFileStorage } from './local-file-storage.js';
import { MAX_FILE_SIZE } from './file-storage.js';
import { ValidationError } from '../../shared/errors.js';

describe('LocalFileStorage', () => {
  let rootDir: string;
  let attachmentsDir: string;
  let storage: LocalFileStorage;

  beforeAll(() => {
    rootDir = join(tmpdir(), `daylight-storage-test-${randomUUID()}`);
    attachmentsDir = join(rootDir, 'attachments');
    mkdirSync(attachmentsDir, { recursive: true });
    storage = new LocalFileStorage(attachmentsDir);
  });

  afterAll(() => {
    rmSync(rootDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    rmSync(attachmentsDir, { recursive: true, force: true });
    mkdirSync(attachmentsDir, { recursive: true });
  });

  it('saves a file and returns a relative path YYYY/MM/{uuid}.{ext}', async () => {
    const stored = await storage.save({
      data: Buffer.from('hello'),
      mimeType: 'image/png',
      originalName: 'pic.png',
    });

    expect(stored.filePath).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    expect(stored.filePath).not.toContain('attachments');
    expect(stored.filePath).not.toMatch(/^[A-Za-z]:/);
    expect(stored.filePath.startsWith('/')).toBe(false);
    expect(stored.fileSize).toBe(5);
    expect(stored.mimeType).toBe('image/png');
  });

  it('persists the file and reads it back (exists + get)', async () => {
    const payload = Buffer.from('binary-content');
    const stored = await storage.save({ data: payload, mimeType: 'image/jpeg' });

    expect(await storage.exists(stored.filePath)).toBe(true);

    const read = await storage.get(stored.filePath);
    expect(read).not.toBeNull();
    expect(read?.data.equals(payload)).toBe(true);
    expect(read?.filePath).toBe(stored.filePath);
    expect(read?.mimeType).toBe('image/jpeg');
  });

  it('remains accessible through a fresh storage instance (restart-safe)', async () => {
    const stored = await storage.save({ data: Buffer.from('x'), mimeType: 'image/gif' });
    const restarted = new LocalFileStorage(attachmentsDir);
    const read = await restarted.get(stored.filePath);
    expect(read?.data.toString()).toBe('x');
  });

  it('produces distinct paths for separate saves', async () => {
    const a = await storage.save({ data: Buffer.from('a'), mimeType: 'image/png' });
    const b = await storage.save({ data: Buffer.from('b'), mimeType: 'image/png' });
    expect(a.filePath).not.toBe(b.filePath);
  });

  it('rejects non-image mime types without writing a file', async () => {
    await expect(
      storage.save({ data: Buffer.from('x'), mimeType: 'application/pdf' }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(await storage.exists('whatever')).toBe(false);
  });

  it('rejects files exceeding the size limit', async () => {
    const oversized = Buffer.alloc(MAX_FILE_SIZE + 1);
    await expect(
      storage.save({ data: oversized, mimeType: 'image/png' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('delete removes the file and reports whether it existed', async () => {
    const stored = await storage.save({ data: Buffer.from('d'), mimeType: 'image/png' });
    expect(await storage.delete(stored.filePath)).toBe(true);
    expect(await storage.exists(stored.filePath)).toBe(false);
    expect(await storage.delete(stored.filePath)).toBe(false);
  });

  it('get returns null for a missing file', async () => {
    expect(await storage.get('2026/01/missing.png')).toBeNull();
  });

  it('rejects path traversal attempts on read/delete/exists', async () => {
    const escapePath = '../../escape.txt';
    writeFileSync(join(rootDir, 'escape.txt'), 'secret');

    await expect(storage.get(escapePath)).rejects.toBeInstanceOf(ValidationError);
    await expect(storage.exists(escapePath)).rejects.toBeInstanceOf(ValidationError);
    await expect(storage.delete(escapePath)).rejects.toBeInstanceOf(ValidationError);
    expect(existsSync(join(rootDir, 'escape.txt'))).toBe(true);
  });
});