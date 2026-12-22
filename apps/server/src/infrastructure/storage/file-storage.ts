export const MAX_FILE_SIZE = 10 * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface SaveFileInput {
  data: Buffer | Uint8Array;
  mimeType: string;
  originalName?: string;
}

export interface StoredFile {
  filePath: string;
  fileSize: number;
  mimeType: string;
}

export interface ReadFile extends StoredFile {
  data: Buffer;
}

export interface FileStorage {
  save(input: SaveFileInput): Promise<StoredFile>;
  get(filePath: string): Promise<ReadFile | null>;
  delete(filePath: string): Promise<boolean>;
  exists(filePath: string): Promise<boolean>;
}