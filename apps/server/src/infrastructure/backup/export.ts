// D2 导出：一致快照 → 打包 manifest / database.sqlite / attachments → 原子落盘。
// 设计约束（对应 PLAN_v0.2 §3 导出流程与 §9.5）：
// 1. 导出全程只读：只读取正式数据库与附件，不修改、不删除任何源数据；
// 2. 快照与附件必须来自同一状态：先取数据库快照、再复制附件，两步之间若发生
//    并发写入就会得到不一致的包，因此调用方必须先暂停写操作（本模块不加锁）；
// 3. 一致性校验：快照库引用的每个附件都必须已收集进包，否则导出明确失败，
//    绝不产出一个「看起来完整」的残缺包；
// 4. 先写 exports/ 下的临时 zip，成功后 rename 为最终文件名；失败清理临时产物。
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { ZipFile } from 'yazl';
import type { DataPaths } from '../../app/paths.js';
import { StorageError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import {
  copyDirectoryContents,
  inspectBackupContents,
  snapshotDatabase,
  toStorageError,
  type SqliteConnection,
} from './snapshot.js';
import {
  EXPORT_FORMAT_VERSION,
  type ExportManifest,
} from './manifest.js';

// 数据包内的固定条目名（导入侧按同一约定读取）
export const MANIFEST_ENTRY = 'manifest';
export const DATABASE_ENTRY = 'database.sqlite';
export const ATTACHMENTS_ENTRY = 'attachments';

// 临时产物（staging 目录 / 未完成的 zip）超过该时长即视为上次异常中断的残留
const STALE_ARTIFACT_MS = 60 * 60 * 1000;

export interface ExportResult {
  zipFile: string;
  fileName: string;
  attachmentCount: number;
}

// 导出文件名时间戳：本地时间到秒，便于用户识别导出时刻
function exportTimestamp(now: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return [
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
  ].join('-');
}

// 同一秒内重复导出时追加序号，避免覆盖尚未下载完成的 zip
function uniqueZipPath(exportsDir: string, stamp: string): string {
  let candidate = join(exportsDir, `daylight-export-${stamp}.zip`);
  let index = 1;
  while (existsSync(candidate)) {
    index += 1;
    candidate = join(exportsDir, `daylight-export-${stamp}-${index}.zip`);
  }
  return candidate;
}

// 清理上次异常中断留下的临时产物；只按自身命名前缀与时长匹配，不碰用户文件
function sweepStaleArtifacts(exportsDir: string, now: Date): void {
  let entries: string[];
  try {
    entries = readdirSync(exportsDir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.startsWith('.staging-') && !entry.startsWith('.tmp-')) continue;
    try {
      const ageMs = now.getTime() - statSync(join(exportsDir, entry)).mtimeMs;
      if (ageMs > STALE_ARTIFACT_MS) {
        rmSync(join(exportsDir, entry), { recursive: true, force: true });
      }
    } catch (err) {
      logger.warn('export_sweep_failed', { entry, message: (err as Error)?.message });
    }
  }
}

// 把已准备好的快照库、附件与 manifest 流式写入 zip（不把整包读进内存）
async function writeZip(
  zipFile: string,
  stagingDatabase: string,
  stagingAttachments: string,
  attachmentPaths: string[],
  manifest: ExportManifest,
): Promise<void> {
  const zip = new ZipFile();
  zip.addBuffer(Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'), MANIFEST_ENTRY);
  zip.addFile(stagingDatabase, DATABASE_ENTRY);

  if (attachmentPaths.length === 0) {
    // 空库也要保留 attachments/ 目录，使数据包结构始终符合格式约定
    zip.addEmptyDirectory(ATTACHMENTS_ENTRY);
  } else {
    for (const filePath of attachmentPaths) {
      zip.addFile(join(stagingAttachments, filePath), `${ATTACHMENTS_ENTRY}/${filePath}`);
    }
  }

  zip.end();
  await pipeline(zip.outputStream, createWriteStream(zipFile));
}

// 生成导出数据包，返回最终 zip 路径与建议的下载文件名
// 【前置条件】调用方必须保证导出期间没有并发的数据库 / 附件写操作。
// 【失败语义】抛 StorageError，且 exports/ 下不留下半成品 zip。
export async function createExportZip(
  sqlite: SqliteConnection,
  paths: DataPaths,
  options: { appVersion: string; now?: Date },
): Promise<ExportResult> {
  const now = options.now ?? new Date();
  mkdirSync(paths.exportsDir, { recursive: true });
  sweepStaleArtifacts(paths.exportsDir, now);

  const stagingDir = join(paths.exportsDir, `.staging-${randomUUID()}`);
  const tempZip = join(paths.exportsDir, `.tmp-${randomUUID()}.zip`);

  try {
    // 1. 数据库一致性快照
    const stagingDatabase = join(stagingDir, DATABASE_ENTRY);
    await snapshotDatabase(sqlite, stagingDatabase);

    // 2. 收集附件物理文件（按库内 filePath 相对路径）
    const stagingAttachments = join(stagingDir, ATTACHMENTS_ENTRY);
    copyDirectoryContents(paths.attachmentsDir, stagingAttachments);

    // 3. 一致性校验：快照库引用的附件必须全部就位，否则导出失败而非产出残缺包
    const { attachments, missing } = inspectBackupContents(stagingDatabase, stagingAttachments);
    if (missing.length > 0) {
      throw new StorageError(
        `export incomplete: ${missing.length} attachment file(s) missing, first: ${missing[0]}`,
      );
    }

    // 4. 流式打包到临时 zip，成功后 rename 提交
    const manifest: ExportManifest = {
      formatVersion: EXPORT_FORMAT_VERSION,
      appVersion: options.appVersion,
      exportedAt: now.toISOString(),
    };
    await writeZip(tempZip, stagingDatabase, stagingAttachments, attachments, manifest);

    const stamp = exportTimestamp(now);
    const finalZip = uniqueZipPath(paths.exportsDir, stamp);
    renameSync(tempZip, finalZip);
    logger.info('export_created', {
      zipFile: finalZip,
      attachments: attachments.length,
      formatVersion: EXPORT_FORMAT_VERSION,
    });

    return {
      zipFile: finalZip,
      fileName: `daylight-export-${stamp}.zip`,
      attachmentCount: attachments.length,
    };
  } catch (err) {
    rmSync(tempZip, { force: true });
    throw toStorageError(err, 'failed to export data package');
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}