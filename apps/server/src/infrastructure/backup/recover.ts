// 启动期中断恢复：标记存在 → 从自动备份回滚（数据库 + 附件）→ 删标记。
// 设计约束（对应 PLAN_v0.2 §9.4 / §9.5）：
// 1. 必须在打开数据库之前调用：此时无连接、无请求，可安全替换数据库文件与附件目录；
// 2. 恢复永远回滚、从不续跑：不读取阶段信息，重复执行结果一致（备份只读、还原幂等）；
// 3. 删标记是恢复的提交点，严格排在数据库与附件都还原完成之后；
// 4. 恢复失败必须抛错，调用方据此拒绝启动业务服务，绝不在数据状态不确定时继续运行。
import { readdirSync, rmSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { DataPaths } from '../../app/paths.js';
import { StorageError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { deleteImportMarker, readImportMarker } from './import-marker.js';
import { restoreFromBackup } from './snapshot.js';

export interface RecoveryResult {
  recovered: boolean;
  backupDir?: string;
}

// 标记由应用自身写入，正常时 backupDir 必在 backups/ 下；
// 被篡改的标记若指向外部目录，还原会用任意「数据库 + 附件」覆盖本地数据，因此提前拒绝
function assertBackupInsideBackupsDir(paths: DataPaths, backupDir: string): void {
  const backupsRoot = resolve(paths.backupsDir);
  const resolved = resolve(backupDir);
  if (resolved !== backupsRoot && !resolved.startsWith(backupsRoot + sep)) {
    throw new StorageError(`import marker backupDir is outside the backups directory: ${backupDir}`);
  }
}

// 清理上次异常中断遗留的导入临时产物（解压目录 / 上传 zip）。
// 启动时不可能存在进行中的导入，因此可无条件清理；失败只记录，不影响恢复结果。
// 只按自身命名前缀匹配，不碰 import.marker 与任何其他文件。
function sweepImportArtifacts(importTmpDir: string): void {
  let entries: string[];
  try {
    entries = readdirSync(importTmpDir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.startsWith('unzip-') && !entry.startsWith('upload-')) continue;
    try {
      rmSync(join(importTmpDir, entry), { recursive: true, force: true });
    } catch (err) {
      logger.warn('import_artifact_cleanup_failed', {
        entry,
        message: (err as Error)?.message,
      });
    }
  }
}

// 启动时调用一次：有未完成导入则回滚到导入前状态，无标记则直接返回。
// 【失败语义】抛 StorageError；调用方必须中止启动，不得在数据状态不确定时继续服务。
export function recoverIfNeeded(paths: DataPaths): RecoveryResult {
  const marker = readImportMarker(paths.importMarkerFile);
  if (!marker) {
    sweepImportArtifacts(paths.importTmpDir);
    return { recovered: false };
  }

  assertBackupInsideBackupsDir(paths, marker.backupDir);
  // 备份缺失 / 不完整时 restoreFromBackup 抛错且不触碰正式数据，标记保留供下次重试
  restoreFromBackup(paths, marker.backupDir);
  deleteImportMarker(paths.importMarkerFile);
  logger.info('import_recovered', {
    backupDir: marker.backupDir,
    startedAt: marker.startedAt,
  });
  sweepImportArtifacts(paths.importTmpDir);
  return { recovered: true, backupDir: marker.backupDir };
}