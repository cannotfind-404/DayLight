import { z } from 'zod';
import { IdSchema } from './common.js';

export const AttachmentSchema = z.object({
  id: IdSchema,
  journalId: IdSchema,
  filePath: z.string(),
  mimeType: z.string(),
  fileSize: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type Attachment = z.infer<typeof AttachmentSchema>;

export const CreateAttachmentRequestSchema = z.object({
  journalId: IdSchema,
});
export type CreateAttachmentRequest = z.infer<typeof CreateAttachmentRequestSchema>;