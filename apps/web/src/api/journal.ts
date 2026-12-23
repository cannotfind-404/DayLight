// 日记 API：F6 仅需「存在正常日记的日期列表」，其余读写在阶段 G 接入。
import { http } from './client';

// 返回指定日期范围内存在正常日记的日期列表（升序），供日历渲染日记存在标记。
export function listJournalDates(from?: string, to?: string): Promise<string[]> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return http.get<string[]>(`/journals/dates${qs ? `?${qs}` : ''}`);
}