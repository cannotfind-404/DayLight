import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { AppConfig } from './config.js';

export interface DataPaths {
  dataDir: string;
  databaseDir: string;
  databaseFile: string;
  attachmentsDir: string;
  logsDir: string;
  // 导入前自动备份目录：backups/{时间戳}/，导入与中断恢复共用
  backupsDir: string;
}

export function resolvePaths(config: AppConfig): DataPaths {
  const dataDir = config.dataDir;
  const paths: DataPaths = {
    dataDir,
    databaseDir: join(dataDir, 'database'),
    databaseFile: join(dataDir, 'database', 'daylight.db'),
    attachmentsDir: join(dataDir, 'attachments'),
    logsDir: join(dataDir, 'logs'),
    backupsDir: join(dataDir, 'backups'),
  };
  const eagerDirs = [
    paths.dataDir,
    paths.databaseDir,
    paths.attachmentsDir,
    paths.logsDir,
    paths.backupsDir,
  ];
  for (const dir of eagerDirs) {
    mkdirSync(dir, { recursive: true });
  }
  return paths;
}