import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { logger } from '../../shared/logger.js';

const migrationsFolder = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../migrations',
);

export function runMigrations(db: BetterSQLite3Database): void {
  const journal = join(migrationsFolder, 'meta', '_journal.json');
  if (!existsSync(journal)) {
    logger.info('migrations_skipped', {
      reason: 'no migration journal found',
      migrationsFolder,
    });
    return;
  }
  migrate(db, { migrationsFolder });
}