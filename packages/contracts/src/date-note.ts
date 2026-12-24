import { z } from 'zod';
import { DateStringSchema } from './date.js';
import { IdSchema } from './common.js';

// 写入/更新日期笔记的请求体：content 允许空串（清空语义由 service 层处理），但不得超过 30 字符。
export const UpsertDateNoteRequestSchema = z.object({
  content: z.string().max(30, 'Content is too long'),
});
export type UpsertDateNoteRequest = z.infer<typeof UpsertDateNoteRequestSchema>;

// 日期笔记实体：与数据库 date_note 表一一对应（字段说明见 DATA_MODEL §3.4）。
export const DateNoteSchema = z.object({
  id: IdSchema,
  date: DateStringSchema,
  content: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DateNote = z.infer<typeof DateNoteSchema>;