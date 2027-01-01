// 日期横线 API：日历格横线渲染（范围拉取）+「标记与笔记」tab 的读写。
import { http } from './client';
import type { DateUnderlineMarker, MarkerColor } from '@daylight/contracts';

// 返回指定日期范围内的日期横线列表，供日历格渲染底部横线。
export function listDateUnderlineMarkers(
  from?: string,
  to?: string,
): Promise<DateUnderlineMarker[]> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return http.get<DateUnderlineMarker[]>(`/date-underline-markers${qs ? `?${qs}` : ''}`);
}

// 为指定日期设置（添加或改色）横线；同日重复设置只改色，id 不变。
export function upsertDateUnderlineMarker(
  date: string,
  color: MarkerColor,
): Promise<DateUnderlineMarker> {
  return http.put<DateUnderlineMarker>(`/date-underline-markers/${date}`, { color });
}

// 清空指定日期横线：后端 DELETE 与 PUT { color: null } 等价且幂等，
// 此处选用 DELETE 以省去 null 语义的类型分支；无横线时同样返回成功。
export function deleteDateUnderlineMarker(date: string): Promise<{ deleted: boolean }> {
  return http.delete<{ deleted: boolean }>(`/date-underline-markers/${date}`);
}