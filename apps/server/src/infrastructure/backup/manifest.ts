// 导出包 manifest：数据包格式契约，与数据库 migration 版本完全独立。
// 决策依据（PLAN_v0.2 §D2 / 用户确认）：格式版本用独立的 formatVersion，
// 不使用 migration 数量或数据库 schema 版本，两者语义互不影响。
import { z } from '@daylight/contracts';

// 当前数据包格式版本；导入时只接受等于该值的包
export const EXPORT_FORMAT_VERSION = 1;

export const ExportManifestSchema = z.object({
  formatVersion: z.literal(EXPORT_FORMAT_VERSION),
  appVersion: z.string().min(1),
  exportedAt: z.string().min(1),
});

export type ExportManifest = z.infer<typeof ExportManifestSchema>;