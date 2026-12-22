import { Router } from 'express';
import { ok } from '@daylight/contracts';
import {
  DateStringSchema,
  DateMarkerQuerySchema,
  UpsertDateMarkerRequestSchema,
} from '@daylight/contracts';
import { parseOrThrow } from '../../shared/errors.js';
import type { DateMarkerService } from './date-marker.service.js';

export function createDateMarkerRouter(service: DateMarkerService): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseOrThrow(DateMarkerQuerySchema, req.query);
      const markers = await service.findByRange(query.from, query.to);
      res.json(ok(markers));
    } catch (err) {
      next(err);
    }
  });

  router.put('/:date', async (req, res, next) => {
    try {
      const date = parseOrThrow(DateStringSchema, req.params.date);
      const input = parseOrThrow(UpsertDateMarkerRequestSchema, req.body);
      const marker = await service.upsert(date, input.color);
      res.json(ok(marker));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:date', async (req, res, next) => {
    try {
      const date = parseOrThrow(DateStringSchema, req.params.date);
      await service.deleteByDate(date);
      res.json(ok({ deleted: true }));
    } catch (err) {
      next(err);
    }
  });

  return router;
}