// 备份 / 还原原语：导入前自动备份与中断恢复共用同一套文件级操作。
// 设计约束（对应 PLAN_v0.2 §9.5）：
// 1. 备份先写入 backups/.staging-* 暂存目录，完整校验后再 rename 提交，避免半成品被当成有效备份；
// 2. 还原一律从备份「复制」回正式目录，备份目录全程只读，因此还原幂等、可重复执行；
// 3. 数据库文件与附件目录都用「先备好、再 rename」的方式切换，切换失败不留下半套数据；
// 4. 任何失败抛 StorageError，由调用方决定中止导入并保留标记与备份。
//
// 并发约定：本模块自身不加锁，由调用方保证
// - createBackup 执行期间没有并发的数据库 / 附件写操作；
// - restoreFromBackup 执行前已关闭 SQLite 连接、期间无请求读写正式数据目录，完成后由调用方重新打开。
import Database from 'better-sqlite3';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, isAbsolute, join } from 'node:path';
import type { DataPaths } from '../../app/paths.js';
import { StorageError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';

export type SqliteConnection = InstanceType<typeof Database>;

export interface BackupInfo {
  backupDir: string;
  databaseFile: string;
  attachmentsDir: string;
}

// 把任意错误统一包装为 StorageError，保留原始错误信息供排查（导出流程复用）
export function toStorageError(err: unknown, context: string): StorageError {
  if (err instanceof StorageError) return err;
  const message = (err as Error)?.message ?? String(err);
  return new StorageError(`${context}: ${message}`);
}

// 备份目录名：本地时间到秒，同一秒内多次备份由 uniqueBackupDir 追加序号
function backupTimestamp(now: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return [
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
  ].join('-');
}

function uniqueBackupDir(backupsDir: string, stamp: string): string {
  let candidate = join(backupsDir, stamp);
  let index = 1;
  while (existsSync(candidate)) {
    index += 1;
    candidate = join(backupsDir, `${stamp}-${index}`);
  }
  return candidate;
}

// 附件相对路径安全校验：拒绝绝对路径与 .. 段，避免备份/还原写出附件目录之外
function assertSafeRelativePath(filePath: string): void {
  if (!filePath || filePath.includes('\0')) {
    throw new StorageError('invalid attachment filePath in database');
  }
  if (isAbsolute(filePath) || filePath.split(/[\\/]/).some((seg) => seg === '..')) {
    throw new StorageError(`unsafe attachment filePath in database: ${filePath}`);
  }
}

// WAL 模式下先把日志合并回主库，保证随后的备份 API 读到的是稳定状态
function checkpointWal(sqlite: SqliteConnection): void {
  const mode = sqlite.pragma('journal_mode', { simple: true });
  if (mode === 'wal') {
    sqlite.pragma('wal_checkpoint(TRUNCATE)');
  }
}

// 生成数据库一致性快照（独立、完整、可移植的单文件）
export async function snapshotDatabase(
  sqlite: SqliteConnection,
  destinationFile: string,
): Promise<void> {
  mkdirSync(dirname(destinationFile), { recursive: true });
  try {
    checkpointWal(sqlite);
    await sqlite.backup(destinationFile);
  } catch (err) {
    throw toStorageError(err, 'failed to snapshot database');
  }
}

// 只读打开数据库文件：校验完整性并返回其引用的全部附件相对路径
// 导入校验（D3）与备份一致性校验共用此函数
export function inspectDatabaseFile(databaseFile: string): string[] {
  let db: SqliteConnection;
  try {
    db = new Database(databaseFile, { readonly: true, fileMustExist: true });
  } catch (err) {
    throw toStorageError(err, 'failed to open database file');
  }
  try {
    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') {
      throw new StorageError(`database integrity check failed: ${String(integrity)}`);
    }
    const rows = db
      .prepare('SELECT file_path FROM journal_attachment')
      .all() as { file_path: string }[];
    const paths = rows.map((row) => row.file_path);
    for (const filePath of paths) {
      assertSafeRelativePath(filePath);
    }
    return paths;
  } catch (err) {
    throw toStorageError(err, 'failed to inspect database file');
  } finally {
    db.close();
  }
}

// 附件清单条目：导入时的附件复制与孤儿清理共用
export interface AttachmentRecord {
  id: string;
  filePath: string;
  fileSize: number;
}

