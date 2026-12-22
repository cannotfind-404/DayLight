import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { schema, type Schema } from './schema/index.js';

export type AppDatabase = BetterSQLite3Database<Schema>;

export interface DbHandle {
  sqlite: InstanceType<typeof Database>;
  db: AppDatabase;
}

export function createDb(databaseFile: string): DbHandle {
  const sqlite = new Database(databaseFile);
  sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}