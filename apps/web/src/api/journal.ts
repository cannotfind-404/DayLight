// 日记 API：F6 用「存在正常日记的日期列表」；阶段 G 接入按日期读写、软删除与回收站。
import { http } from './client';
import type { Journal, JournalDetail, RecycleBinJournalItem } from '@daylight/contracts';

// 返回指定日期范围内存在正常日记的日期列表（升序），供日历渲染日记存在标记。
export function listJournalDates(from?: string, to?: string): Promise<string[]> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return http.get<string[]>(`/journals/dates${qs ? `?${qs}` : ''}`);
}

// 取指定日期的正常日记（含附件列表）；不存在时后端返回 data: null（非 404）。
export function getJournalByDate(date: string): Promise<JournalDetail | null> {
  return http.get<JournalDetail | null>(`/journals/${date}`);
}

// 为指定日期新建日记（每天最多一篇，已存在后端抛 JOURNAL_ALREADY_EXISTS）。
export function createJournal(date: string, content: string): Promise<Journal> {
  return http.post<Journal>('/journals', { date, content });
}

// 更新日记正文。
export function updateJournal(id: string, content: string): Promise<Journal> {
  return http.patch<Journal>(`/journals/${id}`, { content });
}

// 软删除：移入回收站，不立即删库、不删附件。
export function softDeleteJournal(id: string): Promise<void> {
  return http.delete(`/journals/${id}`);
}

// 回收站列表（含附件数量），按删除时间倒序。
export function listRecycleBin(): Promise<RecycleBinJournalItem[]> {
  return http.get<RecycleBinJournalItem[]>('/recycle-bin/journals');
}

// 恢复回收站日记到原日期；原日期已存在正常日记时后端抛 JOURNAL_RESTORE_CONFLICT。
export function restoreJournal(id: string): Promise<Journal> {
  return http.post<Journal>(`/recycle-bin/journals/${id}/restore`);
}

// 彻底删除：移除记录并清理附件物理文件，不可恢复。
export function hardDeleteJournal(id: string): Promise<void> {
  return http.delete(`/recycle-bin/journals/${id}`);
}