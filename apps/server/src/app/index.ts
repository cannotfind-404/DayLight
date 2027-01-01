import express from 'express';
import { ok } from '@daylight/contracts';
import { requestId, requestLogger, notFound, errorHandler, createGateMiddleware } from './middleware.js';
import { RequestGate } from './request-gate.js';
import type { DatabaseProvider } from '../infrastructure/database/provider.js';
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
import { DrizzleDateUnderlineMarkerRepository } from '../modules/date-underline-marker/drizzle-date-underline-marker.repository.js';
import { DateUnderlineMarkerService } from '../modules/date-underline-marker/date-underline-marker.service.js';
import { createDateUnderlineMarkerRouter } from '../modules/date-underline-marker/date-underline-marker.routes.js';
import { LocalFileStorage } from '../infrastructure/storage/local-file-storage.js';
import { DrizzleJournalAttachmentRepository } from '../modules/attachment/drizzle-attachment.repository.js';
import { AttachmentService } from '../modules/attachment/attachment.service.js';
import { createAttachmentRouter } from '../modules/attachment/attachment.routes.js';
import { ExportService } from '../modules/data-transfer/export.service.js';
import { createExportRouter } from '../modules/data-transfer/export.routes.js';
import { ImportService } from '../modules/data-transfer/import.service.js';
import { createImportRouter } from '../modules/data-transfer/import.routes.js';
import { APP_VERSION } from './version.js';
import type { DataPaths } from './paths.js';

// 创建 Express 应用；provider 统一管理当前数据库连接（导入换库后 Repository/Service 自动使用新连接），
// paths 提供数据目录（系统信息展示、附件读写、导出打包）
export function createApp(provider: DatabaseProvider, paths: DataPaths) {
  const app = express();
  const gate = new RequestGate();
  const { attachmentsDir, dataDir } = paths;

  app.use(express.json());
  app.use(requestId);
  app.use(requestLogger);

  // 健康检查 / 系统信息：始终可用（不属于业务数据请求，导入阻断期间仍可探活）
  app.get('/api/v1/health', (_req, res) => {
    res.json(ok({ status: 'ok' }));
  });

  // 系统信息：供前端 Settings 占位页展示应用名、版本与数据目录路径
  app.get('/api/v1/system/info', (_req, res) => {
    res.json(ok({ appName: 'Daylight', version: APP_VERSION, dataDir }));
  });

  // 导出 / 导入：挂在门禁之外，自身请求不计入等待排空；通过 gate 与业务请求互斥
  const exportService = new ExportService(provider, paths, APP_VERSION);
  app.use('/api/v1/export', createExportRouter(exportService, gate));

  // 导入：同样挂在门禁之外（上传与校验不占用等待排空），内部仅在备份+换库+重装配阶段持有 importing 互斥窗
  const importService = new ImportService(provider, paths);
  app.use('/api/v1/import', createImportRouter(importService, gate));

  // 请求门禁：导入/导出维护期间阻断业务请求（写请求在导出期间、全部请求在导入期间返回 503）
  app.use(createGateMiddleware(gate));

  const journalRepo = new DrizzleJournalRepository(provider);
  const attachmentRepo = new DrizzleJournalAttachmentRepository(provider);
  const attachmentStorage = new LocalFileStorage(attachmentsDir);
  const journalService = new JournalService(journalRepo, attachmentRepo, attachmentStorage);
  app.use('/api/v1/journals', createJournalRouter(journalService));
  app.use('/api/v1/recycle-bin', createRecycleBinRouter(journalService));

  const dateMarkerRepo = new DrizzleDateMarkerRepository(provider);
  const dateMarkerService = new DateMarkerService(dateMarkerRepo);
  app.use('/api/v1/date-markers', createDateMarkerRouter(dateMarkerService));

  const dateNoteRepo = new DrizzleDateNoteRepository(provider);
  const dateNoteService = new DateNoteService(dateNoteRepo);
  app.use('/api/v1/date-notes', createDateNoteRouter(dateNoteService));

  const dateUnderlineMarkerRepo = new DrizzleDateUnderlineMarkerRepository(provider);
  const dateUnderlineMarkerService = new DateUnderlineMarkerService(dateUnderlineMarkerRepo);
  app.use(
    '/api/v1/date-underline-markers',
    createDateUnderlineMarkerRouter(dateUnderlineMarkerService),
  );

  const attachmentService = new AttachmentService(attachmentRepo, attachmentStorage, journalRepo);
  app.use('/api/v1/attachments', createAttachmentRouter(attachmentService));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}