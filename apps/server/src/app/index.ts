import express from 'express';
import { ok } from '@daylight/contracts';
import { requestId, requestLogger, notFound, errorHandler } from './middleware.js';

export function createApp() {
  const app = express();

  app.use(express.json());
  app.use(requestId);
  app.use(requestLogger);

  app.get('/api/v1/health', (_req, res) => {
    res.json(ok({ status: 'ok' }));
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}