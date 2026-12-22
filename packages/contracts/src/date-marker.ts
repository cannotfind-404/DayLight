import { z } from 'zod';
import { DateStringSchema } from './date.js';
import { IdSchema } from './common.js';

export const MARKER_COLORS = ['terracotta', 'sage', 'blue', 'rose', 'lavender'] as const;

export const MarkerColorSchema = z.enum(MARKER_COLORS);
export type MarkerColor = z.infer<typeof MarkerColorSchema>;

export const UpsertDateMarkerRequestSchema = z.object({
  color: MarkerColorSchema,
});
export type UpsertDateMarkerRequest = z.infer<typeof UpsertDateMarkerRequestSchema>;

export const DateMarkerSchema = z.object({
  id: IdSchema,
  date: DateStringSchema,
  color: MarkerColorSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DateMarker = z.infer<typeof DateMarkerSchema>;

export const DateMarkerQuerySchema = z.object({
  from: DateStringSchema.optional(),
  to: DateStringSchema.optional(),
});
export type DateMarkerQuery = z.infer<typeof DateMarkerQuerySchema>;