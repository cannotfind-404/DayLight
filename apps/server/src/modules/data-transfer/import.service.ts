// 导入服务：解压 → 校验 → （互斥窗）备份 → 写标记 → 换库 → 重装配 → 应用附件 → 清孤儿 → 删标记。
// 安全不变量（对应 PLAN_v0.2 §9.3）：
// 1. 上传与前置校验在 importing 互斥窗之外，允许与导出并发（决策 4）；
// 2. 自动备份 + 换库 + 重装配 + 附件应用 + 清孤儿全程在 importing 全互斥窗内；
// 3. 标记写在备份之后、删在全部完成后；删标记是唯一提交点，其前任何中断都视为未完成导入；
// 4. 回滚失败不释放门禁，交由启动期中断恢复按标记处理（永远回滚，绝不续跑）；
// 5. 附件复用：目标已存在且 fileSize 与数据库记录一致则跳过物理复制，否则从包内复制；
// 6. 孤儿清理只在提交点之前紧邻执行，且只删除新库不再引用的附件。
// 测试专用失败注入（ImportOptions.failpoint）：仅在测试中传入，生产调用不传。
// 抛 SimulatedCrash 表示模拟「进程被杀」——跳过进程内回滚、保留标记、不释放门禁，
// 交由启动期 recoverIfNeeded 处理；抛其他错误走普通失败路径（进程内回滚）。
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join, resolve, sep } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { openPromise, type Entry, type ZipFile } from 'yauzl';
import type { ImportResult } from '@daylight/contracts';
import type { DataPaths } from '../../app/paths.js';
import type { RequestGate } from '../../app/request-gate.js';
import { createDb } from '../../infrastructure/database/client.js';
import { runMigrations } from '../../infrastructure/database/migrate.js';
import type { DatabaseProvider } from '../../infrastructure/database/provider.js';
import {
  createBackup,
  inspectBackupContents,
  readAttachments,
  replaceDatabaseFile,
  restoreFromBackup,
  toStorageError,
  type AttachmentRecord,
  type BackupInfo,
} from '../../infrastructure/backup/snapshot.js';
import {
  ATTACHMENTS_ENTRY,
  DATABASE_ENTRY,
  MANIFEST_ENTRY,
} from '../../infrastructure/backup/export.js';
import { ExportManifestSchema } from '../../infrastructure/backup/manifest.js';
import { deleteImportMarker, writeImportMarker } from '../../infrastructure/backup/import-marker.js';
import { AppError, StorageError, ValidationError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';

// 上传包大小上限：与 PLAN 确认值一致（500MB）；路由引用同一常量，避免两处硬编码漂移
export const MAX_IMPORT_PACKAGE_SIZE = 500 * 1024 * 1024;

// 解压防护上限：单条目 1GB、全部条目累计 2GB
// 允许注入更小的上限仅用于测试：真实上限无法用测试数据构造，注入后生产默认值不变
export interface ImportLimits {
  entryBytes: number;
  totalBytes: number;
}

export const DEFAULT_IMPORT_LIMITS: ImportLimits = {
  entryBytes: 1024 * 1024 * 1024,
  totalBytes: 2 * 1024 * 1024 * 1024,
};

// 导入结果类型由契约包统一定义（前后端共用），此处不再重复声明

// 导入中断点：仅用于测试注入，生产流程不会触发
export type ImportStep =
  | 'marker-written'
  | 'db-swapped'
  | 'attachments-applied'
  | 'before-rollback';

export interface ImportOptions {
  // 测试专用：在指定中断点抛出错误，覆盖「进程内回滚」与「启动期恢复」两条路径
  failpoint?: (step: ImportStep, context: { backupDir: string; markerFile: string }) => void;
  // 测试专用：替换提交点的删标记动作，用于模拟提交失败
  removeMarker?: (markerFile: string) => void;
}

// 模拟「进程在导入中途被杀」：跳过进程内回滚、不释放门禁、保留标记，
// 正式状态交由下次启动的 recoverIfNeeded 回滚
export class SimulatedCrash extends Error {
  constructor(readonly step: ImportStep) {
    super(`simulated crash at import step: ${step}`);
    this.name = 'SimulatedCrash';
  }
}

interface ExtractedPackage {
  databaseFile: string;
  attachmentsDir: string;
}

// 拒绝 NUL、反斜杠、绝对路径、盘符与 .. 段（Zip Slip 防护第一道）
function assertSafeEntryName(name: string): void {
  if (
    name.includes('\0') ||
    name.includes('\\') ||
    name.startsWith('/') ||
    /^[A-Za-z]:/.test(name)
  ) {
    throw new ValidationError(`unsafe entry path: ${name}`);
  }
  if (name.split('/').some((segment) => segment === '..')) {
    throw new ValidationError(`unsafe entry path: ${name}`);
  }
}

// 解析后确认目标仍落在 root 之内（条目名与数据库 filePath 统一生效的第二道防护）
function resolveInside(root: string, relativePath: string): string {
  const target = resolve(root, relativePath);
  if (target !== root && !target.startsWith(root + sep)) {
    throw new ValidationError(`unsafe relative path: ${relativePath}`);
  }
  return target;
}

// 单条目解压：声明值预检 + 实际字节统计两层大小限制
// 中央目录的 uncompressedSize 可被伪造（zip bomb 常见手法），因此必须同时统计真实写入字节
async function extractEntry(
  zip: ZipFile,
  entry: Entry,
  target: string,
  counters: { total: number },
  limits: ImportLimits,
): Promise<void> {
  const name = entry.fileName;
  if (entry.uncompressedSize > limits.entryBytes) {
    throw new ValidationError(`data package entry too large: ${name}`);
  }
  if (counters.total + entry.uncompressedSize > limits.totalBytes) {
    throw new ValidationError('data package exceeds the total decompressed size limit');
  }

  mkdirSync(dirname(target), { recursive: true });
  const stream = await zip.openReadStreamPromise(entry);

  let entryBytes = 0;
  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      entryBytes += chunk.length;
      counters.total += chunk.length;
      if (entryBytes > limits.entryBytes) {
        callback(new ValidationError(`data package entry too large: ${name}`));
        return;
      }
      if (counters.total > limits.totalBytes) {
        callback(new ValidationError('data package exceeds the total decompressed size limit'));
        return;
      }
      callback(null, chunk);
    },
  });

  await pipeline(stream, limiter, createWriteStream(target));
}

