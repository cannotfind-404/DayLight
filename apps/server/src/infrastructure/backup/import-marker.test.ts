// 导入标记的单元测试：标记是「有未完成导入」的唯一信号，
// 因此三条性质必须成立：写入原子（不留半个 JSON）、损坏必须报错（不静默跳过回滚）、删除幂等。
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StorageError } from '../../shared/errors.js';
import {
  deleteImportMarker,
  readImportMarker,
  writeImportMarker,
  type ImportMarker,
} from './import-marker.js';

describe('import marker', () => {
  let rootDir: string;
  let markerFile: string;

  beforeEach(() => {
    rootDir = join(tmpdir(), `daylight-marker-test-${randomUUID()}`);
    // 目录刻意不创建：写入必须自己保证父目录存在（首次导入时 imports/ 可能尚未建立）
    markerFile = join(rootDir, 'imports', 'import.marker');
  });

  afterEach(() => {
    rmSync(rootDir, { recursive: true, force: true });
  });

  function marker(): ImportMarker {
    return {
      backupDir: join(rootDir, 'backups', '2026-01-01T00-00-00-000Z'),
      startedAt: '2026-01-01T00:00:00.000Z',
    };
  }

  it('M01 round-trips a marker and leaves no temporary file behind', () => {
    const written = marker();

    writeImportMarker(markerFile, written);

    expect(readImportMarker(markerFile)).toEqual(written);
    // 原子写的临时文件必须已被 rename 消耗掉，否则启动扫描会看到脏文件
    expect(readdirSync(join(rootDir, 'imports'))).toEqual(['import.marker']);
    expect(JSON.parse(readFileSync(markerFile, 'utf8'))).toEqual(written);
  });

  it('M02 returns null when the marker does not exist', () => {
    expect(readImportMarker(markerFile)).toBeNull();
    // 标记所在目录都不存在时同样返回 null，不得抛错
    expect(readImportMarker(join(rootDir, 'no-such-dir', 'import.marker'))).toBeNull();
  });

  it('M03 reports a corrupted marker instead of silently treating it as absent', () => {
    mkdirSync(join(rootDir, 'imports'), { recursive: true });

    // 非法 JSON：中断可能发生在写入途中，但原子写保证真实场景下不会出现，这里模拟磁盘损坏
    writeFileSync(markerFile, '{"backupDir":', 'utf8');
    expect(() => readImportMarker(markerFile)).toThrow(StorageError);
    expect(() => readImportMarker(markerFile)).toThrow(/failed to read import marker/);
  });

  it('M04 rejects a marker with missing or wrongly typed fields', () => {
    mkdirSync(join(rootDir, 'imports'), { recursive: true });

    for (const content of [
      '{}',
      JSON.stringify({ backupDir: 'only-backup' }),
      JSON.stringify({ backupDir: 1, startedAt: 2 }),
      JSON.stringify({ backupDir: '', startedAt: null }),
    ]) {
      writeFileSync(markerFile, content, 'utf8');
      expect(() => readImportMarker(markerFile)).toThrow(/import marker is corrupted/);
    }
  });

  it('M05 overwrites an existing marker so a retried import points at the newest backup', () => {
    const first = marker();
    const second: ImportMarker = {
      backupDir: join(rootDir, 'backups', '2026-02-02T00-00-00-000Z'),
      startedAt: '2026-02-02T00:00:00.000Z',
    };

    writeImportMarker(markerFile, first);
    writeImportMarker(markerFile, second);

    expect(readImportMarker(markerFile)).toEqual(second);
    // 覆盖写同样不能残留临时文件
    expect(readdirSync(join(rootDir, 'imports'))).toEqual(['import.marker']);
  });

  it('M06 deletes the marker idempotently', () => {
    writeImportMarker(markerFile, marker());

    deleteImportMarker(markerFile);

    expect(existsSync(markerFile)).toBe(false);
    expect(readImportMarker(markerFile)).toBeNull();
    // 重复删除必须安全：启动恢复流程可能在标记已被清理后再调一次
    expect(() => deleteImportMarker(markerFile)).not.toThrow();
  });
});