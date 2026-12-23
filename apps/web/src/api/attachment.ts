// 附件 API：图片上传走 multipart/form-data（不能用统一 JSON 客户端），读取直接 <img src>。
import { request } from './client';
import { ApiError } from './error';
import type { ApiResponse, Attachment } from '@daylight/contracts';

const BASE = '/api/v1';

// 上传一张图片到指定日记；失败抛 ApiError（含后端业务错误码，如文件过大、类型不支持）。
export async function uploadAttachment(journalId: string, file: File): Promise<Attachment> {
  const fd = new FormData();
  fd.append('journalId', journalId);
  fd.append('file', file);

  let res: Response;
  try {
    res = await fetch(`${BASE}/attachments`, { method: 'POST', body: fd });
  } catch (e) {
    throw new ApiError(
      'NETWORK_ERROR',
      e instanceof Error ? e.message : '网络请求失败',
      0,
    );
  }

  let payload: ApiResponse<Attachment>;
  try {
    payload = (await res.json()) as ApiResponse<Attachment>;
  } catch {
    throw new ApiError('INVALID_RESPONSE', '响应解析失败', res.status);
  }

  if (!res.ok || !payload.success) {
    const code = 'error' in payload ? payload.error.code : `HTTP_${res.status}`;
    const message =
      'error' in payload ? payload.error.message : `请求失败 (${res.status})`;
    throw new ApiError(code, message, res.status);
  }
  return payload.data;
}

// 删除附件记录（后端负责清理对应文件）。
export function deleteAttachment(id: string): Promise<void> {
  return request(`/attachments/${id}`, { method: 'DELETE' });
}

// 附件读取 URL：后端直接返回二进制流，<img :src> 直接绑定即可。
export function attachmentUrl(id: string): string {
  return `${BASE}/attachments/${id}`;
}