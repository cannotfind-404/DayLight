export { z } from 'zod';

export const CONTRACTS_VERSION = '0.1.0';

export type { ApiResponse, ApiSuccess, ApiFailure } from './api.js';
export { ok, fail } from './api.js';

export { ErrorCode } from './error-codes.js';
export type { ErrorCode as ErrorCodeType } from './error-codes.js';

export { DateStringSchema } from './date.js';
export type { DateString } from './date.js';

export { IdSchema } from './common.js';
export type { Id } from './common.js';

export {
  CreateJournalRequestSchema,
  UpdateJournalRequestSchema,
  JournalSchema,
  JournalDetailSchema,
  RecycleBinJournalItemSchema,
  JournalDatesQuerySchema,
} from './journal.js';
export type {
  CreateJournalRequest,
  UpdateJournalRequest,
  Journal,
  JournalDetail,
  RecycleBinJournalItem,
  JournalDatesQuery,
} from './journal.js';

export {
  MARKER_COLORS,
  MarkerColorSchema,
  UpsertDateMarkerRequestSchema,
  DateMarkerSchema,
  DateMarkerQuerySchema,
} from './date-marker.js';
export type {
  MarkerColor,
  UpsertDateMarkerRequest,
  DateMarker,
  DateMarkerQuery,
} from './date-marker.js';

export {
  DATE_NOTE_MAX_LENGTH,
  UpsertDateNoteRequestSchema,
  DateNoteSchema,
  DateNoteQuerySchema,
} from './date-note.js';
export type { UpsertDateNoteRequest, DateNote, DateNoteQuery } from './date-note.js';

export {
  UpsertDateUnderlineMarkerRequestSchema,
  DateUnderlineMarkerSchema,
  DateUnderlineMarkerQuerySchema,
} from './date-underline-marker.js';
export type {
  UpsertDateUnderlineMarkerRequest,
  DateUnderlineMarker,
  DateUnderlineMarkerQuery,
} from './date-underline-marker.js';

export { AttachmentSchema, CreateAttachmentRequestSchema } from './attachment.js';
export type { Attachment, CreateAttachmentRequest } from './attachment.js';

export { SystemInfoSchema } from './system.js';
export type { SystemInfo } from './system.js';

export { ImportResultSchema } from './data-transfer.js';
export type { ImportResult } from './data-transfer.js';