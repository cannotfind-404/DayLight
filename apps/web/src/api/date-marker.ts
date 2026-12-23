// 日期标记 API：F6 读取显示；阶段 G6 接入添加/修改/删除。
import { http } from './client';
import type { DateMarker, MarkerColor } from '@daylight/contracts';

// 返回指定日期范围内的手动颜色标记列表，供日历渲染荧光笔背景。
export function listDateMarkers(from?: string, to?: string): Promise<DateMarker[]> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return http.get<DateMarker[]>(`/date-markers${qs ? `?${qs}` : ''}`);
}

// 为指定日期设置（添加或修改）颜色标记。
export function upsertDateMarker(date: string, color: MarkerColor): Promise<DateMarker> {
  return http.put<DateMarker>(`/date-markers/${date}`, { color });
}

// 移除指定日期的手动颜色标记。
export function deleteDateMarker(date: string): Promise<void> {
  return http.delete(`/date-markers/${date}`);
}