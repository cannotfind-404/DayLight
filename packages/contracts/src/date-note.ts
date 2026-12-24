import { z } from 'zod';
import { DateStringSchema } from './date.js';
import { IdSchema } from './common.js';

// 日期笔记正文的字符上限：契约校验与前端 maxlength / 字数计数共用同一来源。
export const DATE_NOTE_MAX_LENGTH = 30;

// 写入/更新日期笔记的请求体：content 允许空串（清空语义由 service 层处理），但不得超过 30 字符。
export const UpsertDateNoteRequestSchema = z.object({
  content: z.string().max(DATE_NOTE_MAX_LENGTH, 'Content is too long'),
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

// 范围列表查询参数：与 date-markers 对齐，供日历按渲染窗口批量拉取笔记。
export const DateNoteQuerySchema = z.object({
  from: DateStringSchema.optional(),
  to: DateStringSchema.optional(),
});
export type DateNoteQuery = z.infer<typeof DateNoteQuerySchema>;