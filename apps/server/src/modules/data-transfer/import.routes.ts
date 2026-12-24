// 导入路由：接收上传的数据包并执行导入。
// 上传接收本身不占用 importing 互斥窗（决策 4），互斥窗由 ImportService 在备份阶段自行申请。
import { Router } from 'express';
import multer, { MulterError } from 'multer';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { ok } from '@daylight/contracts';
import type { RequestGate } from '../../app/request-gate.js';
import { ValidationError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { MAX_IMPORT_PACKAGE_SIZE, type ImportService } from './import.service.js';

function uploadMiddleware(service: ImportService, maxUploadSize: number) {
  const handler = multer({
    storage: multer.diskStorage({
      destination: service.uploadDir,
      filename: (_req, _file, cb) => cb(null, `upload-${randomUUID()}.zip`),
    }),
    // 上传上限与 PLAN 确认的 500MB 一致，与服务导出同一常量
    limits: { fileSize: maxUploadSize, files: 1 },
  }).single('file');

  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, (err) => {
      if (err) {
        if (err instanceof MulterError) {
          next(new ValidationError(`upload failed: ${err.code}`));
          return;
        }
        next(err);
        return;
      }
      next();
    });
  };
}

// 路由可注入的配置：上传上限默认与生产常量一致，测试注入更小的值以验证限额行为
export interface ImportRouterOptions {
  maxUploadSize?: number;
}

// 创建 /api/v1/import 路由
export function createImportRouter(
  service: ImportService,
  gate: RequestGate,
  options: ImportRouterOptions = {},
): Router {
  const router = Router();
  const upload = uploadMiddleware(service, options.maxUploadSize ?? MAX_IMPORT_PACKAGE_SIZE);

  router.post('/', upload, async (req, res, next) => {
    const zipFile = req.file?.path;
    if (!zipFile) {
      next(new ValidationError('no file provided'));
      return;
    }
    try {
      const result = await service.import(zipFile, gate);
      res.json(ok(result));
    } catch (err) {
      next(err);
    } finally {
      // 上传文件清理失败不影响导入结果，仅记录
      try {
        rmSync(zipFile, { force: true });
      } catch (err) {
        logger.warn('import_upload_cleanup_failed', {
          zipFile,
          message: (err as Error)?.message,
        });
      }
    }
  });

  return router;
}