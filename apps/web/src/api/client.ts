// HTTP 客户端：统一封装 fetch，自动解包 ApiResponse<T>，失败或网络异常时抛出 ApiError。
import type { ApiResponse } from '@daylight/contracts';
import { ApiError } from '@/api/error';

// API 基础前缀：vite dev 代理 /api 到后端，生产环境同源部署。
const BASE = '/api/v1';

// 构建请求配置：仅在携带 body 时设置 JSON 头并序列化。
function buildInit(init?: RequestInit, body?: unknown): RequestInit {
  const headers = new Headers(init?.headers);
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  return { ...init, headers, body: body === undefined ? init?.body : JSON.stringify(body) };
}

// 将非 2xx 响应转为 ApiError：优先读取统一错误体，解析失败时回退到 HTTP 状态码。
async function toApiError(res: Response): Promise<ApiError> {
  let payload: ApiResponse<unknown> | null = null;
  try {
    payload = (await res.json()) as ApiResponse<unknown>;
  } catch {
    payload = null;
  }
  if (payload && !payload.success) {
    return new ApiError(payload.error.code, payload.error.message, res.status);
  }
  return new ApiError(`HTTP_${res.status}`, `请求失败 (${res.status})`, res.status);
}

// 核心请求：解包统一响应包装，success 为 false 或 HTTP 非 2xx 均抛 ApiError。
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, init);
  } catch (e) {
    throw new ApiError(
      'NETWORK_ERROR',
      e instanceof Error ? e.message : '网络请求失败',
      0,
    );
  }

  if (!res.ok) {
    throw await toApiError(res);
  }

  let payload: ApiResponse<T>;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError('INVALID_RESPONSE', '响应解析失败', res.status);
  }

  if (!payload.success) {
    throw new ApiError(payload.error.code, payload.error.message, res.status);
  }
  return payload.data;
}

// 原始请求：返回未解包的 Response，供导出下载、multipart 上传等非 JSON 场景使用；
// HTTP 非 2xx 时仍按统一错误格式抛出 ApiError，调用方无需自行判断状态码。
async function requestRaw(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(BASE + path, init);
  } catch (e) {
    throw new ApiError(
      'NETWORK_ERROR',
      e instanceof Error ? e.message : '网络请求失败',
      0,
    );
  }

  if (!res.ok) {
    throw await toApiError(res);
  }
  return res;
}

// 便捷方法集合，业务模块统一通过 http 调用后端。
export const http = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, buildInit({ method: 'POST' }, body)),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, buildInit({ method: 'PUT' }, body)),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, buildInit({ method: 'PATCH' }, body)),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export { request, requestRaw, ApiError };