// 解压数据包到临时目录：逐条目校验路径并施加大小限制
async function extractPackage(
  zipFile: string,
  workDir: string,
  limits: ImportLimits,
): Promise<ExtractedPackage> {
  const root = resolve(workDir);
  let zip: ZipFile;
  try {
    zip = await openPromise(zipFile, { lazyEntries: true });
  } catch (err) {
    throw new StorageError(`failed to open data package: ${(err as Error).message}`);
  }

  const counters = { total: 0 };
  try {
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName;
      if (name === '') continue;
      assertSafeEntryName(name);
      const target = resolveInside(root, name);

      if (name.endsWith('/')) {
        mkdirSync(target, { recursive: true });
        continue;
      }

      await extractEntry(zip, entry, target, counters, limits);
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw toStorageError(err, 'failed to extract data package');
  } finally {
    try {
      zip.close();
    } catch {
      // eachEntry 结束时可能已自动关闭，重复关闭抛错可忽略
    }
  }

  const databaseFile = join(root, DATABASE_ENTRY);
  if (!existsSync(databaseFile)) {
    throw new ValidationError('data package is missing database.sqlite');
  }
  return { databaseFile, attachmentsDir: join(root, ATTACHMENTS_ENTRY) };
}

// manifest 必须存在且与当前格式版本一致
function assertManifest(workDir: string): void {
  const manifestFile = join(workDir, MANIFEST_ENTRY);
  if (!existsSync(manifestFile)) {
    throw new ValidationError('data package is missing manifest');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(manifestFile, 'utf8'));
  } catch {
    throw new ValidationError('data package manifest is not valid JSON');
  }
  if (!ExportManifestSchema.safeParse(parsed).success) {
    throw new ValidationError('data package manifest does not match the expected format');
  }
}

