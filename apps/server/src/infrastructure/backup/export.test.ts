// D2 导出的集成测试：使用真实文件数据库 + 真实附件目录 + 真实 zip，
// 覆盖验收标准 E01–E08：空库导出、全量日记、单个 / 多个附件、回收站日记、
// 特殊字符、附件缺失时明确失败且不留残留、重复导出结果一致。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import { open, type Entry, type ZipFile as ReadZipFile } from 'yauzl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolvePaths, type DataPaths } from '../../app/paths.js';
import { createDb, type DbHandle } from '../database/client.js';
import { runMigrations } from '../database/migrate.js';
import { StorageError } from '../../shared/errors.js';
import { createExportZip, DATABASE_ENTRY, MANIFEST_ENTRY, ATTACHMENTS_ENTRY } from './export.js';
import { EXPORT_FORMAT_VERSION, ExportManifestSchema } from './manifest.js';

const APP_VERSION = '0.1.0';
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

// 解压整个 zip 到内存：条目名 → 内容（目录条目内容为空 buffer）
function readZip(zipFile: string): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    open(zipFile, { lazyEntries: true }, (openErr, zip) => {
      if (openErr || !zip) {
        reject(openErr ?? new Error('failed to open zip'));
        return;
      }
      const zipfile: ReadZipFile = zip;
      const entries = new Map<string, Buffer>();
      zipfile.on('entry', (entry: Entry) => {
        if (entry.fileName.endsWith('/')) {
          entries.set(entry.fileName, Buffer.alloc(0));
          zipfile.readEntry();
          return;
        }
        zipfile.openReadStream(entry, (streamErr, stream) => {
          if (streamErr || !stream) {
            reject(streamErr ?? new Error('failed to read zip entry'));
            return;
          }
          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('end', () => {
            entries.set(entry.fileName, Buffer.concat(chunks));
            zipfile.readEntry();
          });
          stream.on('error', reject);
        });
      });
      zipfile.on('end', () => resolve(entries));
      zipfile.on('error', reject);
      zipfile.readEntry();
    });
  });
}

// 把 zip 内的快照库落盘后读取业务状态（导出包里的数据库即导入侧要用的数据库）
function readExportState(entries: Map<string, Buffer>): DbState {
  const databaseBytes = entries.get(DATABASE_ENTRY);
  if (!databaseBytes) throw new Error('exported zip has no database.sqlite');
  const tempFile = join(tmpdir(), `daylight-export-read-${randomUUID()}`, 'database.sqlite');
  mkdirSync(join(tempFile, '..'), { recursive: true });
  writeFileSync(tempFile, databaseBytes);
  try {
    return readState(tempFile);
  } finally {
    rmSync(join(tempFile, '..'), { recursive: true, force: true });
  }
}

