import { z } from 'zod';

// 导入结果：导入成功后返回写入的附件数量与本次自动备份目录（备份目录供排查与日志使用）
export const ImportResultSchema = z.object({
  attachmentCount: z.number().int().nonnegative(),
  backupDir: z.string(),
});
export type ImportResult = z.infer<typeof ImportResultSchema>;