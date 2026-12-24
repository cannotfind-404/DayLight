// D1 备份 / 还原原语的集成测试：使用真实文件数据库 + 真实附件目录，
// 覆盖「备份包含 WAL 中的最新数据」「还原回到导入前状态」「还原幂等」
// 「备份不完整时失败且不留半成品」「备份损坏时不覆盖现有数据」。
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolvePaths, type DataPaths } from '../../app/paths.js';
import { createDb, type DbHandle } from '../database/client.js';
import { runMigrations } from '../database/migrate.js';
import { StorageError } from '../../shared/errors.js';
import { createBackup, restoreFromBackup } from './snapshot.js';

const ATTACHMENT_PATH = '2026/01/pic.png';
const ATTACHMENT_BYTES = 'hello-attachment';
const TIMESTAMP = '2026-01-01T00:00:00.000Z';

interface DbState {
  journals: { id: string; date: string; content: string }[];
  attachments: { id: string; filePath: string; fileSize: number }[];
}

// 读取数据库的业务状态（只读打开，不修改文件）
function readState(databaseFile: string): DbState {
  const db = new Database(databaseFile, { readonly: true, fileMustExist: true });
  try {
    const journals = db
      .prepare('SELECT id, date, content FROM journal ORDER BY date')
      .all() as DbState['journals'];
    const attachments = db
      .prepare(
        'SELECT id, file_path AS filePath, file_size AS fileSize FROM journal_attachment ORDER BY file_path',
      )
      .all() as DbState['attachments'];
    return { journals, attachments };
  } finally {
    db.close();
  }
}

// 列出目录下所有文件的相对路径（含子目录），用于比对附件目录内容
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

