import { Router } from 'express';
import { ok, IdSchema } from '@daylight/contracts';
import { parseOrThrow } from '../../shared/errors.js';
import type { JournalService } from './journal.service.js';

export function createRecycleBinRouter(service: JournalService): Router {
  const router = Router();

  router.get('/journals', async (_req, res, next) => {
    try {
      const items = await service.listRecycleBin();
      res.json(ok(items));
    } catch (err) {
      next(err);
    }
  });

  router.post('/journals/:id/restore', async (req, res, next) => {
    try {
      const id = parseOrThrow(IdSchema, req.params.id);
      const journal = await service.restore(id);
      res.json(ok(journal));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/journals/:id', async (req, res, next) => {
    try {
      const id = parseOrThrow(IdSchema, req.params.id);
      await service.hardDelete(id);
      res.json(ok({ deleted: true }));
    } catch (err) {
      next(err);
    }
  });

  return router;
}