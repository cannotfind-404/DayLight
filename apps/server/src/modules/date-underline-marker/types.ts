export interface DateUnderlineMarker {
  id: string;
  date: string;
  color: string;
  createdAt: string;
}

// color 为 null 表示清空该日横线：仓储层删除该行而非写入空色值，
// 因此表里不存在 color 为空的记录，与契约 DateUnderlineMarkerSchema 的非空 color 一致。
export interface SetDateUnderlineMarkerInput {
  date: string;
  color: string | null;
}