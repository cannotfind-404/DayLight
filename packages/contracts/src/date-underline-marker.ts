import { z } from 'zod';
import { DateStringSchema } from './date.js';
import { IdSchema } from './common.js';
import { MarkerColorSchema } from './date-marker.js';

// 按日期写入/清空横线的请求体：color 只接受单个既有五色之一，或 null（表示清空该日横线）。
// 数组、重复值、多色集合与空串均被拒绝，由 Zod 在边界处拦截，service 层不再重复判断形状。
export const UpsertDateUnderlineMarkerRequestSchema = z.object({
  color: MarkerColorSchema.nullable(),
});
export type UpsertDateUnderlineMarkerRequest = z.infer<
  typeof UpsertDateUnderlineMarkerRequestSchema
>;

// 日期横线实体：与数据库 date_underline_marker 表一一对应（字段说明见 DATA_MODEL §3.5）。
// 与 DateMarker 的差异是刻意设计：一天至多一条、无 updatedAt（改色只换 color 且 id 不变）。
export const DateUnderlineMarkerSchema = z.object({
  id: IdSchema,
  date: DateStringSchema,
  color: MarkerColorSchema,
  createdAt: z.string(),
});
export type DateUnderlineMarker = z.infer<typeof DateUnderlineMarkerSchema>;

// 范围列表查询参数：与 date-markers 对齐，供日历按渲染窗口批量拉取横线。
export const DateUnderlineMarkerQuerySchema = z.object({
  from: DateStringSchema.optional(),
  to: DateStringSchema.optional(),
});
export type DateUnderlineMarkerQuery = z.infer<typeof DateUnderlineMarkerQuerySchema>;