function insertJournal(handle: DbHandle, date: string, content: string, deletedAt: string | null = null): string {
  const id = randomUUID();
  handle.sqlite
    .prepare(
      'INSERT INTO journal (id, date, content, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(id, date, content, TIMESTAMP, TIMESTAMP, deletedAt);
  return id;
}

function insertAttachment(handle: DbHandle, journalId: string, filePath: string, bytes: string): string {
  const id = randomUUID();
  handle.sqlite
    .prepare(
      `INSERT INTO journal_attachment (id, journal_id, file_path, mime_type, file_size, created_at)
       VALUES (?, ?, ?, 'image/png', ?, ?)`,
    )
    .run(id, journalId, filePath, bytes.length, TIMESTAMP);
  return id;
}

// 写一个真实附件文件（目录按 filePath 的层级创建）
function writeAttachment(paths: DataPaths, filePath: string, bytes: string): void {
  mkdirSync(join(paths.attachmentsDir, filePath, '..'), { recursive: true });
  writeFileSync(join(paths.attachmentsDir, filePath), bytes);
}

// 是否残留导出用的暂存目录 / 未完成 zip
function hasExportScratchArtifacts(exportsDir: string): boolean {
  if (!existsSync(exportsDir)) return false;
  return readdirSync(exportsDir).some(
    (entry) => entry.startsWith('.staging-') || entry.startsWith('.tmp-'),
  );
}

describe('export data package', () => {
  let rootDir: string;
  let paths: DataPaths;
  let handle: DbHandle;

  beforeEach(() => {
    rootDir = join(tmpdir(), `daylight-export-test-${randomUUID()}`);
    paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
    handle = createDb(paths.databaseFile);
    runMigrations(handle.db);
  });

  afterEach(() => {
    if (handle.sqlite.open) handle.sqlite.close();
    rmSync(rootDir, { recursive: true, force: true });
  });

  it('E01 exports an empty database with manifest and empty attachments directory', async () => {
    const result = await createExportZip(handle.sqlite, paths, {
      appVersion: APP_VERSION,
      now: new Date('2026-01-01T10:20:30.000Z'),
    });

    expect(result.attachmentCount).toBe(0);
    // 下载文件名使用本地时间戳（与备份目录命名一致），只校验格式不锁定时区
    expect(result.fileName).toMatch(/^daylight-export-\d{8}-\d{6}\.zip$/);
    expect(result.zipFile.endsWith(result.fileName)).toBe(true);
    expect(existsSync(result.zipFile)).toBe(true);

    const entries = await readZip(result.zipFile);
    expect([...entries.keys()].sort()).toEqual([`${ATTACHMENTS_ENTRY}/`, DATABASE_ENTRY, MANIFEST_ENTRY]);

    // manifest 是格式契约：formatVersion 独立于数据库 migration 版本
    const manifest = ExportManifestSchema.parse(
      JSON.parse(entries.get(MANIFEST_ENTRY)!.toString('utf8')),
    );
    expect(manifest.formatVersion).toBe(EXPORT_FORMAT_VERSION);
    expect(manifest.appVersion).toBe(APP_VERSION);
    expect(manifest.exportedAt).toBe('2026-01-01T10:20:30.000Z');

    // 空库导出的数据库同样可读，且确实没有任何业务数据
    expect(readExportState(entries)).toEqual({ journals: [], attachments: [] });

    // 导出结束不残留暂存目录 / 未完成 zip
    expect(hasExportScratchArtifacts(paths.exportsDir)).toBe(false);
  });

  it('E02 exports all journals as a consistent snapshot readable from the package', async () => {
    insertJournal(handle, '2026-01-01', '一月的内容');
    insertJournal(handle, '2026-02-14', '二月的内容');
    insertJournal(handle, '2025-12-31', '上一年的内容');
    const sourceState = readState(paths.databaseFile);

    const result = await createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION });
    const entries = await readZip(result.zipFile);

    expect(readExportState(entries)).toEqual(sourceState);
    expect(result.attachmentCount).toBe(0);
    expect(hasExportScratchArtifacts(paths.exportsDir)).toBe(false);

    // 导出是只读操作：源库业务数据未变化
    expect(readState(paths.databaseFile)).toEqual(sourceState);
  });

  it('E03 exports a single attachment with unchanged path and exact bytes', async () => {
    const journalId = insertJournal(handle, '2026-01-01', '带一张图');
    const filePath = '2026/01/pic.png';
    const bytes = 'hello-attachment';
    insertAttachment(handle, journalId, filePath, bytes);
    writeAttachment(paths, filePath, bytes);

    const result = await createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION });
    const entries = await readZip(result.zipFile);

    expect(result.attachmentCount).toBe(1);
    expect(entries.get(`${ATTACHMENTS_ENTRY}/${filePath}`)?.toString('utf8')).toBe(bytes);

    // 包内数据库记录的附件相对路径必须与包内文件一致，否则导入后无法还原
    const exported = readExportState(entries);
    expect(exported.attachments.map((item) => item.filePath)).toEqual([filePath]);
    expect([...entries.keys()].sort()).toEqual(
      [DATABASE_ENTRY, MANIFEST_ENTRY, `${ATTACHMENTS_ENTRY}/${filePath}`].sort(),
    );
  });

  it('E04 exports every referenced attachment and never includes orphan files', async () => {
    const first = insertJournal(handle, '2026-01-01', '第一篇');
    const second = insertJournal(handle, '2026-03-05', '第二篇');
    const files: [string, string][] = [
      ['2026/01/a.png', 'aaa'],
      ['2026/03/b.png', 'bbbb'],
      ['2025/11/c.png', 'ccccc'],
    ];
    for (const [filePath, bytes] of files) {
      const journalId = filePath.startsWith('2026/03') ? second : first;
      insertAttachment(handle, journalId, filePath, bytes);
      writeAttachment(paths, filePath, bytes);
    }
    // 附件目录里的孤儿文件不属于任何日记，导出包不应包含它
    writeAttachment(paths, 'orphan.png', 'orphan-bytes');

    const result = await createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION });
    const entries = await readZip(result.zipFile);

    expect(result.attachmentCount).toBe(3);
    const attachmentEntries = [...entries.keys()]
      .filter((name) => name.startsWith(`${ATTACHMENTS_ENTRY}/`))
      .sort();
    expect(attachmentEntries).toEqual(files.map(([filePath]) => `${ATTACHMENTS_ENTRY}/${filePath}`).sort());
    for (const [filePath, bytes] of files) {
      expect(entries.get(`${ATTACHMENTS_ENTRY}/${filePath}`)?.toString('utf8')).toBe(bytes);
    }
  });

  it('E05 exports recycled journals together with their attachments', async () => {
    const active = insertJournal(handle, '2026-01-01', '未删除');
    const recycled = insertJournal(handle, '2026-01-02', '已删除', TIMESTAMP);
    insertAttachment(handle, active, '2026/01/active.png', 'active');
    insertAttachment(handle, recycled, '2026/01/recycled.png', 'recycled');
    writeAttachment(paths, '2026/01/active.png', 'active');
    writeAttachment(paths, '2026/01/recycled.png', 'recycled');
    const sourceState = readState(paths.databaseFile);

    const result = await createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION });
    const entries = await readZip(result.zipFile);

    // 导出是全量数据包：回收站日记与其附件一并导出，导入后仍可继续恢复
    expect(readExportState(entries)).toEqual(sourceState);
    expect(result.attachmentCount).toBe(2);
    expect(entries.get(`${ATTACHMENTS_ENTRY}/2026/01/recycled.png`)?.toString('utf8')).toBe('recycled');
  });

  it('E06 preserves special characters in content and attachment file names', async () => {
    const content = '多行内容\n第二行\t"引号" \'单引号\' 中文 😀 </tag>';
    const journalId = insertJournal(handle, '2026-01-01', content);
    const filePath = '2026/02/照片 一.png';
    const bytes = 'binary-like-content-\u0000-中文';
    insertAttachment(handle, journalId, filePath, bytes);
    writeAttachment(paths, filePath, bytes);

    const result = await createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION });
    const entries = await readZip(result.zipFile);

    expect(entries.get(`${ATTACHMENTS_ENTRY}/${filePath}`)?.toString('utf8')).toBe(bytes);
    expect(readExportState(entries).journals[0].content).toBe(content);
  });

  it('E07 fails clearly when an attachment is missing, leaving no partial package and no source change', async () => {
    const journalId = insertJournal(handle, '2026-01-01', '缺附件');
    insertAttachment(handle, journalId, '2026/01/missing.png', 'should-exist');
    const sourceState = readState(paths.databaseFile);
    const sourceFiles = listFiles(paths.attachmentsDir);

    // 附件物理文件缺失：导出必须失败，而不是产出「看起来完整」的残缺包
    await expect(createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION })).rejects.toThrow(
      StorageError,
    );
    await expect(createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION })).rejects.toThrow(
      /export incomplete/,
    );

    // 失败不留下 zip 或暂存产物，源数据保持不变
    expect(existsSync(paths.exportsDir) ? readdirSync(paths.exportsDir) : []).toEqual([]);
    expect(hasExportScratchArtifacts(paths.exportsDir)).toBe(false);
    expect(readState(paths.databaseFile)).toEqual(sourceState);
    expect(listFiles(paths.attachmentsDir)).toEqual(sourceFiles);
  });

  it('E08 repeated exports produce identical packages without touching source data', async () => {
    const journalId = insertJournal(handle, '2026-01-01', '重复导出');
    const filePath = '2026/01/pic.png';
    insertAttachment(handle, journalId, filePath, 'bytes');
    writeAttachment(paths, filePath, 'bytes');
    const sourceState = readState(paths.databaseFile);

    const now = new Date('2026-05-06T07:08:09.000Z');
    const first = await createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION, now });
    const second = await createExportZip(handle.sqlite, paths, { appVersion: APP_VERSION, now });

    // 同一秒内的第二次导出不会覆盖前一个包：文件名相同，但落盘路径不同
    expect(first.fileName).toMatch(/^daylight-export-\d{8}-\d{6}\.zip$/);
    expect(second.fileName).toBe(first.fileName);
    expect(second.zipFile).not.toBe(first.zipFile);
    expect(existsSync(first.zipFile)).toBe(true);

    const firstEntries = await readZip(first.zipFile);
    const secondEntries = await readZip(second.zipFile);

    // 两次导出的数据内容完全一致（时间戳之外的逻辑数据没有差异）
    expect(readExportState(secondEntries)).toEqual(readExportState(firstEntries));
    expect([...secondEntries.keys()].sort()).toEqual([...firstEntries.keys()].sort());
    for (const [name, bytes] of firstEntries) {
      if (name === MANIFEST_ENTRY || name === DATABASE_ENTRY) continue;
      expect(secondEntries.get(name)?.equals(bytes)).toBe(true);
    }
    expect(secondEntries.get(MANIFEST_ENTRY)!.toString('utf8')).toBe(
      firstEntries.get(MANIFEST_ENTRY)!.toString('utf8'),
    );

    // 源数据：数据库业务状态与附件文件都没有变化，也没有新增文件
    expect(readState(paths.databaseFile)).toEqual(sourceState);
    expect(listFiles(paths.attachmentsDir)).toEqual([filePath]);
    expect(readFileSync(join(paths.attachmentsDir, filePath), 'utf8')).toBe('bytes');
  });
});