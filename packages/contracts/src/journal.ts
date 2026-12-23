import { z } from 'zod';
import { DateStringSchema } from './date.js';
import { IdSchema } from './common.js';

export const CreateJournalRequestSchema = z.object({
  date: DateStringSchema,
  content: z.string().max(50000, 'Content is too long'),
});
export type CreateJournalRequest = z.infer<typeof CreateJournalRequestSchema>;

export const UpdateJournalRequestSchema = z.object({
  content: z.string().max(50000, 'Content is too long'),
});
export type UpdateJournalRequest = z.infer<typeof UpdateJournalRequestSchema>;

export const JournalSchema = z.object({
  id: IdSchema,
  date: DateStringSchema,
  content: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable(),
});
export type Journal = z.infer<typeof JournalSchema>;

export const RecycleBinJournalItemSchema = JournalSchema.extend({
  attachmentCount: z.number().int().nonnegative(),
});
export type RecycleBinJournalItem = z.infer<typeof RecycleBinJournalItemSchema>;

// 按日期范围查询「存在正常日记」的日期列表（供日历渲染日记存在标记）
export const JournalDatesQuerySchema = z.object({
  from: DateStringSchema.optional(),
  to: DateStringSchema.optional(),
});
export type JournalDatesQuery = z.infer<typeof JournalDatesQuerySchema>;