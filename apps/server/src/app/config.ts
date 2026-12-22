import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export interface AppConfig {
  port: number;
  host: string;
  dataDir: string;
}

function defaultDataDir(): string {
  return fileURLToPath(new URL('../../../../data', import.meta.url));
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.DAYLIGHT_HOST || '127.0.0.1';
  const dataDir = resolve(process.env.DAYLIGHT_DATA_DIR || defaultDataDir());
  return { port, host, dataDir };
}