// 是否残留还原用的暂存 / 过渡目录（attachments.restore-* / attachments.previous-*）
function hasRestoreScratchDirs(dataDir: string): boolean {
  return readdirSync(dataDir).some(
    (entry) => entry.startsWith('attachments.restore-') || entry.startsWith('attachments.previous-'),
  );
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

function insertAttachment(handle: DbHandle, journalId: string, fileSize: number): string {
  const id = randomUUID();
  handle.sqlite
    .prepare(
      `INSERT INTO journal_attachment (id, journal_id, file_path, mime_type, file_size, created_at)
       VALUES (?, ?, ?, 'image/png', ?, ?)`,
    )
    .run(id, journalId, ATTACHMENT_PATH, fileSize, TIMESTAMP);
  return id;
}

// 造初始数据：两篇日记，其中一篇带一个真实附件文件
function seed(handle: DbHandle, paths: DataPaths): void {
  insertJournal(handle, '2026-01-01', 'first');
  const second = insertJournal(handle, '2026-01-02', 'second');
  insertAttachment(handle, second, ATTACHMENT_BYTES.length);
  mkdirSync(join(paths.attachmentsDir, '2026', '01'), { recursive: true });
  writeFileSync(join(paths.attachmentsDir, ATTACHMENT_PATH), ATTACHMENT_BYTES);
}

describe('backup / restore primitives', () => {
  let rootDir: string;
  let paths: DataPaths;
  let handle: DbHandle;

  beforeEach(() => {
    rootDir = join(tmpdir(), `daylight-backup-test-${randomUUID()}`);
    paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
    handle = createDb(paths.databaseFile);
    runMigrations(handle.db);
    seed(handle, paths);
  });

  afterEach(() => {
    if (handle.sqlite.open) handle.sqlite.close();
    rmSync(rootDir, { recursive: true, force: true });
  });

  it('backs up a consistent snapshot including WAL data, then restores the pre-import state', async () => {
    const backup = await createBackup(handle.sqlite, paths);

    // 备份目录只有一个最终产物，暂存目录已被 rename 清理
    const backupEntries = readdirSync(paths.backupsDir);
    expect(backupEntries).toHaveLength(1);
    expect(backupEntries[0]).not.toContain('.staging');

    // 备份目录内只有快照库与附件，校验过程不会留下 -wal / -shm 等附属文件
    // （必须在打开备份库之前检查：读写打开 WAL 库会重新生成 -wal / -shm）
    expect(readdirSync(backup.backupDir).sort()).toEqual(['attachments', 'database.sqlite']);

    // 备份库包含 WAL 中尚未 checkpoint 的最新数据
    const backupState = readState(backup.databaseFile);
    expect(backupState.journals).toHaveLength(2);
    expect(backupState.attachments).toHaveLength(1);
    expect(listFiles(backup.attachmentsDir)).toEqual([ATTACHMENT_PATH]);

    // 备份之后继续改动：新增日记、改写正文、删掉附件文件、混入孤儿文件，
    // 并伪造一个残留的回滚日志，验证还原会一并清除
    insertJournal(handle, '2026-01-03', 'after-backup');
    handle.sqlite
      .prepare('UPDATE journal SET content = ? WHERE date = ?')
      .run('mutated', '2026-01-01');
    rmSync(join(paths.attachmentsDir, ATTACHMENT_PATH), { force: true });
    writeFileSync(join(paths.attachmentsDir, 'orphan.txt'), 'orphan');
    writeFileSync(`${paths.databaseFile}-journal`, 'stale-rollback-journal');

    // 还原必须在连接关闭后执行
    handle.sqlite.close();
    restoreFromBackup(paths, backup.backupDir);

    // 还原后不应残留旧库的 WAL / SHM / 回滚日志（必须在重新打开数据库之前检查，
    // 因为 WAL 模式的库一旦被打开就会重新生成 WAL / SHM 文件）
    expect(existsSync(`${paths.databaseFile}-wal`)).toBe(false);
    expect(existsSync(`${paths.databaseFile}-shm`)).toBe(false);
    expect(existsSync(`${paths.databaseFile}-journal`)).toBe(false);

    // 还原过程不留下任何暂存 / 过渡目录
    expect(hasRestoreScratchDirs(paths.dataDir)).toBe(false);

    expect(readState(paths.databaseFile)).toEqual(backupState);
    expect(listFiles(paths.attachmentsDir)).toEqual([ATTACHMENT_PATH]);
    expect(readFileSync(join(paths.attachmentsDir, ATTACHMENT_PATH), 'utf8')).toBe(
      ATTACHMENT_BYTES,
    );
  });

  it('is idempotent: restoring twice yields the same state and never mutates the backup', async () => {
    const backup = await createBackup(handle.sqlite, paths);
    insertJournal(handle, '2026-01-04', 'after-backup');
    handle.sqlite.close();

    restoreFromBackup(paths, backup.backupDir);
    const firstState = readState(paths.databaseFile);
    const firstFiles = listFiles(paths.attachmentsDir);

    restoreFromBackup(paths, backup.backupDir);
    expect(readState(paths.databaseFile)).toEqual(firstState);
    expect(listFiles(paths.attachmentsDir)).toEqual(firstFiles);

    // 备份目录只读：两次还原后内容保持不变
    expect(readState(backup.databaseFile)).toEqual(firstState);
    expect(readFileSync(join(backup.attachmentsDir, ATTACHMENT_PATH), 'utf8')).toBe(
      ATTACHMENT_BYTES,
    );
  });

  it('fails when a referenced attachment file is missing and leaves no half-made backup', async () => {
    rmSync(join(paths.attachmentsDir, ATTACHMENT_PATH), { force: true });

    await expect(createBackup(handle.sqlite, paths)).rejects.toBeInstanceOf(StorageError);
    await expect(createBackup(handle.sqlite, paths)).rejects.toThrow(/backup incomplete/);

    // 失败后 backups/ 下不留下任何暂存目录或半成品
    expect(readdirSync(paths.backupsDir)).toEqual([]);
  });

  it('refuses to restore a corrupt backup and keeps current data intact', async () => {
    const backup = await createBackup(handle.sqlite, paths);
    insertJournal(handle, '2026-01-05', 'kept-after-failed-restore');
    const currentState = readState(paths.databaseFile);

    writeFileSync(backup.databaseFile, 'not a sqlite database');

    expect(() => restoreFromBackup(paths, backup.backupDir)).toThrow(StorageError);
    expect(readState(paths.databaseFile)).toEqual(currentState);
    expect(listFiles(paths.attachmentsDir)).toEqual([ATTACHMENT_PATH]);
  });

  it('rejects a backup directory that does not exist', () => {
    expect(() => restoreFromBackup(paths, join(paths.backupsDir, 'missing'))).toThrow(
      /backup is missing or incomplete/,
    );
  });

  it('never reports success when the backup is missing a referenced attachment', async () => {
    const backup = await createBackup(handle.sqlite, paths);
    handle.sqlite.close();

    // 备份被外部破坏（附件文件丢失），此时还原不能「看起来成功」
    rmSync(join(backup.attachmentsDir, ATTACHMENT_PATH), { force: true });

    expect(() => restoreFromBackup(paths, backup.backupDir)).toThrow(/backup incomplete/);

    // 备份目录仍然保留，未被还原流程删除或改写；正式数据也完全没被动过
    expect(existsSync(backup.databaseFile)).toBe(true);
    expect(existsSync(backup.attachmentsDir)).toBe(true);
    expect(listFiles(paths.attachmentsDir)).toEqual([ATTACHMENT_PATH]);
    expect(hasRestoreScratchDirs(paths.dataDir)).toBe(false);
  });

  it('recovers a mangled attachments directory on a repeated restore', async () => {
    const backup = await createBackup(handle.sqlite, paths);
    handle.sqlite.close();

    // 模拟「还原过程中断后附件目录处于残缺状态」：官方附件目录被破坏
    rmSync(paths.attachmentsDir, { recursive: true, force: true });
    mkdirSync(paths.attachmentsDir, { recursive: true });
    writeFileSync(join(paths.attachmentsDir, 'junk.txt'), 'junk');

    // 备份只读且完整，重复还原应恢复到完整状态
    restoreFromBackup(paths, backup.backupDir);
    expect(listFiles(paths.attachmentsDir)).toEqual([ATTACHMENT_PATH]);
    expect(readFileSync(join(paths.attachmentsDir, ATTACHMENT_PATH), 'utf8')).toBe(
      ATTACHMENT_BYTES,
    );

    restoreFromBackup(paths, backup.backupDir);
    expect(listFiles(paths.attachmentsDir)).toEqual([ATTACHMENT_PATH]);
  });

  it('never overwrites existing backups when the timestamp repeats', async () => {
    const now = new Date(2026, 0, 1, 10, 0, 0);
    const first = await createBackup(handle.sqlite, paths, { now });
    const second = await createBackup(handle.sqlite, paths, { now });

    expect(first.backupDir).not.toBe(second.backupDir);
    expect(existsSync(first.databaseFile)).toBe(true);
    expect(existsSync(second.databaseFile)).toBe(true);
  });
});