// 只读打开数据库文件并返回其引用的全部附件清单
// filePath 一律经过 assertSafeRelativePath 校验，不依赖调用方（如 ZIP 条目检查）的校验
export function readAttachments(databaseFile: string): AttachmentRecord[] {
  let db: SqliteConnection;
  try {
    db = new Database(databaseFile, { readonly: true, fileMustExist: true });
  } catch (err) {
    throw toStorageError(err, 'failed to open database file');
  }
  try {
    const rows = db
      .prepare(
        'SELECT id, file_path AS filePath, file_size AS fileSize FROM journal_attachment',
      )
      .all() as AttachmentRecord[];
    for (const row of rows) {
      assertSafeRelativePath(row.filePath);
    }
    return rows;
  } catch (err) {
    throw toStorageError(err, 'failed to read attachments from database file');
  } finally {
    db.close();
  }
}

// 递归复制目录内容到目标目录（逐项复制，避免依赖 cp 对「目标已存在」的歧义行为）
// 备份与导出打包复用
export function copyDirectoryContents(sourceDir: string, targetDir: string): void {
  mkdirSync(targetDir, { recursive: true });
  if (!existsSync(sourceDir)) return;
  for (const entry of readdirSync(sourceDir)) {
    cpSync(join(sourceDir, entry), join(targetDir, entry), { recursive: true });
  }
}

// 创建导入前备份：数据库快照 + 附件副本，校验通过后才出现在 backups/ 下
// 【前置条件】调用方必须保证执行期间没有并发的数据库 / 附件写操作：
// 本函数先取数据库快照、再复制附件，两步之间存在时间差，并发写入会让
// 快照与附件来自不同状态（D3 由请求阻断保证，本模块自身不加锁）。
// 【失败语义】抛 StorageError 且不留下半成品备份（暂存目录会被清理）。
export async function createBackup(
  sqlite: SqliteConnection,
  paths: DataPaths,
  options: { now?: Date } = {},
): Promise<BackupInfo> {
  mkdirSync(paths.backupsDir, { recursive: true });
  const stagingDir = join(paths.backupsDir, `.staging-${randomUUID()}`);
  try {
    const stagingDatabase = join(stagingDir, 'database.sqlite');
    await snapshotDatabase(sqlite, stagingDatabase);

    const stagingAttachments = join(stagingDir, 'attachments');
    copyDirectoryContents(paths.attachmentsDir, stagingAttachments);

    // 一致性校验：快照数据库引用的每个附件都必须已在备份内，否则该备份无法还原
    const { attachments, missing } = inspectBackupContents(stagingDatabase, stagingAttachments);
    if (missing.length > 0) {
      throw new StorageError(
        `backup incomplete: ${missing.length} attachment file(s) missing, first: ${missing[0]}`,
      );
    }

    const backupDir = uniqueBackupDir(paths.backupsDir, backupTimestamp(options.now ?? new Date()));
    renameSync(stagingDir, backupDir);
    logger.info('backup_created', { backupDir, attachments: attachments.length });

    return {
      backupDir,
      databaseFile: join(backupDir, 'database.sqlite'),
      attachmentsDir: join(backupDir, 'attachments'),
    };
  } catch (err) {
    rmSync(stagingDir, { recursive: true, force: true });
    throw toStorageError(err, 'failed to create backup');
  }
}

// 用备份库替换正式数据库文件
// 【前置条件】调用方必须先关闭 SQLite 连接（Windows 上打开中的库文件无法被 rename 覆盖）
export function replaceDatabaseFile(backupDatabase: string, paths: DataPaths): void {
  mkdirSync(paths.databaseDir, { recursive: true });
  const tempFile = `${paths.databaseFile}.restore-${randomUUID()}`;
  try {
    copyFileSync(backupDatabase, tempFile);
  } catch (err) {
    rmSync(tempFile, { force: true });
    throw toStorageError(err, 'failed to stage database file for restore');
  }

  // 旧库的 WAL / SHM / 回滚日志必须清除：它们与还原后的主库不匹配，
  // 残留会被 SQLite 当成待回放日志而读到已回滚或错误的数据
  removeSqliteSidecars(paths.databaseFile);

  try {
    renameSync(tempFile, paths.databaseFile);
  } catch (err) {
    rmSync(tempFile, { force: true });
    throw toStorageError(err, 'failed to replace database file (is it still open?)');
  }
}

