import { loadConfig } from './app/config.js';
import { resolvePaths } from './app/paths.js';
import { createApp } from './app/index.js';
import { createDb } from './infrastructure/database/client.js';
import { runMigrations } from './infrastructure/database/migrate.js';
import { logger } from './shared/logger.js';
import { CONTRACTS_VERSION } from '@daylight/contracts';

const config = loadConfig();
const paths = resolvePaths(config);

const { sqlite, db } = createDb(paths.databaseFile);
runMigrations(db);

const app = createApp(db, paths.attachmentsDir, paths.dataDir);
app.listen(config.port, config.host, () => {
  logger.info('server_started', {
    host: config.host,
    port: config.port,
    dataDir: paths.dataDir,
    contracts: CONTRACTS_VERSION,
  });
});

function shutdown(signal: string): void {
  logger.info('server_shutting_down', { signal });
  sqlite.close();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));