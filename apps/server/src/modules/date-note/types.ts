// 日期笔记实体：与数据库 `date_note` 表一一对应（字段说明见 DATA_MODEL §3.4）。
export interface DateNote {
  id: string;
  date: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

// 写入/更新日期笔记的入参：date 为 YYYY-MM-DD；content 非空（「清空即删除」由 service 层处理）。
export interface UpsertDateNoteInput {
  date: string;
  content: string;
}