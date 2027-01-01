import type { DateUnderlineMarker, SetDateUnderlineMarkerInput } from './types.js';

export interface DateUnderlineMarkerRepository {
  findByRange(from: string, to: string): Promise<DateUnderlineMarker[]>;
  setByDate(input: SetDateUnderlineMarkerInput): Promise<DateUnderlineMarker | null>;
}