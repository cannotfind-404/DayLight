import express from 'express';
import { ok } from '@daylight/contracts';
import type { AppDatabase } from '../infrastructure/database/client.js';
import { requestId, requestLogger, notFound, errorHandler } from './middleware.js';
import { DrizzleJournalRepository } from '../modules/journal/drizzle-journal.repository.js';
import { JournalService } from '../modules/journal/journal.service.js';
import { createJournalRouter } from '../modules/journal/journal.routes.js';
import { createRecycleBinRouter } from '../modules/journal/recycle-bin.routes.js';
import { DrizzleDateMarkerRepository } from '../modules/date-marker/drizzle-date-marker.repository.js';
import { DateMarkerService } from '../modules/date-marker/date-marker.service.js';
import { createDateMarkerRouter } from '../modules/date-marker/date-marker.routes.js';
import { DrizzleDateNoteRepository } from '../modules/date-note/drizzle-date-note.repository.js';
import { DateNoteService } from '../modules/date-note/date-note.service.js';
import { createDateNoteRouter } from '../modules/date-note/date-note.routes.js';
import { LocalFileStorage } from '../infrastructure/storage/local-file-storage.js';
import { DrizzleJournalAttachmentRepository } from '../modules/attachment/drizzle-attachment.repository.js';
import { AttachmentService } from '../modules/attachment/attachment.service.js';
import { createAttachmentRouter } from '../modules/attachment/attachment.routes.js';
import { ExportService } from '../modules/data-transfer/export.service.js';
import { createExportRouter } from '../modules/data-transfer/export.routes.js';
import type { SqliteConnection } from '../infrastructure/backup/snapshot.js';
import type { DataPaths } from './paths.js';

// 应用版本：与 package.json 对齐，供 /api/v1/system/info 返回（v0.1 暂用常量，后续可改为读取构建注入值）
const APP_VERSION = '0.1.0';

// 创建 Express 应用；paths 提供数据目录（系统信息展示、附件读写、导出打包）
export function createApp(db: AppDatabase, sqlite: SqliteConnection, paths: DataPaths) {
  const app = express();
  const { attachmentsDir, dataDir } = paths;

  app.use(express.json());
  app.use(requestId);
  app.use(requestLogger);

  app.get('/api/v1/health', (_req, res) => {
    res.json(ok({ status: 'ok' }));
  });

  // 系统信息：供前端 Settings 占位页展示应用名、版本与数据目录路径
  app.get('/api/v1/system/info', (_req, res) => {
    res.json(ok({ appName: 'Daylight', version: APP_VERSION, dataDir }));
  });

  const journalRepo = new DrizzleJournalRepository(db);
  const attachmentRepo = new DrizzleJournalAttachmentRepository(db);
  const attachmentStorage = new LocalFileStorage(attachmentsDir);
  const journalService = new JournalService(journalRepo, attachmentRepo, attachmentStorage);
  app.use('/api/v1/journals', createJournalRouter(journalService));
  app.use('/api/v1/recycle-bin', createRecycleBinRouter(journalService));

  const dateMarkerRepo = new DrizzleDateMarkerRepository(db);
  const dateMarkerService = new DateMarkerService(dateMarkerRepo);
  app.use('/api/v1/date-markers', createDateMarkerRouter(dateMarkerService));

  const dateNoteRepo = new DrizzleDateNoteRepository(db);
  const dateNoteService = new DateNoteService(dateNoteRepo);
  app.use('/api/v1/date-notes', createDateNoteRouter(dateNoteService));

  const attachmentService = new AttachmentService(attachmentRepo, attachmentStorage, journalRepo);
  app.use('/api/v1/attachments', createAttachmentRouter(attachmentService));

  // 导出：GET /api/v1/export 直接返回 zip 附件下载
  const exportService = new ExportService(sqlite, paths, APP_VERSION);
  app.use('/api/v1/export', createExportRouter(exportService));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}