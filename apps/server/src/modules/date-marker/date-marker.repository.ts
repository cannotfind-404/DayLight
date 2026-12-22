import type { DateMarker, UpsertDateMarkerInput } from './types.js';

export interface DateMarkerRepository {
  findByDate(date: string): Promise<DateMarker | null>;
  findByRange(from: string, to: string): Promise<DateMarker[]>;
  upsert(input: UpsertDateMarkerInput): Promise<DateMarker>;
  deleteByDate(date: string): Promise<boolean>;
}