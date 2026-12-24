// 导出服务：调用导出原语生成数据包，并负责下载结束后的临时文件清理。
// 决策依据：导出副本只用于浏览器下载，不长期保留历史 zip，因此下载完成后立即删除。
import { rmSync } from 'node:fs';
import type { DataPaths } from '../../app/paths.js';
import { createExportZip, type ExportResult } from '../../infrastructure/backup/export.js';
import type { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { logger } from '../../shared/logger.js';

export class ExportService {
  constructor(
    private readonly provider: DatabaseProvider,
    private readonly paths: DataPaths,
    private readonly appVersion: string,
  ) {}

  // 生成全量数据包（导出期间要求无并发写，由请求层串行化保证）
  async export(): Promise<ExportResult> {
    return createExportZip(this.provider.sqlite, this.paths, { appVersion: this.appVersion });
  }

  // 删除临时 zip：正常下载结束与客户端中断都会调用，因此必须可重复执行
  discard(zipFile: string): void {
    try {
      rmSync(zipFile, { force: true });
    } catch (err) {
      logger.warn('export_cleanup_failed', { zipFile, message: (err as Error)?.message });
    }
  }
}