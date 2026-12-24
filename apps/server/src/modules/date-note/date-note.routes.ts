import { Router } from 'express';
import { ok } from '@daylight/contracts';
import { DateStringSchema, DateNoteQuerySchema, UpsertDateNoteRequestSchema } from '@daylight/contracts';
import { parseOrThrow } from '../../shared/errors.js';
import type { DateNoteService } from './date-note.service.js';

// 创建 /api/v1/date-notes 路由：范围列表 + 按日期读取 / 写入（含清空）/ 删除。
export function createDateNoteRouter(service: DateNoteService): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseOrThrow(DateNoteQuerySchema, req.query);
      const notes = await service.findByRange(query.from, query.to);
      res.json(ok(notes));
    } catch (err) {
      next(err);
    }
  });

  router.get('/:date', async (req, res, next) => {
    try {
      const date = parseOrThrow(DateStringSchema, req.params.date);
      const note = await service.getByDate(date);
      res.json(ok(note));
    } catch (err) {
      next(err);
    }
  });

  router.put('/:date', async (req, res, next) => {
    try {
      const date = parseOrThrow(DateStringSchema, req.params.date);
      const input = parseOrThrow(UpsertDateNoteRequestSchema, req.body);
      const note = await service.upsert(date, input.content);
      res.json(ok(note));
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