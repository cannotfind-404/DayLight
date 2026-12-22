import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { AppConfig } from './config.js';

export interface DataPaths {
  dataDir: string;
  databaseDir: string;
  databaseFile: string;
  attachmentsDir: string;
  logsDir: string;
}

export function resolvePaths(config: AppConfig): DataPaths {
  const dataDir = config.dataDir;
  const paths: DataPaths = {
    dataDir,
    databaseDir: join(dataDir, 'database'),
    databaseFile: join(dataDir, 'database', 'daylight.db'),
    attachmentsDir: join(dataDir, 'attachments'),
    logsDir: join(dataDir, 'logs'),
  };
  for (const dir of [paths.dataDir, paths.databaseDir, paths.attachmentsDir, paths.logsDir]) {
    mkdirSync(dir, { recursive: true });
  }
  return paths;
}