// 附件清单合法性：重复附件 id 或重复 filePath 都视为非法数据包（PLAN §4 运行时步骤 0）
// 重复 filePath 在数据库层是「合法」的（file_path 只有普通索引、没有唯一约束），
// 但会让「一条记录对应一个物理文件」的假设失效：两条记录指向同一文件，
// 导入后附件数量虚高、附件归属错乱，因此必须在换库前拒绝。
function assertUniqueAttachments(records: AttachmentRecord[]): void {
  const ids = new Set<string>();
  const filePaths = new Set<string>();
  for (const record of records) {
    if (ids.has(record.id)) {
      throw new ValidationError(`data package has duplicate attachment id: ${record.id}`);
    }
    ids.add(record.id);
    if (filePaths.has(record.filePath)) {
      throw new ValidationError(`data package has duplicate attachment filePath: ${record.filePath}`);
    }
    filePaths.add(record.filePath);
  }
}

// 附件大小校验（TEST S07）：包内每个附件文件的实际字节数必须等于数据库记录声明的 fileSize。
// 数据包格式不含内容 hash（PLAN §5 轻量校验取舍），fileSize 是唯一可用的完整性信号：
// 截断或膨胀的附件若被接受，会静默覆盖本地有效文件，并让后续「filePath + fileSize 复用判定」失真，
// 因此必须在换库前拒绝（校验在互斥窗外，失败时正式数据零改动）。
function assertAttachmentSizes(records: AttachmentRecord[], sourceDir: string): void {
  for (const record of records) {
    const source = resolveInside(sourceDir, record.filePath);
    let actual: number;
    try {
      actual = statSync(source).size;
    } catch {
      throw new ValidationError(`data package attachment is unreadable: ${record.filePath}`);
    }
    if (actual !== record.fileSize) {
      throw new ValidationError(
        `data package attachment size mismatch: ${record.filePath} (expected ${record.fileSize}, actual ${actual})`,
      );
    }
  }
}

export class ImportService {
  constructor(
    private readonly provider: DatabaseProvider,
    private readonly paths: DataPaths,
    private readonly limits: ImportLimits = DEFAULT_IMPORT_LIMITS,
  ) {}

  // 上传落盘目录（路由的 multer 使用）
  get uploadDir(): string {
    return this.paths.importTmpDir;
  }

  // 导入主流程；holdGate 为 true 表示回滚失败、门禁保持不释放
  // options 仅在测试中传入（failpoint / removeMarker），生产调用不传即默认行为
  async import(zipFile: string, gate: RequestGate, options: ImportOptions = {}): Promise<ImportResult> {
    const workDir = join(this.paths.importTmpDir, `unzip-${randomUUID()}`);
    let holdGate = false;
    try {
      mkdirSync(workDir, { recursive: true });
      const extracted = await extractPackage(zipFile, workDir, this.limits);
      assertManifest(workDir);

      // 前置校验（互斥窗外）：数据库完整性 → 附件齐备 → 清单无重复 → filePath 安全
      const records = this.validatePackage(extracted);

      // 以下全部在 importing 全互斥窗内
      const release = await gate.acquire('importing');
      try {
        const backup = await createBackup(this.provider.sqlite, this.paths);
        writeImportMarker(this.paths.importMarkerFile, {
          backupDir: backup.backupDir,
          startedAt: new Date().toISOString(),
        });
        try {
          this.triggerFailpoint(options, 'marker-written', backup);
          this.provider.close();
          replaceDatabaseFile(extracted.databaseFile, this.paths);
          this.reconnect();
          this.triggerFailpoint(options, 'db-swapped', backup);
          this.applyAttachments(records, extracted.attachmentsDir);
          this.cleanOrphanAttachments(records);
          this.triggerFailpoint(options, 'attachments-applied', backup);
          // 唯一提交点
          (options.removeMarker ?? deleteImportMarker)(this.paths.importMarkerFile);
        } catch (err) {
          if (err instanceof SimulatedCrash) {
            // 模拟进程被杀：不释放门禁、不做进程内回滚，标记留给启动期恢复
            holdGate = true;
            throw err;
          }
          // 回滚失败时保留标记且不释放门禁，交由启动期中断恢复处理
          if (!this.rollback(backup, options)) holdGate = true;
          throw err;
        }
        return { attachmentCount: records.length, backupDir: backup.backupDir };
      } finally {
        if (!holdGate) release();
      }
    } finally {
      this.cleanupWorkDir(workDir);
    }
  }

