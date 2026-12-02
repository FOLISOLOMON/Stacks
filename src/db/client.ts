import * as SQLite from 'expo-sqlite';
import { CURRENT_DB_VERSION, MIGRATION_V1_SQL, MIGRATION_V2_SQL } from './schema';

const DB_NAME = 'stackz.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrateIfNeeded(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATION_V1_SQL);
      await db.execAsync('PRAGMA user_version = 1');
    });
  }

  if (currentVersion < 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATION_V2_SQL);
      await db.execAsync(`PRAGMA user_version = ${CURRENT_DB_VERSION}`);
    });
  }
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await migrateIfNeeded(db);
      return db;
    })();
  }
  return dbPromise;
}
