// 启动期中断恢复的集成测试：真实文件数据库 + 真实附件目录 + 真实备份目录。
// 覆盖范围：
// - 无标记：不做任何数据改动，仅清理上次异常中断遗留的导入临时产物；
// - 有标记：从备份回滚数据库与附件、删除标记，且重复调用幂等；
// - 标记异常（备份缺失 / 备份损坏 / 标记损坏 / backupDir 越界）：明确报错且不触碰正式数据。
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolvePaths, type DataPaths } from '../../app/paths.js';
import { createDb, type DbHandle } from '../../infrastructure/database/client.js';
import { runMigrations } from '../../infrastructure/database/migrate.js';
import { StorageError } from '../../shared/errors.js';
import { writeImportMarker } from './import-marker.js';
import { recoverIfNeeded } from './recover.js';
import { createBackup, replaceDatabaseFile } from './snapshot.js';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';

interface JournalRow {
  id: string;
  date: string;
  content: string;
}

function insertJournal(handle: DbHandle, date: string, content: string): string {
  const id = randomUUID();
  handle.sqlite
    .prepare(
      'INSERT INTO journal (id, date, content, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)',
    )
    .run(id, date, content, TIMESTAMP, TIMESTAMP);
  return id;
}

function insertAttachment(handle: DbHandle, journalId: string, filePath: string, fileSize: number): void {
  handle.sqlite
    .prepare(
      `INSERT INTO journal_attachment (id, journal_id, file_path, mime_type, file_size, created_at)
       VALUES (?, ?, ?, 'image/png', ?, ?)`,
    )
    .run(randomUUID(), journalId, filePath, fileSize, TIMESTAMP);
}

function writeAttachment(root: string, filePath: string, bytes: string): void {
  mkdirSync(dirname(join(root, filePath)), { recursive: true });
  writeFileSync(join(root, filePath), bytes);
}

function readJournals(databaseFile: string): JournalRow[] {
  const db = new Database(databaseFile, { readonly: true, fileMustExist: true });
  try {
    return db.prepare('SELECT id, date, content FROM journal ORDER BY date').all() as JournalRow[];
  } finally {
    db.close();
  }
}

function listFiles(root: string, prefix = ''): string[] {
  if (!existsSync(root)) return [];
  const result: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      result.push(...listFiles(join(root, entry.name), relative));
    } else {
      result.push(relative);
    }
  }
  return result.sort();
}

