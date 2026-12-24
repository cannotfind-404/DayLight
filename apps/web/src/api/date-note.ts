// 日期笔记 API：日历格展示（范围拉取）+ 「标记与笔记」tab 的读写。
import { http } from './client';
import type { DateNote } from '@daylight/contracts';

// 返回指定日期范围内的日期笔记列表，供日历格渲染当日笔记。
export function listDateNotes(from?: string, to?: string): Promise<DateNote[]> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return http.get<DateNote[]>(`/date-notes${qs ? `?${qs}` : ''}`);
}

// 取指定日期的笔记；不存在时后端返回 data: null（非 404）。
export function getDateNote(date: string): Promise<DateNote | null> {
  return http.get<DateNote | null>(`/date-notes/${date}`);
}

// 写入指定日期笔记；内容为空串时后端按「清空」语义处理并返回 null。
export function upsertDateNote(date: string, content: string): Promise<DateNote | null> {
  return http.put<DateNote | null>(`/date-notes/${date}`, { content });
}

// 删除指定日期笔记；不存在时后端抛 NOT_FOUND。
export function deleteDateNote(date: string): Promise<void> {
  return http.delete(`/date-notes/${date}`);
}