// 用备份附件目录替换正式附件目录
// 先把备份附件完整复制到暂存目录，再用两次 rename 切换：
// 复制失败时正式目录完全不受影响；切换失败则把旧目录放回原位。
function replaceAttachments(backupAttachmentsDir: string, targetDir: string): void {
  const stagingDir = `${targetDir}.restore-${randomUUID()}`;
  const previousDir = `${targetDir}.previous-${randomUUID()}`;

  try {
    copyDirectoryContents(backupAttachmentsDir, stagingDir);
  } catch (err) {
    rmSync(stagingDir, { recursive: true, force: true });
    throw toStorageError(err, 'failed to stage attachments for restore');
  }

  const hadTarget = existsSync(targetDir);
  try {
    if (hadTarget) renameSync(targetDir, previousDir);
    renameSync(stagingDir, targetDir);
  } catch (err) {
    // 回滚：旧目录放回原位，确保正式附件目录仍完整（不留半套数据）
    if (hadTarget && existsSync(previousDir) && !existsSync(targetDir)) {
      try {
        renameSync(previousDir, targetDir);
      } catch {
        // 回滚也失败时无法自愈，交由调用方按失败处理（标记保留，可再次还原）
        logger.error('attachments_swap_rollback_failed', { targetDir, previousDir });
      }
    }
    rmSync(stagingDir, { recursive: true, force: true });
    throw toStorageError(err, 'failed to swap attachments directory');
  }

  // 旧目录已不再被引用，尽力清理；失败只记录，不影响正式目录的可用性
  try {
    rmSync(previousDir, { recursive: true, force: true });
  } catch (err) {
    logger.warn('attachments_previous_cleanup_failed', {
      previousDir,
      message: (err as Error)?.message,
    });
  }
}

// 清理 SQLite 附属文件（-wal / -shm / -journal）
// 只读打开 WAL 模式的库也会在库文件旁生成 -wal / -shm，校验后必须立即清除，
// 否则备份目录会被写入无意义的附属文件，破坏「备份目录内容稳定、只读」的约定
function removeSqliteSidecars(databaseFile: string): void {
  for (const suffix of ['-wal', '-shm', '-journal']) {
    try {
      rmSync(`${databaseFile}${suffix}`, { force: true });
    } catch (err) {
      logger.warn('sqlite_sidecar_cleanup_failed', {
        file: `${databaseFile}${suffix}`,
        message: (err as Error)?.message,
      });
    }
  }
}

// 校验一个「数据库 + 附件目录」组合是否自洽：
// 数据库必须完整可读，且它引用的每个附件都必须真实存在于附件目录内。
// 备份创建（校验备份可用）、还原前校验（校验备份完整）与导出（校验附件齐备）共用
export function inspectBackupContents(
  databaseFile: string,
  attachmentsDir: string,
): { attachments: string[]; missing: string[] } {
  let attachments: string[];
  try {
    attachments = inspectDatabaseFile(databaseFile);
  } finally {
    removeSqliteSidecars(databaseFile);
  }
  const missing = attachments.filter((filePath) => !existsSync(join(attachmentsDir, filePath)));
  return { attachments, missing };
}

// 从备份还原到导入前状态
// 【前置条件】调用方必须先关闭 SQLite 连接，并在本函数返回后重新打开；
// 还原期间不得有请求读写正式数据目录（数据库与附件存在先后切换的窗口）。
// 【失败语义】失败抛 StorageError 并保留备份；调用方必须按失败处理，不得让应用
// 在不完整的数据目录上继续服务。备份只读，因此再次调用本函数即可幂等恢复完整状态。
// 【职责边界】不改动导入标记文件，标记的写/删时机由导入与启动恢复流程负责。
export function restoreFromBackup(paths: DataPaths, backupDir: string): void {
  const backupDatabase = join(backupDir, 'database.sqlite');
  const backupAttachments = join(backupDir, 'attachments');
  if (!existsSync(backupDatabase) || !existsSync(backupAttachments)) {
    throw new StorageError(`backup is missing or incomplete: ${backupDir}`);
  }

  // 还原前校验备份本身：完整性 + 附件齐备。备份有问题时绝不覆盖现有数据
  const { missing } = inspectBackupContents(backupDatabase, backupAttachments);
  if (missing.length > 0) {
    throw new StorageError(
      `backup incomplete, refusing to restore: ${missing.length} attachment file(s) missing, first: ${missing[0]}`,
    );
  }

  replaceDatabaseFile(backupDatabase, paths);
  replaceAttachments(backupAttachments, paths.attachmentsDir);
  logger.info('backup_restored', { backupDir });
}