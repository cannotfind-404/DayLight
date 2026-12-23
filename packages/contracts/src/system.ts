import { z } from 'zod';

// 系统信息：供前端 Settings 占位页展示应用名、版本与数据目录路径（v0.1 不涉及鉴权，本机单用户）
export const SystemInfoSchema = z.object({
  appName: z.string(),
  version: z.string(),
  dataDir: z.string(),
});
export type SystemInfo = z.infer<typeof SystemInfoSchema>;