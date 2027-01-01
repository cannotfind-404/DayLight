import { Router } from 'express';
import {
  DateStringSchema,
  DateUnderlineMarkerQuerySchema,
  UpsertDateUnderlineMarkerRequestSchema,
  ok,
} from '@daylight/contracts';
import { parseOrThrow } from '../../shared/errors.js';
import type { DateUnderlineMarkerService } from './date-underline-marker.service.js';

// 创建 /api/v1/date-underline-markers 路由：范围列表 + 按日期设置（color: null 即清空）/ 删除。
// 日期格式与颜色取值由契约 Schema 在入口处校验，非法输入统一转为 VALIDATION_ERROR（400）。
export function createDateUnderlineMarkerRouter(service: DateUnderlineMarkerService): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseOrThrow(DateUnderlineMarkerQuerySchema, req.query);
      const markers = await service.findByRange(query.from, query.to);
      res.json(ok(markers));
    } catch (err) {
      next(err);
    }
  });

  router.put('/:date', async (req, res, next) => {
    try {
      const date = parseOrThrow(DateStringSchema, req.params.date);
      const input = parseOrThrow(UpsertDateUnderlineMarkerRequestSchema, req.body);
      const marker = await service.setByDate(date, input.color);
      res.json(ok(marker));
    } catch (err) {
      next(err);
    }
  });

  // 幂等删除：与该日期 PUT { color: null } 结果一致，因此无横线时同样返回成功而非 404。
  router.delete('/:date', async (req, res, next) => {
    try {
      const date = parseOrThrow(DateStringSchema, req.params.date);
      await service.clearByDate(date);
      res.json(ok({ deleted: true }));
    } catch (err) {
      next(err);
    }
  });

  return router;
}