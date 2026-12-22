import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';

export interface DbHandle {
  sqlite: InstanceType<typeof Database>;
  db: BetterSQLite3Database;
}

export function createDb(databaseFile: string): DbHandle {
  const sqlite = new Database(databaseFile);
  sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite);
  return { sqlite, db };
}