export interface DateMarker {
  id: string;
  date: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertDateMarkerInput {
  date: string;
  color: string;
}