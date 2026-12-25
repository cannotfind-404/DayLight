// D3-2 导入功能的集成测试：真实文件数据库 + 真实附件目录 + 真实 zip。
// 覆盖范围：
// - 主流程：备份 → 写标记 → 换库 → 重装配 → 应用附件 → 清孤儿 → 删标记（唯一提交点）
// - 附件复用规则（filePath + fileSize 一致才跳过复制）
// - 数据包校验：结构、manifest、附件齐备、重复 id / 重复 filePath、filePath 安全
// - 解压防护：条目路径（Zip Slip）与单条目 / 累计大小限制
// - 失败语义：校验失败不动数据、备份失败释放门禁、换库后失败回滚到导入前状态
// - 请求门禁：导入期间阻断业务请求、等待在途请求排空、并发导入互斥
import Database from 'better-sqlite3';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { ZipFile } from 'yazl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolvePaths, type DataPaths } from '../../app/paths.js';
import { RequestGate } from '../../app/request-gate.js';
import { createDb, type DbHandle } from '../../infrastructure/database/client.js';
import { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { runMigrations } from '../../infrastructure/database/migrate.js';
import { readImportMarker } from '../../infrastructure/backup/import-marker.js';
import { recoverIfNeeded } from '../../infrastructure/backup/recover.js';
import { ATTACHMENTS_ENTRY, DATABASE_ENTRY, MANIFEST_ENTRY } from '../../infrastructure/backup/export.js';
import { ValidationError } from '../../shared/errors.js';
import { ImportService, SimulatedCrash } from './import.service.js';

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

function insertJournal(handle: DbHandle, date: string, content: string): string {
  const id = randomUUID();
  handle.sqlite
    .prepare(
      'INSERT INTO journal (id, date, content, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)',
    )
    .run(id, date, content, TIMESTAMP, TIMESTAMP);
  return id;
}

function insertAttachment(
  handle: DbHandle,
  journalId: string,
  filePath: string,
  fileSize: number,
  id: string = randomUUID(),
): string {
  handle.sqlite
    .prepare(
      `INSERT INTO journal_attachment (id, journal_id, file_path, mime_type, file_size, created_at)
       VALUES (?, ?, ?, 'image/png', ?, ?)`,
    )
    .run(id, journalId, filePath, fileSize, TIMESTAMP);
  return id;
}

function writeAttachment(paths: DataPaths, filePath: string, bytes: string): void {
  mkdirSync(dirname(join(paths.attachmentsDir, filePath)), { recursive: true });
  writeFileSync(join(paths.attachmentsDir, filePath), bytes);
}

function validManifest(): string {
  return JSON.stringify({
    formatVersion: 1,
    appVersion: '0.1.0',
    exportedAt: TIMESTAMP,
  });
}

// 用真实迁移建一个「包内数据库」：导出包里的 database.sqlite 就是这种形态
// WAL 必须在关闭连接前 checkpoint 回主库，否则 zip 里只有主库文件会缺数据
function createPackageDatabase(
  dir: string,
  spec: {
    journals: { date: string; content: string }[];
    attachments?: { journalIndex: number; filePath: string; bytes: string; id?: string }[];
  },
): { databaseFile: string; attachments: { filePath: string; bytes: string }[] } {
  mkdirSync(dir, { recursive: true });
  const databaseFile = join(dir, 'database.sqlite');
  const handle = createDb(databaseFile);
  try {
    runMigrations(handle.db);
    const journalIds = spec.journals.map((journal) => insertJournal(handle, journal.date, journal.content));
    for (const attachment of spec.attachments ?? []) {
      const journalId = journalIds[attachment.journalIndex];
      if (!journalId) throw new Error('package spec references a missing journal');
      insertAttachment(handle, journalId, attachment.filePath, attachment.bytes.length, attachment.id);
    }
    handle.sqlite.pragma('wal_checkpoint(TRUNCATE)');
  } finally {
    handle.sqlite.close();
  }
  return {
    databaseFile,
    attachments: (spec.attachments ?? []).map(({ filePath, bytes }) => ({ filePath, bytes })),
  };
}

// 手工建库：用于构造「真实迁移无法产生」的非法数据包（重复 id、缺表导致迁移失败）
// 需要写入含 NUL / 空串等特殊字符的数据时用 rows 走参数绑定，避免手写 SQL 被转义问题干扰
function createRawDatabase(
  dir: string,
  statements: string[],
  rows: { sql: string; values: unknown[] }[] = [],
): string {
  mkdirSync(dir, { recursive: true });
  const databaseFile = join(dir, 'database.sqlite');
  const db = new Database(databaseFile);
  try {
    for (const statement of statements) db.exec(statement);
    for (const row of rows) db.prepare(row.sql).run(...(row.values as never[]));
  } finally {
    db.close();
  }
  return databaseFile;
}

interface PackageSpec {
  // null 表示故意不写入 manifest 条目
  manifest?: string | null;
  databaseFile?: string;
  databaseBytes?: Buffer;
  attachments?: { filePath: string; bytes: string }[];
}

async function buildPackage(zipPath: string, spec: PackageSpec): Promise<string> {
  mkdirSync(dirname(zipPath), { recursive: true });
  const zip = new ZipFile();
  if (spec.manifest !== null) {
    zip.addBuffer(Buffer.from(spec.manifest ?? validManifest(), 'utf8'), MANIFEST_ENTRY);
  }
  if (spec.databaseFile) {
    zip.addFile(spec.databaseFile, DATABASE_ENTRY);
  } else if (spec.databaseBytes) {
    zip.addBuffer(spec.databaseBytes, DATABASE_ENTRY);
  }

  const attachments = spec.attachments ?? [];
  if (attachments.length === 0) {
    // 与真实导出包一致：空附件也保留 attachments/ 目录条目
    zip.addEmptyDirectory(ATTACHMENTS_ENTRY);
  } else {
    for (const attachment of attachments) {
      zip.addBuffer(
        Buffer.from(attachment.bytes, 'utf8'),
        `${ATTACHMENTS_ENTRY}/${attachment.filePath}`,
      );
    }
  }

  zip.end();
  await pipeline(zip.outputStream, createWriteStream(zipPath));
  return zipPath;
}

// yazl 自身会拒绝非法条目名，因此先写一个等长的合法占位名，再把名字的原始字节改写成恶意值：
// 条目名在「本地文件头」与「中央目录」各出现一次，必须恰好命中 2 处才说明改写有效
function patchEntryName(zipPath: string, placeholder: string, malicious: string): void {
  const from = Buffer.from(placeholder, 'utf8');
  const to = Buffer.from(malicious, 'utf8');
  if (from.length !== to.length) throw new Error('placeholder and malicious name must have equal byte length');

  const raw = readFileSync(zipPath);
  let index = 0;
  let count = 0;
  while ((index = raw.indexOf(from, index)) !== -1) {
    to.copy(raw, index);
    index += to.length;
    count += 1;
  }
  if (count !== 2) throw new Error(`expected 2 entry name occurrences, found ${count}`);
  writeFileSync(zipPath, raw);
}

// 单条目 zip：只用于验证解压阶段的路径与大小防护（此时包结构本身不参与断言）
async function buildSingleEntryZip(zipPath: string, name: string, bytes: string): Promise<string> {
  mkdirSync(dirname(zipPath), { recursive: true });
  const zip = new ZipFile();
  zip.addBuffer(Buffer.from(bytes, 'utf8'), name);
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(zipPath));
  return zipPath;
}

