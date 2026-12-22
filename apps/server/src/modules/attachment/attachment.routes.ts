import { Router } from 'express';
import multer, { MulterError } from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { ok } from '@daylight/contracts';
import { CreateAttachmentRequestSchema, IdSchema } from '@daylight/contracts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_FILE_SIZE,
  type AllowedImageMimeType,
} from '../../infrastructure/storage/file-storage.js';
import { parseOrThrow, ValidationError } from '../../shared/errors.js';
import type { AttachmentService } from './attachment.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype as AllowedImageMimeType)) {
      cb(null, true);
    } else {
      cb(new ValidationError(`unsupported file type: ${file.mimetype}`));
    }
  },
});

function singleFile(field: string) {
  const handler = upload.single(field);
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, (err) => {
      if (err) {
        if (err instanceof MulterError) {
          return next(new ValidationError(`upload failed: ${err.code}`));
        }
        return next(err);
      }
      next();
    });
  };
}

export function createAttachmentRouter(service: AttachmentService): Router {
  const router = Router();

  router.post('/', singleFile('file'), async (req, res, next) => {
    try {
      const { journalId } = parseOrThrow(CreateAttachmentRequestSchema, req.body);
      if (!req.file) {
        throw new ValidationError('no file provided');
      }
      const attachment = await service.upload({
        journalId,
        data: req.file.buffer,
        mimeType: req.file.mimetype,
      });
      res.status(201).json(ok(attachment));
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const id = parseOrThrow(IdSchema, req.params.id);
      const { data, mimeType } = await service.read(id);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(data.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(data);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const id = parseOrThrow(IdSchema, req.params.id);
      await service.delete(id);
      res.json(ok({ deleted: true }));
    } catch (err) {
      next(err);
    }
  });

  return router;
}