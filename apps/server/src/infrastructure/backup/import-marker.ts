// 导入状态标记：标记文件存在即代表有未完成的导入，启动时据此回滚。
// 设计约束（对应 PLAN_v0.2 §9.3）：
// 1. 标记写在自动备份之后：只有备份已就绪，回滚才有可用的还原源；
// 2. 标记删除是导入的唯一提交点：删除之前任何中断都视为未完成导入；
// 3. 写入必须原子（先写临时文件再 rename），避免启动时读到半个 JSON。
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { StorageError } from '../../shared/errors.js';

export interface ImportMarker {
  // 本次导入对应的自动备份目录，回滚与中断恢复的唯一还原源
  backupDir: string;
  // 标记写入时刻（ISO 字符串），便于排查中断导入
  startedAt: string;
}

// 原子写标记：先写临时文件再 rename，失败时清理临时文件且不留下半个标记
export function writeImportMarker(markerFile: string, marker: ImportMarker): void {
  mkdirSync(dirname(markerFile), { recursive: true });
  const temp = `${markerFile}.tmp-${randomUUID()}`;
  try {
    writeFileSync(temp, `${JSON.stringify(marker, null, 2)}\n`, 'utf8');
    renameSync(temp, markerFile);
  } catch (err) {
    rmSync(temp, { force: true });
    throw new StorageError(`failed to write import marker: ${(err as Error).message}`);
  }
}

// 读取标记：不存在返回 null；内容损坏抛 StorageError（不静默当作无标记，避免跳过回滚）
export function readImportMarker(markerFile: string): ImportMarker | null {
  if (!existsSync(markerFile)) return null;
  try {
    const parsed = JSON.parse(readFileSync(markerFile, 'utf8')) as Partial<ImportMarker>;
    if (typeof parsed.backupDir !== 'string' || typeof parsed.startedAt !== 'string') {
      throw new StorageError('import marker is corrupted');
    }
    return { backupDir: parsed.backupDir, startedAt: parsed.startedAt };
  } catch (err) {
    if (err instanceof StorageError) throw err;
    throw new StorageError(`failed to read import marker: ${(err as Error).message}`);
  }
}

// 删除标记：导入的唯一提交点，必须在全部步骤（含附件应用与孤儿清理）完成后才调用
export function deleteImportMarker(markerFile: string): void {
  rmSync(markerFile, { force: true });
}