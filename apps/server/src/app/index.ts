import express from 'express';
import { ok } from '@daylight/contracts';
import type { AppDatabase } from '../infrastructure/database/client.js';
import { requestId, requestLogger, notFound, errorHandler } from './middleware.js';
import { DrizzleJournalRepository } from '../modules/journal/drizzle-journal.repository.js';
import { JournalService } from '../modules/journal/journal.service.js';
import { createJournalRouter } from '../modules/journal/journal.routes.js';
import { DrizzleDateMarkerRepository } from '../modules/date-marker/drizzle-date-marker.repository.js';
import { DateMarkerService } from '../modules/date-marker/date-marker.service.js';
import { createDateMarkerRouter } from '../modules/date-marker/date-marker.routes.js';

export function createApp(db: AppDatabase) {
  const app = express();

  app.use(express.json());
  app.use(requestId);
  app.use(requestLogger);

  app.get('/api/v1/health', (_req, res) => {
    res.json(ok({ status: 'ok' }));
  });

  const journalRepo = new DrizzleJournalRepository(db);
  const journalService = new JournalService(journalRepo);
  app.use('/api/v1/journals', createJournalRouter(journalService));

  const dateMarkerRepo = new DrizzleDateMarkerRepository(db);
  const dateMarkerService = new DateMarkerService(dateMarkerRepo);
  app.use('/api/v1/date-markers', createDateMarkerRouter(dateMarkerService));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}