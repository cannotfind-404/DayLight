import { Router } from 'express';
import { logger } from '../../shared/logger.js';
import type { ExportService } from './export.service.js';

// 创建 /api/v1/export 路由：生成数据包后作为附件下载，下载结束即删除临时 zip
export function createExportRouter(service: ExportService): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const result = await service.export();

      // 客户端中断时也要清理；与 download 回调重复删除是安全的（force 幂等）
      res.on('close', () => service.discard(result.zipFile));

      res.download(result.zipFile, result.fileName, (err) => {
        service.discard(result.zipFile);
        if (!err) return;
        if (res.headersSent) {
          logger.warn('export_download_interrupted', { message: err.message });
          return;
        }
        next(err);
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}