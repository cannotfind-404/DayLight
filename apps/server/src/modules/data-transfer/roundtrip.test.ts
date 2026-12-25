// 端到端交接测试（I04–I06 / R01–R05 / R09 / C01–C10 / N11）：
// 每台「设备」拥有独立的 dataDir（真实文件数据库 + 真实附件目录），
// 交接一律走真实的导出（ExportService → createExportZip）与导入（ImportService），
// 业务操作走真实 Repository / Service，断言的是用户可见的最终状态。
// R09 按 TEST_v0.2 的「已知边界」处理：断言的是「同大小异内容不复用也不识别」的既定行为。
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolvePaths, type DataPaths } from '../../app/paths.js';
import { RequestGate } from '../../app/request-gate.js';
import { createDb, type DbHandle } from '../../infrastructure/database/client.js';
import { DatabaseProvider } from '../../infrastructure/database/provider.js';
import { runMigrations } from '../../infrastructure/database/migrate.js';
import { recoverIfNeeded } from '../../infrastructure/backup/recover.js';
import { LocalFileStorage } from '../../infrastructure/storage/local-file-storage.js';
import { JournalRestoreConflictError } from '../../shared/errors.js';
import { DrizzleJournalRepository } from '../journal/drizzle-journal.repository.js';
import { JournalService } from '../journal/journal.service.js';
import { DrizzleJournalAttachmentRepository } from '../attachment/drizzle-attachment.repository.js';
import { AttachmentService } from '../attachment/attachment.service.js';
import { DrizzleDateMarkerRepository } from '../date-marker/drizzle-date-marker.repository.js';
import { DateMarkerService } from '../date-marker/date-marker.service.js';
import { DrizzleDateNoteRepository } from '../date-note/drizzle-date-note.repository.js';
import { DateNoteService } from '../date-note/date-note.service.js';
import { ExportService } from './export.service.js';
import { ImportService, SimulatedCrash, type ImportOptions } from './import.service.js';

const APP_VERSION = '0.2.0';

