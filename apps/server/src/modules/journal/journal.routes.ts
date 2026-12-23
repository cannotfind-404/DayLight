import { Router } from 'express';
import { ok } from '@daylight/contracts';
import {
  CreateJournalRequestSchema,
  UpdateJournalRequestSchema,
  DateStringSchema,
  IdSchema,
  JournalDatesQuerySchema,
} from '@daylight/contracts';
import { parseOrThrow } from '../../shared/errors.js';
import type { JournalService } from './journal.service.js';

export function createJournalRouter(service: JournalService): Router {
  const router = Router();

  router.get('/dates', async (req, res, next) => {
    try {
      const query = parseOrThrow(JournalDatesQuerySchema, req.query);
      const dates = await service.listExistingDates(query.from, query.to);
      res.json(ok(dates));
    } catch (err) {
      next(err);
    }
  });

  router.get('/:date', async (req, res, next) => {
    try {
      const date = parseOrThrow(DateStringSchema, req.params.date);
      const journal = await service.getByDate(date);
      res.json(ok(journal));
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const input = parseOrThrow(CreateJournalRequestSchema, req.body);
      const journal = await service.create(input);
      res.status(201).json(ok(journal));
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const id = parseOrThrow(IdSchema, req.params.id);
      const input = parseOrThrow(UpdateJournalRequestSchema, req.body);
      const journal = await service.update(id, input);
      res.json(ok(journal));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const id = parseOrThrow(IdSchema, req.params.id);
      await service.softDelete(id);
      res.json(ok({ deleted: true }));
    } catch (err) {
      next(err);
    }
  });

  return router;
}