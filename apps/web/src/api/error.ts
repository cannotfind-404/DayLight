// 统一的 API 错误类型：携带业务错误码、可读消息与 HTTP 状态码，供调用方区分处理。
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}