  private triggerFailpoint(options: ImportOptions, step: ImportStep, backup: BackupInfo): void {
    options.failpoint?.(step, {
      backupDir: backup.backupDir,
      markerFile: this.paths.importMarkerFile,
    });
  }

  // 数据包内容校验（全部在互斥窗外，可长时间占用而不阻塞业务请求）
  // 底层原语（snapshot.ts）同时服务于备份/还原，对「数据本身有问题」一律抛 StorageError；
  // 但在导入语境下这些错误都源自用户上传的数据包，属于校验失败，统一转成 ValidationError，
  // 避免把「用户传了坏包」报成服务端存储故障（500）。
  private validatePackage(extracted: ExtractedPackage): AttachmentRecord[] {
    try {
      const { missing } = inspectBackupContents(extracted.databaseFile, extracted.attachmentsDir);
      if (missing.length > 0) {
        throw new ValidationError(
          `data package is incomplete: ${missing.length} attachment file(s) missing, first: ${missing[0]}`,
        );
      }
      const records = readAttachments(extracted.databaseFile);
      assertUniqueAttachments(records);
      assertAttachmentSizes(records, extracted.attachmentsDir);
      return records;
    } catch (err) {
      if (err instanceof ValidationError) throw err;
      throw new ValidationError((err as Error)?.message ?? String(err));
    }
  }

  // 临时目录清理：失败只记录，不得让已成功的导入被报告为失败，也不得掩盖原始错误
  private cleanupWorkDir(workDir: string): void {
    try {
      rmSync(workDir, { recursive: true, force: true });
    } catch (err) {
      logger.warn('import_workdir_cleanup_failed', {
        workDir,
        message: (err as Error)?.message,
      });
    }
  }

  // 换库后重建连接并执行迁移，再交给 provider；Repository/Service 通过 getter 自动使用新连接
  private reconnect(): void {
    const handle = createDb(this.paths.databaseFile);
    try {
      runMigrations(handle.db);
    } catch (err) {
      handle.sqlite.close();
      throw err;
    }
    this.provider.swap(handle);
  }

  // 附件应用：目标已存在且大小与数据库记录一致则跳过物理复制（PLAN §5 附件复用规则），
  // 否则从包内复制。路径均再做一次包含性校验（readAttachments 已完成安全相对路径校验）。
  private applyAttachments(records: AttachmentRecord[], sourceDir: string): void {
    for (const record of records) {
      const source = resolveInside(sourceDir, record.filePath);
      if (!existsSync(source)) {
        throw new StorageError(`attachment missing in data package: ${record.filePath}`);
      }
      const target = resolveInside(this.paths.attachmentsDir, record.filePath);
      if (existsSync(target) && statSync(target).size === record.fileSize) continue;
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target);
    }
  }

  // 孤儿清理：仅删除新库不再引用的附件；仅在提交点之前紧邻执行，失败只记录
  private cleanOrphanAttachments(records: AttachmentRecord[]): void {
    const keep = new Set(records.map((record) => record.filePath));
    const walk = (dir: string, prefix: string): void => {
      if (!existsSync(dir)) return;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        const absolute = join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(absolute, relative);
          continue;
        }
        if (keep.has(relative)) continue;
        try {
          rmSync(absolute, { force: true });
        } catch (err) {
          logger.warn('import_orphan_cleanup_failed', {
            file: relative,
            message: (err as Error)?.message,
          });
        }
      }
    };
    walk(this.paths.attachmentsDir, '');
  }

  // 失败回滚：从只读备份还原数据库与附件并重建连接，成功后删除标记
  // 返回 false 表示回滚本身失败（标记保留、门禁不释放，由启动恢复兜底）
  private rollback(backup: BackupInfo, options: ImportOptions = {}): boolean {
    try {
      // 测试注入点：模拟回滚本身失败（S15），此时标记保留、门禁不释放
      this.triggerFailpoint(options, 'before-rollback', backup);
      try {
        this.provider.close();
      } catch {
        // 连接可能已在换库前关闭，忽略
      }
      restoreFromBackup(this.paths, backup.backupDir);
      this.reconnect();
      deleteImportMarker(this.paths.importMarkerFile);
      return true;
    } catch (err) {
      logger.error('import_rollback_failed', {
        backupDir: backup.backupDir,
        message: (err as Error)?.message,
      });
      return false;
    }
  }
}