import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { ValidationError, StorageError } from '../../shared/errors.js';
import type {
  FileStorage,
  ReadFile,
  SaveFileInput,
  StoredFile,
} from './file-storage.js';
import { MAX_FILE_SIZE } from './file-storage.js';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

function currentYearMonth(): { year: string; month: string } {
  const d = new Date();
  return {
    year: String(d.getFullYear()),
    month: String(d.getMonth() + 1).padStart(2, '0'),
  };
}

function normalizeMimeType(mimeType: string): { mimeType: string; ext: string } {
  const key = mimeType.toLowerCase().trim();
  const ext = MIME_TO_EXT[key];
  if (!ext) {
    throw new ValidationError(`unsupported file type: ${mimeType}`);
  }
  return { mimeType: key === 'image/jpg' ? 'image/jpeg' : key, ext };
}

function isNotFoundError(err: unknown): boolean {
  return (err as { code?: string })?.code === 'ENOENT';
}

export class LocalFileStorage implements FileStorage {
  constructor(private readonly attachmentsDir: string) {}

  async save(input: SaveFileInput): Promise<StoredFile> {
    const { mimeType, ext } = normalizeMimeType(input.mimeType);
    const bytes = Buffer.isBuffer(input.data) ? input.data : Buffer.from(input.data);
    if (bytes.length > MAX_FILE_SIZE) {
      throw new ValidationError(
        `file size ${bytes.length} exceeds maximum ${MAX_FILE_SIZE} bytes`,
      );
    }

    const { year, month } = currentYearMonth();
    const id = randomUUID();
    const relativePath = `${year}/${month}/${id}.${ext}`;
    const absolutePath = this.resolveSafeAbsolutePath(relativePath);

    mkdirSync(dirname(absolutePath), { recursive: true });
    try {
      writeFileSync(absolutePath, bytes);
    } catch (err) {
      throw new StorageError(`failed to write attachment: ${(err as Error).message}`);
    }

    return { filePath: relativePath, fileSize: bytes.length, mimeType };
  }

  async get(filePath: string): Promise<ReadFile | null> {
    const absolutePath = this.resolveSafeAbsolutePath(filePath);
    let data: Buffer;
    try {
      data = readFileSync(absolutePath);
    } catch (err) {
      if (isNotFoundError(err)) {
        return null;
      }
      throw new StorageError(`failed to read attachment: ${(err as Error).message}`);
    }
    const ext = extname(filePath).toLowerCase();
    return {
      filePath,
      data,
      fileSize: data.length,
      mimeType: EXT_TO_MIME[ext] ?? 'application/octet-stream',
    };
  }

  async exists(filePath: string): Promise<boolean> {
    return existsSync(this.resolveSafeAbsolutePath(filePath));
  }

  async delete(filePath: string): Promise<boolean> {
    const absolutePath = this.resolveSafeAbsolutePath(filePath);
    try {
      unlinkSync(absolutePath);
      return true;
    } catch (err) {
      if (isNotFoundError(err)) {
        return false;
      }
      throw new StorageError(`failed to delete attachment: ${(err as Error).message}`);
    }
  }

  private resolveSafeAbsolutePath(filePath: string): string {
    const base = resolve(this.attachmentsDir);
    const resolved = resolve(base, filePath);
    if (resolved !== base && !resolved.startsWith(base + sep)) {
      throw new ValidationError(`invalid attachment path: ${filePath}`);
    }
    return resolved;
  }
}