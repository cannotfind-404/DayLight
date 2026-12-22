export { z } from 'zod';

export const CONTRACTS_VERSION = '0.1.0';

export type { ApiResponse, ApiSuccess, ApiFailure } from './api.js';
export { ok, fail } from './api.js';

export { ErrorCode } from './error-codes.js';
export type { ErrorCode as ErrorCodeType } from './error-codes.js';

export { DateStringSchema } from './date.js';
export type { DateString } from './date.js';