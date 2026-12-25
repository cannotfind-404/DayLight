import { loadConfig } from './app/config.js';
import { resolvePaths } from './app/paths.js';
import { createApp } from './app/index.js';
import { createDb } from './infrastructure/database/client.js';
import { DatabaseProvider } from './infrastructure/database/provider.js';
import { runMigrations } from './infrastructure/database/migrate.js';
import { recoverIfNeeded } from './infrastructure/backup/recover.js';
import { logger } from './shared/logger.js';
import { CONTRACTS_VERSION } from '@daylight/contracts';

const config = loadConfig();
const paths = resolvePaths(config);

// 启动期必须先完成中断恢复，再打开数据库：标记存在说明上次导入未提交，
// 此时正式库可能是半替换状态，直接打开会读到错误数据。
// 恢复失败则拒绝启动业务服务，绝不在数据状态不确定时继续运行（安全条件 1）。
try {
  recoverIfNeeded(paths);
} catch (err) {
  logger.error('import_recovery_failed', { message: (err as Error)?.message });
  process.exit(1);
}

const { sqlite, db } = createDb(paths.databaseFile);
runMigrations(db);

const provider = new DatabaseProvider({ sqlite, db });
const app = createApp(provider, paths);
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
  provider.close();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));