describe('recoverIfNeeded', () => {
  let rootDir: string;
  let paths: DataPaths;
  let handle: DbHandle;
  let backupDir: string;
  let preJournals: JournalRow[];
  let preFiles: string[];

  beforeEach(async () => {
    rootDir = join(tmpdir(), `daylight-recover-test-${randomUUID()}`);
    paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
    handle = createDb(paths.databaseFile);
    runMigrations(handle.db);

    // 恢复前的正式数据：一条日记 + 一个被引用的附件
    const journalId = insertJournal(handle, '2026-01-01', '恢复前的日记');
    insertAttachment(handle, journalId, '2026/01/pre.png', 'pre-bytes'.length);
    writeAttachment(paths.attachmentsDir, '2026/01/pre.png', 'pre-bytes');
    preJournals = readJournals(paths.databaseFile);
    preFiles = listFiles(paths.attachmentsDir);

    const backup = await createBackup(handle.sqlite, paths);
    backupDir = backup.backupDir;
  });

  afterEach(() => {
    if (handle.sqlite.open) handle.sqlite.close();
    rmSync(rootDir, { recursive: true, force: true });
  });

  // 模拟「换库成功、附件未应用」的中断现场：正式库已换成包内新库、附件仍是旧目录、标记存在。
  // 返回包内新库的日记行，供断言「恢复前确实处于中断状态」。
  function simulateInterruptedImport(): JournalRow[] {
    const packageDb = join(rootDir, 'package.sqlite');
    const packageHandle = createDb(packageDb);
    runMigrations(packageHandle.db);
    insertJournal(packageHandle, '2026-02-02', '包内日记');
    packageHandle.sqlite.pragma('wal_checkpoint(TRUNCATE)');
    packageHandle.sqlite.close();

    // 还原要求没有打开的连接（Windows 上打开中的库文件无法被 rename 覆盖）
    handle.sqlite.close();
    replaceDatabaseFile(packageDb, paths);
    writeImportMarker(paths.importMarkerFile, { backupDir, startedAt: TIMESTAMP });
    return readJournals(paths.databaseFile);
  }

  it('restores the database and attachments from the marker backup and deletes the marker', () => {
    const interrupted = simulateInterruptedImport();
    expect(interrupted).not.toEqual(preJournals);
    expect(existsSync(paths.importMarkerFile)).toBe(true);

    const result = recoverIfNeeded(paths);

    expect(result.recovered).toBe(true);
    expect(result.backupDir).toBe(backupDir);
    expect(readJournals(paths.databaseFile)).toEqual(preJournals);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
    expect(existsSync(paths.importMarkerFile)).toBe(false);
    // 备份目录只读：恢复来源必须完整保留，便于人工核对
    expect(listFiles(join(backupDir, 'attachments'))).toEqual(preFiles);

    // 幂等：再次调用不再恢复，数据保持一致
    const again = recoverIfNeeded(paths);
    expect(again.recovered).toBe(false);
    expect(readJournals(paths.databaseFile)).toEqual(preJournals);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
  });

  it('does nothing when no marker exists and sweeps stale import artifacts', () => {
    // 模拟上次异常中断遗留的临时产物：解压目录与上传 zip
    mkdirSync(join(paths.importTmpDir, 'unzip-stale'), { recursive: true });
    writeFileSync(join(paths.importTmpDir, 'upload-stale.zip'), 'stale', 'utf8');

    const result = recoverIfNeeded(paths);

    expect(result.recovered).toBe(false);
    expect(readdirSync(paths.importTmpDir)).toEqual([]);
    expect(readJournals(paths.databaseFile)).toEqual(preJournals);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
  });

  it('throws without touching data when the marker points to a missing backup', () => {
    writeImportMarker(paths.importMarkerFile, {
      backupDir: join(paths.backupsDir, 'does-not-exist'),
      startedAt: TIMESTAMP,
    });

    expect(() => recoverIfNeeded(paths)).toThrow(StorageError);
    expect(readJournals(paths.databaseFile)).toEqual(preJournals);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
    // 标记保留，供下次启动重试
    expect(existsSync(paths.importMarkerFile)).toBe(true);
  });

  it('keeps the marker and the interrupted state when the backup is incomplete', () => {
    const interrupted = simulateInterruptedImport();
    // 备份本身损坏：恢复必须在触碰正式数据之前失败，绝不做半还原
    rmSync(join(backupDir, 'attachments', '2026/01/pre.png'), { force: true });

    expect(() => recoverIfNeeded(paths)).toThrow(/backup incomplete/);
    expect(existsSync(paths.importMarkerFile)).toBe(true);
    expect(readJournals(paths.databaseFile)).toEqual(interrupted);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
  });

  it('throws without touching data when the marker is corrupted', () => {
    writeFileSync(paths.importMarkerFile, 'this is not json', 'utf8');

    expect(() => recoverIfNeeded(paths)).toThrow(StorageError);
    expect(readJournals(paths.databaseFile)).toEqual(preJournals);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
  });

  it('rejects a marker whose backupDir escapes the backups directory', () => {
    writeImportMarker(paths.importMarkerFile, {
      backupDir: join(rootDir, 'elsewhere'),
      startedAt: TIMESTAMP,
    });

    expect(() => recoverIfNeeded(paths)).toThrow(/outside the backups directory/);
    expect(readJournals(paths.databaseFile)).toEqual(preJournals);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
    expect(existsSync(paths.importMarkerFile)).toBe(true);
  });
});