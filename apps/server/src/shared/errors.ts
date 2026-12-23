import { ErrorCode, type z } from '@daylight/contracts';

export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(ErrorCode.VALIDATION_ERROR, message, 400);
    this.name = 'ValidationError';
  }
}

export class BusinessError extends AppError {
  constructor(message: string) {
    super(ErrorCode.BUSINESS_ERROR, message, 409);
    this.name = 'BusinessError';
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(ErrorCode.NOT_FOUND, message, 404);
    this.name = 'NotFoundError';
  }
}

export class StorageError extends AppError {
  constructor(message: string) {
    super(ErrorCode.STORAGE_ERROR, message, 500);
    this.name = 'StorageError';
  }
}

export class DatabaseError extends AppError {
  constructor(message: string) {
    super(ErrorCode.DATABASE_ERROR, message, 500);
    this.name = 'DatabaseError';
  }
}

export class UniqueConstraintError extends AppError {
  readonly table: string;
  constructor(message: string, table: string) {
    super(ErrorCode.BUSINESS_ERROR, message, 409);
    this.name = 'UniqueConstraintError';
    this.table = table;
  }
}

export class JournalAlreadyExistsError extends AppError {
  constructor(message = 'a journal already exists for this date') {
    super(ErrorCode.JOURNAL_ALREADY_EXISTS, message, 409);
    this.name = 'JournalAlreadyExistsError';
  }
}

export class JournalRestoreConflictError extends AppError {
  constructor(message = 'cannot restore: an active journal already exists for this date') {
    super(ErrorCode.JOURNAL_RESTORE_CONFLICT, message, 409);
    this.name = 'JournalRestoreConflictError';
  }
}

export class InternalError extends AppError {
  constructor(message: string) {
    super(ErrorCode.INTERNAL_ERROR, message, 500);
    this.name = 'InternalError';
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const message = result.error.issues.map((issue) => issue.message).join('; ');
    throw new ValidationError(message);
  }
  return result.data;
}