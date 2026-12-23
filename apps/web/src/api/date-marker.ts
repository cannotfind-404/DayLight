// 日期标记 API：F6 仅需「读取显示」，添加/修改/删除操作留待阶段 G6。
import { http } from './client';
import type { DateMarker } from '@daylight/contracts';

// 返回指定日期范围内的手动颜色标记列表，供日历渲染颜色点。
export function listDateMarkers(from?: string, to?: string): Promise<DateMarker[]> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return http.get<DateMarker[]>(`/date-markers${qs ? `?${qs}` : ''}`);
}