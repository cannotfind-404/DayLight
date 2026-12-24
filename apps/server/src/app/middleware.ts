import { randomUUID } from 'node:crypto';
import type {
  Request,
  Response,
  NextFunction,
  ErrorRequestHandler,
} from 'express';
import { fail, ErrorCode } from '@daylight/contracts';
import { isAppError, InternalError } from '../shared/errors.js';
import { logger } from '../shared/logger.js';
import type { RequestGate } from './request-gate.js';

declare module 'express-serve-static-core' {
  interface Request {
    id: string;
  }
}

export function requestId(req: Request, _res: Response, next: NextFunction): void {
  req.id = (req.header('x-request-id') as string) || randomUUID();
  next();
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('request', {
      requestId: req.id,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - start,
    });
  });
  next();
}

export function createGateMiddleware(gate: RequestGate) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (gate.isBlocked(req.method)) {
      res
        .status(503)
        .json(fail(ErrorCode.SERVICE_UNAVAILABLE, 'service temporarily unavailable during data maintenance'));
      return;
    }
    // finish / close 任一触发即扣减；begin 返回幂等释放函数，二者都触发也只扣减一次
    const release = gate.begin(req.method);
    res.once('finish', release);
    res.once('close', release);
    next();
  };
}

export function notFound(req: Request, res: Response): void {
  res.status(404).json(fail('NOT_FOUND', `Not found: ${req.method} ${req.path}`));
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const appError = isAppError(err) ? err : new InternalError('Internal server error');
  if (isAppError(err)) {
    logger.warn('app_error', {
      requestId: req.id,
      code: appError.code,
      message: appError.message,
    });
  } else {
    logger.error('unhandled_error', {
      requestId: req.id,
      name: err?.name,
      message: err?.message,
      stack: err?.stack,
    });
  }
  res.status(appError.status).json(fail(appError.code, appError.message));
};