async function captureImportError(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (err) {
    return err as Error;
  }
  throw new Error('expected the import to fail, but it resolved');
}

async function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('condition was not met before timeout');
}

describe('import data package', () => {
  let rootDir: string;
  let paths: DataPaths;
  let handle: DbHandle;
  let provider: DatabaseProvider;
  let gate: RequestGate;
  let service: ImportService;
  let preState: DbState;
  let preFiles: string[];

  beforeEach(() => {
    rootDir = join(tmpdir(), `daylight-import-test-${randomUUID()}`);
    paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
    handle = createDb(paths.databaseFile);
    runMigrations(handle.db);

    // 导入前的正式数据：一条日记 + 一个被引用的附件 + 一个孤儿附件
    const journalId = insertJournal(handle, '2026-01-01', '导入前的日记');
    insertAttachment(handle, journalId, '2026/01/old.png', 'old-bytes'.length);
    writeAttachment(paths, '2026/01/old.png', 'old-bytes');
    writeAttachment(paths, 'orphan.png', 'orphan-bytes');
    preState = readState(paths.databaseFile);
    preFiles = listFiles(paths.attachmentsDir);

    provider = new DatabaseProvider(handle);
    gate = new RequestGate();
    service = new ImportService(provider, paths);
  });

  afterEach(() => {
    if (provider.sqlite.open) provider.sqlite.close();
    rmSync(rootDir, { recursive: true, force: true });
  });

  // 校验失败时的统一断言：数据、附件、标记、门禁、临时目录、备份目录全部保持原样
  function expectUntouched(): void {
    expect(readState(paths.databaseFile)).toEqual(preState);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
    expect(existsSync(paths.importMarkerFile)).toBe(false);
    expect(gate.current).toBe('idle');
    expect(readdirSync(paths.importTmpDir)).toEqual([]);
    expect(readdirSync(paths.backupsDir)).toEqual([]);
  }

  // 回滚后的断言：数据回到导入前状态，但备份目录保留（回滚来源，只读不清理）
  function expectRestored(): void {
    expect(readState(paths.databaseFile)).toEqual(preState);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
    expect(existsSync(paths.importMarkerFile)).toBe(false);
    expect(gate.current).toBe('idle');
    expect(readdirSync(paths.importTmpDir)).toEqual([]);
  }

  it('I01 replaces the database, applies attachments, cleans orphans and commits by deleting the marker', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-a'), {
      journals: [{ date: '2026-02-02', content: '导入后的日记' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/new.png', bytes: 'new-bytes-1' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-a.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    const result = await service.import(zipFile, gate);

    expect(result.attachmentCount).toBe(1);
    expect(existsSync(result.backupDir)).toBe(true);

    // 换库生效：provider 已指向新连接，Repository/Service 通过 getter 自动读到包内数据
    expect(provider.sqlite.prepare('SELECT date, content FROM journal').all()).toEqual([
      { date: '2026-02-02', content: '导入后的日记' },
    ]);
    expect(readState(paths.databaseFile)).toEqual(readState(source.databaseFile));

    // 附件：包内附件按原相对路径落盘，字节完全一致
    expect(listFiles(paths.attachmentsDir)).toEqual(['2026/02/new.png']);
    expect(readFileSync(join(paths.attachmentsDir, '2026/02/new.png'), 'utf8')).toBe('new-bytes-1');

    // 唯一提交点：标记已删除；临时解压目录已清理；门禁回到 idle
    expect(readImportMarker(paths.importMarkerFile)).toBeNull();
    expect(readdirSync(paths.importTmpDir)).toEqual([]);
    expect(gate.current).toBe('idle');

    // 自动备份 == 导入前状态（数据库与附件目录都是完整的旧状态，含孤儿文件）
    expect(readState(join(result.backupDir, 'database.sqlite'))).toEqual(preState);
    expect(listFiles(join(result.backupDir, 'attachments'))).toEqual(preFiles);
  });

  it('R06 reuses an existing attachment when filePath and fileSize both match', async () => {
    const targetFile = join(paths.attachmentsDir, '2026/01/keep.png');
    writeAttachment(paths, '2026/01/keep.png', 'BBBBBBBB');
    insertAttachment(handle, preState.journals[0].id, '2026/01/keep.png', 'BBBBBBBB'.length);
    const beforeMtime = statSync(targetFile).mtimeMs;

    // 包内同名附件大小相同但内容不同：按复用规则必须跳过复制，目标内容保持原样
    const source = createPackageDatabase(join(rootDir, 'package-reuse'), {
      journals: [{ date: '2026-01-01', content: '导入前的日记' }],
      attachments: [{ journalIndex: 0, filePath: '2026/01/keep.png', bytes: 'AAAAAAAA' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-reuse.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    await service.import(zipFile, gate);

    expect(readFileSync(targetFile, 'utf8')).toBe('BBBBBBBB');
    expect(statSync(targetFile).mtimeMs).toBe(beforeMtime);
    // 旧库引用但新库不再引用的附件属于孤儿，仍应被清理
    expect(listFiles(paths.attachmentsDir)).toEqual(['2026/01/keep.png']);
  });

  it('R08 overwrites an existing attachment when fileSize differs from the package record', async () => {
    writeAttachment(paths, '2026/01/keep.png', 'BBBBB');
    insertAttachment(handle, preState.journals[0].id, '2026/01/keep.png', 'BBBBB'.length);

    const source = createPackageDatabase(join(rootDir, 'package-oversize'), {
      journals: [{ date: '2026-01-01', content: '导入前的日记' }],
      attachments: [{ journalIndex: 0, filePath: '2026/01/keep.png', bytes: 'AAAAAAAA' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-oversize.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    await service.import(zipFile, gate);

    // 大小不一致说明不是同一个物理文件：必须用包内内容覆盖
    expect(readFileSync(join(paths.attachmentsDir, '2026/01/keep.png'), 'utf8')).toBe('AAAAAAAA');
  });

  it('S03 rejects a package without manifest', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-no-manifest'), {
      journals: [{ date: '2026-02-02', content: '无 manifest' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-no-manifest.zip'), {
      manifest: null,
      databaseFile: source.databaseFile,
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/missing manifest/);
    expectUntouched();
  });

  it('S02 rejects a manifest that is not valid JSON', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-bad-json'), {
      journals: [{ date: '2026-02-02', content: '坏 manifest' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-bad-json.zip'), {
      manifest: '{"formatVersion":1,',
      databaseFile: source.databaseFile,
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/manifest is not valid JSON/);
    expectUntouched();
  });

  it('S03b rejects an incompatible or incomplete manifest', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-bad-format'), {
      journals: [{ date: '2026-02-02', content: '格式不兼容' }],
    });

    // 格式版本必须是数字 1：数字 2 与字符串 "1" 都不接受（格式契约与数据库迁移版本无关）
    for (const manifest of [
      JSON.stringify({ formatVersion: 2, appVersion: '0.1.0', exportedAt: TIMESTAMP }),
      JSON.stringify({ formatVersion: '1', appVersion: '0.1.0', exportedAt: TIMESTAMP }),
      JSON.stringify({ formatVersion: 1, exportedAt: TIMESTAMP }),
    ]) {
      const zipFile = await buildPackage(join(rootDir, `package-format-${randomUUID()}.zip`), {
        manifest,
        databaseFile: source.databaseFile,
      });

      const error = await captureImportError(service.import(zipFile, gate));
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.message).toMatch(/manifest does not match the expected format/);
    }

    expectUntouched();
  });

  it('S04 rejects a package without database.sqlite', async () => {
    const zipFile = await buildPackage(join(rootDir, 'package-no-database.zip'), {});

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/missing database\.sqlite/);
    expectUntouched();
  });

  it('S05 rejects a database file that is not a readable sqlite database', async () => {
    const zipFile = await buildPackage(join(rootDir, 'package-corrupt-db.zip'), {
      databaseBytes: Buffer.from('this is definitely not a sqlite database', 'utf8'),
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/failed to (open|inspect) database file/);
    expectUntouched();
  });

  it('S06 rejects a package whose database references a missing attachment file', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-missing-file'), {
      journals: [{ date: '2026-02-02', content: '附件缺失' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/lost.png', bytes: 'lost-bytes' }],
    });
    // 故意不把附件放进 zip：数据库有记录但包里没有对应文件
    const zipFile = await buildPackage(join(rootDir, 'package-missing-file.zip'), {
      databaseFile: source.databaseFile,
      attachments: [],
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/data package is incomplete/);
    expect(error.message).toMatch(/2026\/02\/lost\.png/);
    expectUntouched();
  });

  it('S07 rejects attachments whose package content size does not match the database record', async () => {
    // 数据包格式不含内容 hash，fileSize 是唯一可用的完整性信号：
    // 截断（包内更小）与膨胀（包内更大）都必须拒绝，且绝不能覆盖本地有效文件。
    const cases = [
      { recordBytes: 'old-bytes', packageBytes: 'old-byte' },
      { recordBytes: 'old-bytes', packageBytes: 'old-bytes-plus' },
    ];

    for (const item of cases) {
      const source = createPackageDatabase(join(rootDir, `package-corrupt-${randomUUID()}`), {
        journals: [{ date: '2026-01-01', content: '导入前的日记' }],
        attachments: [{ journalIndex: 0, filePath: '2026/01/old.png', bytes: item.recordBytes }],
      });
      const zipFile = await buildPackage(join(rootDir, `package-corrupt-${randomUUID()}.zip`), {
        databaseFile: source.databaseFile,
        attachments: [{ filePath: '2026/01/old.png', bytes: item.packageBytes }],
      });

      const error = await captureImportError(service.import(zipFile, gate));

      expect(error).toBeInstanceOf(ValidationError);
      expect(error.message).toMatch(/attachment size mismatch: 2026\/01\/old\.png/);
      expectUntouched();
      // 本地有效附件必须保持原样：校验发生在互斥窗之前，不触碰正式数据
      expect(readFileSync(join(paths.attachmentsDir, '2026/01/old.png'), 'utf8')).toBe('old-bytes');
    }
  });

  it('S14a rejects a package with duplicate attachment filePath', async () => {
    // file_path 在数据库层没有唯一约束，两条记录可以合法地指向同一文件；
    // 但这种包会让「一条记录对应一个物理文件」的假设失效，必须在换库前拒绝
    const source = createPackageDatabase(join(rootDir, 'package-dup-path'), {
      journals: [{ date: '2026-02-02', content: '重复 filePath' }],
      attachments: [
        { journalIndex: 0, filePath: '2026/02/dup.png', bytes: 'dup-bytes' },
        { journalIndex: 0, filePath: '2026/02/dup.png', bytes: 'dup-bytes' },
      ],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-dup-path.zip'), {
      databaseFile: source.databaseFile,
      attachments: [{ filePath: '2026/02/dup.png', bytes: 'dup-bytes' }],
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/duplicate attachment filePath: 2026\/02\/dup\.png/);
    expectUntouched();
  });

  it('S14b rejects a package with duplicate attachment id', async () => {
    // 真实迁移会建主键，重复 id 只能出现在被篡改的包里，因此用无主键表构造
    const databaseFile = createRawDatabase(join(rootDir, 'package-dup-id'), [
      `CREATE TABLE journal_attachment (
         id TEXT, journal_id TEXT, file_path TEXT, mime_type TEXT, file_size INTEGER, created_at TEXT
       )`,
      `INSERT INTO journal_attachment VALUES ('same-id', 'j1', '2026/02/a.png', 'image/png', 3, '${TIMESTAMP}')`,
      `INSERT INTO journal_attachment VALUES ('same-id', 'j1', '2026/02/b.png', 'image/png', 3, '${TIMESTAMP}')`,
    ]);
    const zipFile = await buildPackage(join(rootDir, 'package-dup-id.zip'), {
      databaseFile,
      attachments: [
        { filePath: '2026/02/a.png', bytes: 'aaa' },
        { filePath: '2026/02/b.png', bytes: 'bbb' },
      ],
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/duplicate attachment id: same-id/);
    expectUntouched();
  });

  it('S12 rejects unsafe attachment filePath values coming from the database', async () => {
    // 包内附件条目名会被 yauzl 校验，但数据库里的 file_path 是纯数据，必须独立校验
    for (const filePath of ['../evil.png', '/etc/passwd.png', 'a\0b.png', '']) {
      const databaseFile = createRawDatabase(
        join(rootDir, `package-unsafe-${randomUUID()}`),
        [
          `CREATE TABLE journal_attachment (
             id TEXT, journal_id TEXT, file_path TEXT, mime_type TEXT, file_size INTEGER, created_at TEXT
           )`,
        ],
        [
          {
            sql: 'INSERT INTO journal_attachment VALUES (?, ?, ?, ?, ?, ?)',
            values: ['a1', 'j1', filePath, 'image/png', 3, TIMESTAMP],
          },
        ],
      );
      const zipFile = await buildPackage(join(rootDir, `package-unsafe-${randomUUID()}.zip`), {
        databaseFile,
        attachments: [],
      });

      const error = await captureImportError(service.import(zipFile, gate));
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.message).toMatch(/attachment filePath in database/);
    }

    expectUntouched();
  });

  it('S13a rejects a zip entry that escapes the target directory (zip slip)', async () => {
    const malicious = '../evil.txt';
    const zipFile = await buildSingleEntryZip(join(rootDir, 'zip-slip.zip'), 'q'.repeat(malicious.length), 'escape');
    patchEntryName(zipFile, 'q'.repeat(malicious.length), malicious);

    const error = await captureImportError(service.import(zipFile, gate));

    // .. 段由 yauzl 的条目名校验拦截，随后统一包装成存储层错误
    expect(error.message).toMatch(/invalid relative path|unsafe entry path/);
    // 关键不变量：恶意条目绝不能落到临时目录之外
    expect(existsSync(join(rootDir, 'evil.txt'))).toBe(false);
    expectUntouched();
  });

  it('S13b rejects absolute entry names and windows drive letters', async () => {
    for (const malicious of ['/etc/passwd', 'C:/evil.txt']) {
      const placeholder = 'q'.repeat(malicious.length);
      const zipFile = await buildSingleEntryZip(
        join(rootDir, `zip-absolute-${randomUUID()}.zip`),
        placeholder,
        'escape',
      );
      patchEntryName(zipFile, placeholder, malicious);

      const error = await captureImportError(service.import(zipFile, gate));
      // 绝对路径由 yauzl 的 validateFileName 拦截，统一包装成存储层错误
      expect(error.message).toMatch(/absolute path|unsafe entry path/);
    }

    expectUntouched();
  });

  it('S13c rejects entry names containing NUL bytes', async () => {
    // yauzl 只校验 .. / 绝对路径 / 反斜杠，不校验 NUL，因此 NUL 必须由我们自己的第一道校验拦住
    const malicious = 'evil\0.txt';
    const zipFile = await buildSingleEntryZip(
      join(rootDir, 'zip-nul.zip'),
      'q'.repeat(malicious.length),
      'escape',
    );
    patchEntryName(zipFile, 'q'.repeat(malicious.length), malicious);

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/unsafe entry path/);
    expectUntouched();
  });

  it('S13d normalizes backslashes in entry names instead of letting them escape', async () => {
    // yauzl 默认 strictFileNames=false，会把反斜杠规范成 '/'：条目因此变成合法嵌套路径，
    // 这里断言「不会逃出临时目录」，随后由结构校验（缺 database.sqlite）失败收尾
    const malicious = 'dir\\evil.txt';
    const zipFile = await buildSingleEntryZip(
      join(rootDir, 'zip-backslash.zip'),
      'q'.repeat(malicious.length),
      'escape',
    );
    patchEntryName(zipFile, 'q'.repeat(malicious.length), malicious);

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error.message).toMatch(/missing database\.sqlite/);
    expect(existsSync(join(rootDir, 'dir', 'evil.txt'))).toBe(false);
    expectUntouched();
  });

  it('S18a rejects a single entry that exceeds the per-entry decompressed limit', async () => {
    // 生产默认值是 1GB，无法用真实数据构造；注入更小的上限来验证同一条防线
    const limited = new ImportService(provider, paths, { entryBytes: 100, totalBytes: 1024 });
    const zipFile = await buildSingleEntryZip(
      join(rootDir, 'package-entry-too-large.zip'),
      'big.bin',
      'x'.repeat(200),
    );

    const error = await captureImportError(limited.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/entry too large/);
    expectUntouched();
  });

  it('S18b rejects a package whose accumulated decompressed size exceeds the total limit', async () => {
    const limited = new ImportService(provider, paths, { entryBytes: 1024, totalBytes: 100 });
    const zipFile = await buildPackage(join(rootDir, 'package-total-too-large.zip'), {
      manifest: null,
      attachments: [
        { filePath: 'a.bin', bytes: 'x'.repeat(50) },
        { filePath: 'b.bin', bytes: 'y'.repeat(50) },
        { filePath: 'c.bin', bytes: 'z'.repeat(50) },
      ],
    });

    const error = await captureImportError(limited.import(zipFile, gate));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toMatch(/total decompressed size limit/);
    expectUntouched();
  });

  it('S09 rolls back to the pre-import state when the swapped database cannot be migrated', async () => {
    // 结构残缺的数据库能通过完整性检查与附件齐备检查，但一定会在重装配（迁移）阶段失败，
    // 这正是「换库后失败」的路径：必须回滚到备份，且不得留下标记
    const databaseFile = createRawDatabase(join(rootDir, 'package-broken-migrations'), [
      `CREATE TABLE journal_attachment (
         id TEXT PRIMARY KEY, journal_id TEXT, file_path TEXT,
         mime_type TEXT, file_size INTEGER, created_at TEXT
       )`,
      `INSERT INTO journal_attachment VALUES ('a1', 'j1', '2026/02/a.png', 'image/png', 3, '${TIMESTAMP}')`,
    ]);
    const zipFile = await buildPackage(join(rootDir, 'package-broken-migrations.zip'), {
      databaseFile,
      attachments: [{ filePath: '2026/02/a.png', bytes: 'aaa' }],
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(Error);
    expectRestored();
    // 回滚来源（自动备份）保留下来，便于人工核对
    expect(readdirSync(paths.backupsDir)).toHaveLength(1);
  });

  it('F01 releases the gate and writes no marker when the automatic backup cannot be completed', async () => {
    // 正式库引用的附件文件被外部删除：备份阶段就会因「备份不完整」失败
    rmSync(join(paths.attachmentsDir, '2026/01/old.png'), { force: true });
    const source = createPackageDatabase(join(rootDir, 'package-ok'), {
      journals: [{ date: '2026-02-02', content: '合法包' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/new.png', bytes: 'new-bytes' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-ok.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error.message).toMatch(/backup incomplete/);
    expect(readState(paths.databaseFile)).toEqual(preState);
    expect(listFiles(paths.attachmentsDir)).toEqual(['orphan.png']);
    expect(existsSync(paths.importMarkerFile)).toBe(false);
    expect(gate.current).toBe('idle');
    expect(readdirSync(paths.importTmpDir)).toEqual([]);
    expect(readdirSync(paths.backupsDir)).toEqual([]);
  });

  it('G01 blocks business requests while importing and waits for in-flight requests to drain', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-gate'), {
      journals: [{ date: '2026-02-02', content: '门禁测试' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/new.png', bytes: 'new-bytes' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-gate.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    // 先占住一个在途业务写请求：导入必须等它排空才能进入互斥窗
    const releaseBusiness = gate.begin('POST');
    const importing = service.import(zipFile, gate);
    await waitFor(() => gate.current === 'importing');

    // 导入已置位但尚未进入互斥窗：此时新的业务请求应被拒绝，健康检查不受影响
    expect(gate.isBlocked('GET')).toBe(true);
    expect(gate.isBlocked('POST')).toBe(true);

    releaseBusiness();
    const result = await importing;

    expect(result.attachmentCount).toBe(1);
    expect(gate.current).toBe('idle');
    expect(gate.isBlocked('GET')).toBe(false);
  });

  it('G02 serializes concurrent imports so the last one wins without corrupting state', async () => {
    const sourceA = createPackageDatabase(join(rootDir, 'package-a-race'), {
      journals: [{ date: '2026-03-03', content: '包 A' }],
      attachments: [{ journalIndex: 0, filePath: '2026/03/a.png', bytes: 'a-bytes' }],
    });
    const zipA = await buildPackage(join(rootDir, 'package-a-race.zip'), {
      databaseFile: sourceA.databaseFile,
      attachments: sourceA.attachments,
    });
    const sourceB = createPackageDatabase(join(rootDir, 'package-b-race'), {
      journals: [{ date: '2026-04-04', content: '包 B' }],
      attachments: [{ journalIndex: 0, filePath: '2026/04/b.png', bytes: 'b-bytes' }],
    });
    const zipB = await buildPackage(join(rootDir, 'package-b-race.zip'), {
      databaseFile: sourceB.databaseFile,
      attachments: sourceB.attachments,
    });

    const first = service.import(zipA, gate);
    await waitFor(() => gate.current === 'importing');
    const second = service.import(zipB, gate);

    const [resultA, resultB] = await Promise.all([first, second]);

    expect(resultA.attachmentCount).toBe(1);
    expect(resultB.attachmentCount).toBe(1);
    // 串行执行：后到者最后提交，最终状态完全等于包 B
    expect(readState(paths.databaseFile)).toEqual(readState(sourceB.databaseFile));
    expect(listFiles(paths.attachmentsDir)).toEqual(['2026/04/b.png']);
    expect(existsSync(paths.importMarkerFile)).toBe(false);
    expect(gate.current).toBe('idle');
    expect(readdirSync(paths.importTmpDir)).toEqual([]);
    expect(readdirSync(paths.backupsDir)).toHaveLength(2);
  });

  it('S08 leaves a recoverable marker at every interruption point and startup recovery restores the pre-import state', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-crash'), {
      journals: [{ date: '2026-02-02', content: '中断后的日记' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/new.png', bytes: 'new-bytes' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-crash.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });
    const steps = ['marker-written', 'db-swapped', 'attachments-applied'] as const;

    for (const step of steps) {
      // 每个中断点单独一次导入：用 SimulatedCrash 模拟进程被杀，标记必须保留
      const crashService = new ImportService(provider, paths);
      const error = await captureImportError(
        crashService.import(zipFile, gate, {
          failpoint: (current) => {
            if (current === step) throw new SimulatedCrash(current);
          },
        }),
      );
      expect(error).toBeInstanceOf(SimulatedCrash);
      expect(existsSync(paths.importMarkerFile)).toBe(true);
      // 进程被杀时门禁来不及释放，全部业务请求继续被阻断（安全条件 1）
      expect(gate.current).toBe('importing');
      expect(gate.isBlocked('GET')).toBe(true);

      // 中断现场的中间状态：换库后、附件未应用时数据库已是包内数据
      if (step === 'marker-written') {
        expect(readState(paths.databaseFile)).toEqual(preState);
        expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
      } else if (step === 'db-swapped') {
        expect(readState(paths.databaseFile)).toEqual(readState(source.databaseFile));
        expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
      }

      // 模拟重启：先关闭残留连接（Windows 上打开中的库文件无法被覆盖），再执行启动期恢复
      provider.close();
      // 上次崩溃遗留的导入临时产物：启动恢复必须清理
      mkdirSync(join(paths.importTmpDir, 'unzip-leftover'), { recursive: true });
      writeFileSync(join(paths.importTmpDir, 'upload-leftover.zip'), 'leftover', 'utf8');

      const recovery = recoverIfNeeded(paths);

      expect(recovery.recovered).toBe(true);
      // 无论中断在哪一步，最终状态都严格等于导入前（永远回滚，绝不续跑）
      expect(readState(paths.databaseFile)).toEqual(preState);
      expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
      expect(existsSync(paths.importMarkerFile)).toBe(false);
      expect(readdirSync(paths.importTmpDir)).toEqual([]);

      // 为下一个中断点准备可用的连接与门禁（等价于重启后的新进程）
      handle = createDb(paths.databaseFile);
      provider.swap(handle);
      gate = new RequestGate();
      service = new ImportService(provider, paths);
    }
  });

  it('S10 rolls back when the attachments directory rejects the write', async () => {
    // 在目标附件位置预先放一个同名目录：复制文件到该路径必然失败（真实文件系统写入失败）
    mkdirSync(join(paths.attachmentsDir, '2026/02/new.png'), { recursive: true });
    const source = createPackageDatabase(join(rootDir, 'package-write-fail'), {
      journals: [{ date: '2026-02-02', content: '附件写入失败的日记' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/new.png', bytes: 'new-bytes' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-write-fail.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    const error = await captureImportError(service.import(zipFile, gate));

    expect(error).toBeInstanceOf(Error);
    // 失败发生在换库之后：必须回滚，绝不留下「库已替换、附件未应用」的不一致状态
    expectRestored();
    expect(readdirSync(paths.backupsDir)).toHaveLength(1);
  });

  it('S15 keeps the gate blocked and the marker when the in-process rollback also fails', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-rollback-fail'), {
      journals: [{ date: '2026-02-02', content: '回滚失败的日记' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/new.png', bytes: 'new-bytes' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-rollback-fail.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    const error = await captureImportError(
      service.import(zipFile, gate, {
        failpoint: (step) => {
          if (step === 'db-swapped') throw new Error('simulated failure after db swap');
          if (step === 'before-rollback') throw new Error('simulated rollback failure');
        },
      }),
    );

    expect(error.message).toMatch(/simulated failure after db swap/);
    // 回滚失败：门禁不释放（安全条件 1），标记与备份都保留供启动期重试
    expect(gate.current).toBe('importing');
    expect(gate.isBlocked('POST')).toBe(true);
    expect(existsSync(paths.importMarkerFile)).toBe(true);
    expect(readdirSync(paths.backupsDir)).toHaveLength(1);
    // 中断现场：库已替换、附件尚未应用
    expect(readState(paths.databaseFile)).toEqual(readState(source.databaseFile));
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);

    // 重启：启动恢复能把这种「进程内回滚失败」的现场拉回导入前状态
    provider.close();
    const recovery = recoverIfNeeded(paths);

    expect(recovery.recovered).toBe(true);
    expect(readState(paths.databaseFile)).toEqual(preState);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
    expect(existsSync(paths.importMarkerFile)).toBe(false);
  });

  it('S16 reports failure and rolls back when the commit marker cannot be deleted', async () => {
    const source = createPackageDatabase(join(rootDir, 'package-marker-fail'), {
      journals: [{ date: '2026-02-02', content: '提交失败的日记' }],
      attachments: [{ journalIndex: 0, filePath: '2026/02/new.png', bytes: 'new-bytes' }],
    });
    const zipFile = await buildPackage(join(rootDir, 'package-marker-fail.zip'), {
      databaseFile: source.databaseFile,
      attachments: source.attachments,
    });

    const error = await captureImportError(
      service.import(zipFile, gate, {
        removeMarker: () => {
          throw new Error('simulated marker deletion failure');
        },
      }),
    );

    // 删标记是唯一提交点：删除失败绝不能向调用方报告成功
    expect(error.message).toMatch(/simulated marker deletion failure/);
    // 当前进程立即回滚，门禁释放，标记由回滚删除
    expectRestored();
    // 与下次启动一致：没有标记可恢复，数据保持导入前状态
    provider.close();
    const recovery = recoverIfNeeded(paths);

    expect(recovery.recovered).toBe(false);
    expect(readState(paths.databaseFile)).toEqual(preState);
    expect(listFiles(paths.attachmentsDir)).toEqual(preFiles);
  });
});