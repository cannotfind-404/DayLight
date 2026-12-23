// 系统信息 API：供 Settings 占位页展示应用名、版本与数据目录路径。
import { http } from './client';
import type { SystemInfo } from '@daylight/contracts';

// 获取应用系统信息（v0.1 不含鉴权，本机单用户）。
export function getSystemInfo(): Promise<SystemInfo> {
  return http.get<SystemInfo>('/system/info');
}