interface JournalRow {
  id: string;
  date: string;
  content: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AttachmentRow {
  id: string;
  journalId: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

interface LogicalState {
  journals: JournalRow[];
  attachments: AttachmentRow[];
  markers: { date: string; color: string; createdAt: string; updatedAt: string }[];
  notes: { date: string; content: string; createdAt: string; updatedAt: string }[];
}

interface Device {
  rootDir: string;
  paths: DataPaths;
  provider: DatabaseProvider;
  gate: RequestGate;
  journal: JournalService;
  attachment: AttachmentService;
  markers: DateMarkerService;
  notes: DateNoteService;
  importer: ImportService;
  exporter: ExportService;
}

function createDevice(name: string): Device {
  const rootDir = join(tmpdir(), `daylight-roundtrip-${name}-${randomUUID()}`);
  const paths = resolvePaths({ port: 0, host: '127.0.0.1', dataDir: rootDir });
  const handle: DbHandle = createDb(paths.databaseFile);
  runMigrations(handle.db);

  const provider = new DatabaseProvider(handle);
  const storage = new LocalFileStorage(paths.attachmentsDir);
  const journalRepo = new DrizzleJournalRepository(provider);
  const attachmentRepo = new DrizzleJournalAttachmentRepository(provider);

  return {
    rootDir,
    paths,
    provider,
    gate: new RequestGate(),
    journal: new JournalService(journalRepo, attachmentRepo, storage),
    attachment: new AttachmentService(attachmentRepo, storage, journalRepo),
    markers: new DateMarkerService(new DrizzleDateMarkerRepository(provider)),
    notes: new DateNoteService(new DrizzleDateNoteRepository(provider)),
    importer: new ImportService(provider, paths),
    exporter: new ExportService(provider, paths, APP_VERSION),
  };
}

function destroyDevice(device: Device): void {
  if (device.provider.sqlite.open) device.provider.sqlite.close();
  rmSync(device.rootDir, { recursive: true, force: true });
}

// 模拟「关闭应用后重新启动」：先关闭当前连接，再按启动顺序恢复 → 打开数据库
function restartDevice(device: Device): void {
  device.provider.close();
  recoverIfNeeded(device.paths);
  const handle = createDb(device.paths.databaseFile);
  runMigrations(handle.db);
  device.provider.swap(handle);
  device.gate = new RequestGate();
}

// 逻辑状态：只取业务字段 + 时间戳，用于断言「两台设备的数据完全一致」
function logicalState(device: Device): LogicalState {
  const sqlite = device.provider.sqlite;
  return {
    journals: sqlite
      .prepare(
        'SELECT id, date, content, deleted_at AS deletedAt, created_at AS createdAt, updated_at AS updatedAt FROM journal ORDER BY id',
      )
      .all() as JournalRow[],
    attachments: sqlite
      .prepare(
        `SELECT id, journal_id AS journalId, file_path AS filePath, mime_type AS mimeType,
                file_size AS fileSize, created_at AS createdAt
         FROM journal_attachment ORDER BY id`,
      )
      .all() as AttachmentRow[],
    markers: sqlite
      .prepare(
        'SELECT date, color, created_at AS createdAt, updated_at AS updatedAt FROM date_marker ORDER BY date',
      )
      .all() as LogicalState['markers'],
    notes: sqlite
      .prepare(
        'SELECT date, content, created_at AS createdAt, updated_at AS updatedAt FROM date_note ORDER BY date',
      )
      .all() as LogicalState['notes'],
  };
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

function attachmentFile(device: Device, filePath: string): string {
  return join(device.paths.attachmentsDir, filePath);
}

function attachmentBytes(device: Device, filePath: string): string {
  return readFileSync(attachmentFile(device, filePath), 'utf8');
}

async function exportFrom(device: Device): Promise<string> {
  const result = await device.exporter.export();
  return result.zipFile;
}

async function importInto(device: Device, zipFile: string, options?: ImportOptions) {
  return device.importer.import(zipFile, device.gate, options);
}

describe('data package roundtrip', () => {
  let a: Device;
  let b: Device;

  beforeEach(() => {
    a = createDevice('a');
    b = createDevice('b');
  });

  afterEach(() => {
    destroyDevice(a);
    destroyDevice(b);
  });

  it('R01 keeps journal and attachment identity across an A → B → A handoff and reuses existing files', async () => {
    const journal = await a.journal.create({ date: '2026-01-05', content: 'A1' });
    const attachment = await a.attachment.upload({
      journalId: journal.id,
      data: Buffer.from('P1-bytes'),
      mimeType: 'image/png',
    });
    const fileOnA = attachmentFile(a, attachment.filePath);
    const mtimeOnA = statSync(fileOnA).mtimeMs;

    await importInto(b, await exportFrom(a));
    expect(logicalState(b)).toEqual(logicalState(a));
    expect(attachmentBytes(b, attachment.filePath)).toBe('P1-bytes');

    await importInto(a, await exportFrom(b));

    const after = logicalState(a);
    expect(after).toEqual(logicalState(b));
    // 身份不变：日记 ID、附件 ID、附件 filePath 全部保持
    expect(after.journals.map((j) => j.id)).toEqual([journal.id]);
    expect(after.attachments.map((x) => x.id)).toEqual([attachment.id]);
    expect(after.attachments.map((x) => x.filePath)).toEqual([attachment.filePath]);
    // 复用：A 已有且 fileSize 一致的附件不被重复复制
    expect(statSync(fileOnA).mtimeMs).toBe(mtimeOnA);
  });

  it('R02 replaces A with the full B dataset including journals created during the handoff', async () => {
    const a1 = await a.journal.create({ date: '2026-01-01', content: 'A 原有' });
    await importInto(b, await exportFrom(a));

    const b1 = await b.journal.create({ date: '2026-01-02', content: 'B 交接期间新增' });
    await importInto(a, await exportFrom(b));

    expect(logicalState(a)).toEqual(logicalState(b));
    const ids = logicalState(a).journals.map((j) => j.id);
    expect(ids).toContain(a1.id);
    expect(ids).toContain(b1.id);
  });

  it('R03 brings new attachments created on B into A while reusing A existing files', async () => {
    const journal = await a.journal.create({ date: '2026-01-01', content: 'A 旧日记' });
    const old = await a.attachment.upload({
      journalId: journal.id,
      data: Buffer.from('old-image'),
      mimeType: 'image/png',
    });
    const mtimeOfOld = statSync(attachmentFile(a, old.filePath)).mtimeMs;

    await importInto(b, await exportFrom(a));

    const bJournal = await b.journal.create({ date: '2026-02-02', content: 'B 新日记' });
    const bAttachment = await b.attachment.upload({
      journalId: bJournal.id,
      data: Buffer.from('new-image'),
      mimeType: 'image/png',
    });

    await importInto(a, await exportFrom(b));

    const state = logicalState(a);
    expect(state).toEqual(logicalState(b));
    const imported = state.attachments.find((x) => x.id === bAttachment.id);
    expect(imported?.filePath).toBe(bAttachment.filePath);
    expect(attachmentBytes(a, bAttachment.filePath)).toBe('new-image');
    // A 已有的旧附件被复用，未重复复制
    expect(statSync(attachmentFile(a, old.filePath)).mtimeMs).toBe(mtimeOfOld);
  });

  it('R04 re-importing the same package twice is a no-op', async () => {
    const journal = await a.journal.create({ date: '2026-01-01', content: '重复导入' });
    const attachment = await a.attachment.upload({
      journalId: journal.id,
      data: Buffer.from('same-image'),
      mimeType: 'image/png',
    });
    const zipFile = await exportFrom(a);

    await importInto(b, zipFile);
    const firstImport = logicalState(b);
    const mtimeAfterFirst = statSync(attachmentFile(b, attachment.filePath)).mtimeMs;

    await importInto(b, zipFile);

    expect(logicalState(b)).toEqual(firstImport);
    // 无重复记录、无重复复制、无孤儿
    expect(logicalState(b).journals).toHaveLength(1);
    expect(logicalState(b).attachments).toHaveLength(1);
    expect(statSync(attachmentFile(b, attachment.filePath)).mtimeMs).toBe(mtimeAfterFirst);
    expect(listFiles(b.paths.attachmentsDir)).toEqual([attachment.filePath]);
    expect(readdirSync(b.paths.importTmpDir)).toEqual([]);
  });

  it('R05 keeps both devices identical after alternating edit rounds', async () => {
    // 第 1 轮：A 新建日记与图片 → B 导入
    const first = await a.journal.create({ date: '2026-01-01', content: '第 1 轮' });
    const firstAttachment = await a.attachment.upload({
      journalId: first.id,
      data: Buffer.from('round-1'),
      mimeType: 'image/png',
    });
    await importInto(b, await exportFrom(a));
    expect(logicalState(b)).toEqual(logicalState(a));

    // 第 2 轮：B 修改日记、新增图片 → A 导入
    await b.journal.update(first.id, { content: '第 2 轮 B 修改' });
    const secondAttachment = await b.attachment.upload({
      journalId: first.id,
      data: Buffer.from('round-2'),
      mimeType: 'image/png',
    });
    await importInto(a, await exportFrom(b));
    expect(logicalState(a)).toEqual(logicalState(b));

    // 第 3 轮：A 新建一篇带图片的日记 → B 导入 → A 彻底删除 → B 再次导入
    const third = await a.journal.create({ date: '2026-01-03', content: '第 3 轮' });
    const thirdAttachment = await a.attachment.upload({
      journalId: third.id,
      data: Buffer.from('round-3'),
      mimeType: 'image/png',
    });
    await importInto(b, await exportFrom(a));
    expect(logicalState(b)).toEqual(logicalState(a));
    expect(existsSync(attachmentFile(b, thirdAttachment.filePath))).toBe(true);

    // 彻底删除需先移入回收站；A 删除后导出，B 导入时该附件已不被任何记录引用
    await a.journal.softDelete(third.id);
    await a.journal.hardDelete(third.id);
    await importInto(b, await exportFrom(a));
    expect(logicalState(b)).toEqual(logicalState(a));
    // 不再被引用的附件被安全清理，B 上不留下孤儿文件
    expect(existsSync(attachmentFile(b, thirdAttachment.filePath))).toBe(false);
    expect(listFiles(b.paths.attachmentsDir)).toEqual(
      [firstAttachment.filePath, secondAttachment.filePath].sort(),
    );

    // 第 4 轮：B 再新增一篇 → A 最终导入
    const fourth = await b.journal.create({ date: '2026-01-04', content: '第 4 轮' });
    const fourthAttachment = await b.attachment.upload({
      journalId: fourth.id,
      data: Buffer.from('round-4'),
      mimeType: 'image/png',
    });
    await importInto(a, await exportFrom(b));

    expect(logicalState(a)).toEqual(logicalState(b));
    const state = logicalState(a);
    expect(state.journals.map((j) => j.id).sort()).toEqual([first.id, fourth.id].sort());
    expect(state.attachments.map((x) => x.id).sort()).toEqual(
      [firstAttachment.id, secondAttachment.id, fourthAttachment.id].sort(),
    );
    // 三轮交接后两台设备的附件文件集合也完全一致
    expect(listFiles(a.paths.attachmentsDir)).toEqual(
      [firstAttachment.filePath, secondAttachment.filePath, fourthAttachment.filePath].sort(),
    );
  });

  it('I04 imports recycle-bin journals together with their attachments and keeps them out of the calendar', async () => {
    await a.journal.create({ date: '2026-01-01', content: '正常日记' });
    const trashed = await a.journal.create({ date: '2026-01-02', content: '回收站日记' });
    const trashedAttachment = await a.attachment.upload({
      journalId: trashed.id,
      data: Buffer.from('trash-image'),
      mimeType: 'image/png',
    });
    await a.journal.softDelete(trashed.id);

    await importInto(b, await exportFrom(a));

    expect(logicalState(b)).toEqual(logicalState(a));
    const recycleBin = await b.journal.listRecycleBin();
    expect(recycleBin.map((item) => item.id)).toEqual([trashed.id]);
    expect(recycleBin[0].attachmentCount).toBe(1);
    // 回收站日记的附件在导入后仍可读取
    expect(attachmentBytes(b, trashedAttachment.filePath)).toBe('trash-image');
    // 回收站日记不会错误地变成正常日记，也不进入日历正常日记标记
    expect(await b.journal.listExistingDates('2026-01-01', '2026-01-31')).toEqual(['2026-01-01']);
    expect(await b.journal.getByDate('2026-01-02')).toBeNull();
  });

  it('I05 restores an imported recycle-bin journal to its original date with its attachment', async () => {
    const trashed = await a.journal.create({ date: '2026-01-02', content: '待恢复' });
    const attachment = await a.attachment.upload({
      journalId: trashed.id,
      data: Buffer.from('restore-image'),
      mimeType: 'image/png',
    });
    await a.journal.softDelete(trashed.id);

    await importInto(b, await exportFrom(a));

    const restored = await b.journal.restore(trashed.id);

    expect(restored.date).toBe('2026-01-02');
    expect(restored.deletedAt).toBeNull();
    const detail = await b.journal.getByDate('2026-01-02');
    expect(detail?.attachments.map((x) => x.id)).toEqual([attachment.id]);
    expect(attachmentBytes(b, attachment.filePath)).toBe('restore-image');
    // 恢复后日历标记正确出现
    expect(await b.journal.listExistingDates('2026-01-01', '2026-01-31')).toEqual(['2026-01-02']);
  });

  it('I06 hard-deleting an imported recycle-bin journal removes only its own records and file', async () => {
    const keeper = await a.journal.create({ date: '2026-01-01', content: '保留的日记' });
    const keeperAttachment = await a.attachment.upload({
      journalId: keeper.id,
      data: Buffer.from('keep-image'),
      mimeType: 'image/png',
    });
    const trashed = await a.journal.create({ date: '2026-01-02', content: '彻底删除' });
    const trashedAttachment = await a.attachment.upload({
      journalId: trashed.id,
      data: Buffer.from('trash-image'),
      mimeType: 'image/png',
    });
    await a.journal.softDelete(trashed.id);

    await importInto(b, await exportFrom(a));
    await b.journal.hardDelete(trashed.id);

    const state = logicalState(b);
    expect(state.journals.map((j) => j.id)).toEqual([keeper.id]);
    expect(state.attachments.map((x) => x.id)).toEqual([keeperAttachment.id]);
    expect(existsSync(attachmentFile(b, trashedAttachment.filePath))).toBe(false);
    expect(listFiles(b.paths.attachmentsDir)).toEqual([keeperAttachment.filePath]);
    expect(attachmentBytes(b, keeperAttachment.filePath)).toBe('keep-image');
  });

  it('R09 documents the known boundary: same filePath and fileSize with different content is not detected', async () => {
    const journal = await a.journal.create({ date: '2026-01-01', content: '已知边界' });
    const attachment = await a.attachment.upload({
      journalId: journal.id,
      data: Buffer.from('AAAA'),
      mimeType: 'image/png',
    });
    const zipFile = await exportFrom(a);

    await importInto(b, zipFile);
    // 人为把目标设备上的文件替换为「同大小、异内容」
    writeFileSync(attachmentFile(b, attachment.filePath), 'BBBB');

    await importInto(b, zipFile);

    // 轻量校验（filePath + fileSize）判定为相同 → 跳过物理复制，被替换内容保留
    expect(readFileSync(attachmentFile(b, attachment.filePath), 'utf8')).toBe('BBBB');
    // 记录侧仍与数据包一致（大小相同），不产生不一致的记录
    expect(logicalState(b).attachments.map((x) => x.fileSize)).toEqual([attachment.fileSize]);
  });

  it('C01 keeps attachment ↔ journal association and file presence after a roundtrip', async () => {
    const first = await a.journal.create({ date: '2026-01-01', content: '第一篇' });
    const firstImage = await a.attachment.upload({
      journalId: first.id,
      data: Buffer.from('first-image'),
      mimeType: 'image/png',
    });
    const second = await a.journal.create({ date: '2026-01-02', content: '第二篇' });
    const secondImage = await a.attachment.upload({
      journalId: second.id,
      data: Buffer.from('second-image'),
      mimeType: 'image/png',
    });
    await a.journal.create({ date: '2026-01-03', content: '没有附件的日记' });

    await importInto(b, await exportFrom(a));

    const state = logicalState(b);
    // 每条附件记录仍关联正确的 journalId，不串到其他日记
    expect(state.attachments.map((x) => [x.id, x.journalId]).sort()).toEqual(
      [
        [firstImage.id, first.id],
        [secondImage.id, second.id],
      ].sort(),
    );
    // 附件记录存在则文件必须存在，且内容与源设备一致
    for (const [id, bytes] of [
      [firstImage.id, 'first-image'],
      [secondImage.id, 'second-image'],
    ] as const) {
      const read = await b.attachment.read(id);
      expect(read.data.toString('utf8')).toBe(bytes);
      expect(read.mimeType).toBe('image/png');
    }
    expect(listFiles(b.paths.attachmentsDir).sort()).toEqual(
      [firstImage.filePath, secondImage.filePath].sort(),
    );
  });

  it('C02 preserves date markers exactly', async () => {
    await a.markers.upsert('2026-01-01', 'terracotta');
    await a.markers.upsert('2026-01-03', 'sage');
    await a.journal.create({ date: '2026-01-01', content: '有标记的日记' });

    await importInto(b, await exportFrom(a));

    expect(logicalState(b).markers).toEqual(logicalState(a).markers);
    expect(logicalState(b).markers).toHaveLength(2);
  });

  it('C03 keeps recycle-bin journals out of the calendar markers while preserving their markers', async () => {
    const journal = await a.journal.create({ date: '2026-01-07', content: '将被删除' });
    await a.markers.upsert('2026-01-07', 'blue');
    await a.journal.softDelete(journal.id);

    await importInto(b, await exportFrom(a));

    // 回收站日记不出现日历正常日记标记；用户自己设置的日期标记不受影响
    expect(await b.journal.listExistingDates('2026-01-01', '2026-01-31')).toEqual([]);
    expect(logicalState(b).markers.map((m) => [m.date, m.color])).toEqual([['2026-01-07', 'blue']]);
    expect((await b.journal.listRecycleBin()).map((item) => item.id)).toEqual([journal.id]);
  });

  it('C04 keeps date markers consistent after restoring an imported recycle-bin journal', async () => {
    const journal = await a.journal.create({ date: '2026-01-07', content: '恢复的日记' });
    await a.markers.upsert('2026-01-07', 'lavender');
    await a.journal.softDelete(journal.id);

    await importInto(b, await exportFrom(a));
    const markersBefore = logicalState(b).markers;

    const restored = await b.journal.restore(journal.id);

    expect(restored.date).toBe('2026-01-07');
    expect(await b.journal.listExistingDates('2026-01-01', '2026-01-31')).toEqual(['2026-01-07']);
    // 不产生重复日期标记
    expect(logicalState(b).markers).toEqual(markersBefore);
  });

  it('C05 resolves the same-day restore conflict without destroying the existing journal', async () => {
    const trashed = await a.journal.create({ date: '2026-01-02', content: '包内回收站日记' });
    await a.journal.softDelete(trashed.id);

    await importInto(b, await exportFrom(a));
    // 目标设备该日期已有正常日记
    const existing = await b.journal.create({ date: '2026-01-02', content: '目标已有日记' });

    await expect(b.journal.restore(trashed.id)).rejects.toBeInstanceOf(JournalRestoreConflictError);

    // 冲突不破坏已有日记，回收站日记仍在回收站
    const detail = await b.journal.getByDate('2026-01-02');
    expect(detail?.id).toBe(existing.id);
    expect(detail?.content).toBe('目标已有日记');
    expect((await b.journal.listRecycleBin()).map((item) => item.id)).toEqual([trashed.id]);
  });

  it('C06 imports a package without attachments and safely drops attachments no longer referenced', async () => {
    // 源设备：只有日记，没有任何附件
    await a.journal.create({ date: '2026-01-01', content: '无附件数据包' });

    // 目标设备：先有一篇带附件的日记
    const oldJournal = await b.journal.create({ date: '2025-12-31', content: '旧日记' });
    const oldAttachment = await b.attachment.upload({
      journalId: oldJournal.id,
      data: Buffer.from('old-image'),
      mimeType: 'image/png',
    });

    const result = await importInto(b, await exportFrom(a));

    expect(result.attachmentCount).toBe(0);
    expect(logicalState(b).attachments).toEqual([]);
    // 不再被新库引用的附件被安全清理，不产生无效附件记录
    expect(existsSync(attachmentFile(b, oldAttachment.filePath))).toBe(false);
    expect(listFiles(b.paths.attachmentsDir)).toEqual([]);
    expect(logicalState(b)).toEqual(logicalState(a));
  });

  it(
    'C07 imports a large dataset without loss, timeout or orphaned attachments',
    async () => {
      const count = 1000;
      const dates: string[] = [];
      for (let i = 0; i < count; i += 1) {
        // 跨多年日期：2020-01-01 起每天一篇
        const date = new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
        dates.push(date);
        const journal = await a.journal.create({ date, content: `第 ${i} 篇` });
        await a.attachment.upload({
          journalId: journal.id,
          data: Buffer.from(`image-${i}`),
          mimeType: 'image/png',
        });
      }

      const startedAt = Date.now();
      const result = await importInto(b, await exportFrom(a));
      const elapsedMs = Date.now() - startedAt;

      expect(result.attachmentCount).toBe(count);
      expect(logicalState(b)).toEqual(logicalState(a));
      expect(listFiles(b.paths.attachmentsDir)).toHaveLength(count);
      expect(dates.length).toBe(count);
      // 记录耗时作为性能基线（仅打印，不做硬断言）
      console.log(`[C07] ${count} 篇日记 / ${count} 张图片，导入耗时 ${elapsedMs}ms`);
    },
    120_000,
  );

  it('C08 transfers a near-limit single image without truncation', async () => {
    // 接近上传上限（10MB）的图片：9MB 随机内容，确保不会被压缩或截断
    const bigImage = Buffer.alloc(9 * 1024 * 1024, 7);
    const journal = await a.journal.create({ date: '2026-01-01', content: '大图日记' });
    const attachment = await a.attachment.upload({
      journalId: journal.id,
      data: bigImage,
      mimeType: 'image/png',
    });

    await importInto(b, await exportFrom(a));

    const targetFile = attachmentFile(b, attachment.filePath);
    expect(statSync(targetFile).size).toBe(bigImage.length);
    expect(readFileSync(targetFile).equals(bigImage)).toBe(true);
    expect(logicalState(b).attachments.map((x) => x.fileSize)).toEqual([bigImage.length]);
  });

  it('C09 keeps data, images, recycle bin and markers intact after a restart', async () => {
    const normal = await a.journal.create({ date: '2026-01-01', content: '正常日记' });
    const normalImage = await a.attachment.upload({
      journalId: normal.id,
      data: Buffer.from('normal-image'),
      mimeType: 'image/png',
    });
    const trashed = await a.journal.create({ date: '2026-01-02', content: '回收站日记' });
    const trashedImage = await a.attachment.upload({
      journalId: trashed.id,
      data: Buffer.from('trashed-image'),
      mimeType: 'image/png',
    });
    await a.journal.softDelete(trashed.id);
    await a.markers.upsert('2026-01-01', 'rose');

    await importInto(b, await exportFrom(a));
    const beforeRestart = logicalState(b);

    restartDevice(b);

    expect(logicalState(b)).toEqual(beforeRestart);
    expect((await b.attachment.read(normalImage.id)).data.toString('utf8')).toBe('normal-image');
    expect((await b.attachment.read(trashedImage.id)).data.toString('utf8')).toBe('trashed-image');
    expect((await b.journal.listRecycleBin()).map((item) => item.id)).toEqual([trashed.id]);
    expect(await b.journal.listExistingDates('2026-01-01', '2026-01-31')).toEqual(['2026-01-01']);
    // 重启后不依赖导入过程中的临时文件
    expect(readdirSync(b.paths.importTmpDir)).toEqual([]);
    expect(existsSync(b.paths.importMarkerFile)).toBe(false);
  });

  it('C10 keeps the previous dataset usable after a failed import and a restart', async () => {
    // 目标设备先有一份完整数据
    const journal = await b.journal.create({ date: '2026-01-01', content: '重启前的日记' });
    const attachment = await b.attachment.upload({
      journalId: journal.id,
      data: Buffer.from('before-image'),
      mimeType: 'image/png',
    });
    const beforeImport = logicalState(b);
    const filesBeforeImport = listFiles(b.paths.attachmentsDir);

    // 源设备的数据包：换库成功后被模拟进程被杀，附件尚未应用
    await a.journal.create({ date: '2026-02-02', content: '包内日记' });
    await a.attachment.upload({
      journalId: (await a.journal.getByDate('2026-02-02'))!.id,
      data: Buffer.from('package-image'),
      mimeType: 'image/png',
    });
    const zipFile = await exportFrom(a);

    await expect(
      importInto(b, zipFile, {
        failpoint: (step) => {
          if (step === 'db-swapped') throw new SimulatedCrash(step);
        },
      }),
    ).rejects.toBeInstanceOf(SimulatedCrash);

    restartDevice(b);

    // 重启后原数据仍可用，数据库可正常打开
    expect(logicalState(b)).toEqual(beforeImport);
    expect(await b.journal.getByDate('2026-01-01')).not.toBeNull();
    // 不出现「部分附件被替换、部分仍为旧数据」的混乱状态
    expect(listFiles(b.paths.attachmentsDir)).toEqual(filesBeforeImport);
    expect((await b.attachment.read(attachment.id)).data.toString('utf8')).toBe('before-image');
    expect(readdirSync(b.paths.importTmpDir)).toEqual([]);
    expect(existsSync(b.paths.importMarkerFile)).toBe(false);
  });

  it('N11 exports and imports date notes', async () => {
    const longNote = '字'.repeat(30);
    await a.notes.upsert('2026-01-01', longNote);
    await a.notes.upsert('2026-01-02', '短笔记');
    // 空内容等价清空，不产生笔记
    await a.notes.upsert('2026-01-03', '   ');
    await a.journal.create({ date: '2026-01-01', content: '同一天的日记' });

    await importInto(b, await exportFrom(a));

    expect(logicalState(b).notes).toEqual(logicalState(a).notes);
    expect((await b.notes.getByDate('2026-01-01'))?.content).toBe(longNote);
    expect(await b.notes.getByDate('2026-01-03')).toBeNull();
  });
});