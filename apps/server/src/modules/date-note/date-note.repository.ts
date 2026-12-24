import type { DateNote, UpsertDateNoteInput } from './types.js';

// 日期笔记仓库抽象：隔离具体存储实现，供 service 层依赖注入使用。
export interface DateNoteRepository {
  // 按日期查询笔记，无则返回 null。
  findByDate(date: string): Promise<DateNote | null>;
  // 按日期范围（含端点）查询笔记，按日期升序返回，供日历批量渲染。
  findByRange(from: string, to: string): Promise<DateNote[]>;
  // 按日期唯一写入：已存在则更新内容，否则新建。
  upsert(input: UpsertDateNoteInput): Promise<DateNote>;
  // 按日期删除笔记，返回是否有记录被删除。
  deleteByDate(date: string): Promise<boolean>;
}