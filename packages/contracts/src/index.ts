// 前后端共享的 API 类型、Schema 与错误码定义。
// v0.1 具体的请求/响应类型与 Zod Schema 将在阶段 D1 填充。

export const CONTRACTS_VERSION = '0.1.0';

export interface ApiResult<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}