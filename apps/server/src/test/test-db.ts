import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import type { AppDatabase } from '../infrastructure/database/client.js';
import { DatabaseProvider } from '../infrastructure/database/provider.js';
import { runMigrations } from '../infrastructure/database/migrate.js';
import { schema } from '../infrastructure/database/schema/index.js';

const TABLES = [
  'journal_attachment',
  'journal',
  'date_marker',
  'date_note',
  'date_underline_marker',
] as const;

export class TestDatabase {
  readonly sqlite: Database.Database;
  readonly db: AppDatabase;
  readonly provider: DatabaseProvider;

  constructor() {
    this.sqlite = new Database(':memory:');
    this.db = drizzle(this.sqlite, { schema }) as AppDatabase;
    this.provider = new DatabaseProvider({ sqlite: this.sqlite, db: this.db });
    runMigrations(this.db);
    const tables = this.sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'",
      )
      .all() as { name: string }[];
    if (tables.length === 0) {
      throw new Error('migrations did not create tables in test db');
    }
  }

  reset(): void {
    for (const table of TABLES) {
      this.sqlite.prepare(`DELETE FROM ${table}`).run();
    }
  }

  close(): void {
    this.sqlite.close();
  }
}

export function createTestDb(): {
  db: AppDatabase;
  sqlite: Database.Database;
  provider: DatabaseProvider;
  close: () => void;
} {
  const tdb = new TestDatabase();
  return {
    db: tdb.db,
    sqlite: tdb.sqlite,
    provider: tdb.provider,
    close: () => tdb.close(),
  };
}