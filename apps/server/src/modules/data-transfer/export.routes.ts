import { Router } from 'express';
import type { RequestGate } from '../../app/request-gate.js';
import { logger } from '../../shared/logger.js';
import type { ExportService } from './export.service.js';

// 创建 /api/v1/export 路由：生成数据包后作为附件下载，下载结束即删除临时 zip
export function createExportRouter(service: ExportService, gate: RequestGate): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    // 仅「快照生成」阶段需要与写请求互斥；进入 exporting 前等待在途写排空，
    // 生成完成后立即释放，避免长时间下载期间持续阻断业务写请求。
    let zipFile: string;
    let fileName: string;
    try {
      const release = await gate.acquire('exporting');
      try {
        ({ zipFile, fileName } = await service.export());
      } finally {
        release();
      }
    } catch (err) {
      next(err);
      return;
    }

    // 客户端中断时也要清理；与 download 回调重复删除是安全的（force 幂等）
    res.on('close', () => service.discard(zipFile));

    res.download(zipFile, fileName, (err) => {
      service.discard(zipFile);
      if (!err) return;
      if (res.headersSent) {
        logger.warn('export_download_interrupted', { message: err.message });
        return;
      }
      next(err);
    });
  });

  return router;
}