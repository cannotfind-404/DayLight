// 系统信息与数据管理 API：系统信息供设置页展示应用名/版本/数据目录，
// 导出下载与导入上传供「数据管理」卡片使用。
import { http, requestRaw } from './client';
import type { ApiResponse, ImportResult, SystemInfo } from '@daylight/contracts';
import { ApiError } from '@/api/error';

// 获取应用系统信息（v0.1 不含鉴权，本机单用户）。
export function getSystemInfo(): Promise<SystemInfo> {
  return http.get<SystemInfo>('/system/info');
}

// 导出数据包：取回二进制内容与服务端建议的文件名，由视图负责触发浏览器下载。
// 走 requestRaw 而非 http.get，是因为导出响应是 zip 流而不是 JSON 包装体。
export async function downloadExport(): Promise<{ blob: Blob; fileName: string }> {
  const res = await requestRaw('/export');
  const blob = await res.blob();
  const fileName = parseFileName(res.headers.get('content-disposition'));
  return { blob, fileName: fileName ?? 'daylight-export.zip' };
}

// 导入数据包：以 multipart 上传 zip（字段名 file），返回后端导入结果。
// 不设置 Content-Type，交由浏览器自动生成含 boundary 的 multipart 头。
export async function uploadImport(file: File): Promise<ImportResult> {
  const form = new FormData();
  form.append('file', file);
  const res = await requestRaw('/import', { method: 'POST', body: form });

  let payload: ApiResponse<ImportResult>;
  try {
    payload = (await res.json()) as ApiResponse<ImportResult>;
  } catch {
    throw new ApiError('INVALID_RESPONSE', '响应解析失败', res.status);
  }
  if (!payload.success) {
    throw new ApiError(payload.error.code, payload.error.message, res.status);
  }
  return payload.data;
}

// 从 Content-Disposition 解析文件名：优先 RFC 5987 的 filename*，回退普通 filename。
function parseFileName(header: string | null): string | null {
  if (!header) return null;
  const extended = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (extended) {
    try {
      return decodeURIComponent(extended[1]);
    } catch {
      return null;
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1] : null;
}