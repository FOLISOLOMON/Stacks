import * as SQLite from 'expo-sqlite';
import {
  CURRENT_DB_VERSION,
  MIGRATION_V1_SQL,
  MIGRATION_V2_SQL,
  MIGRATION_V3_SQL,
  MIGRATION_V4_SQL,
} from './schema';

const DB_NAME = 'stackz.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let txChain: Promise<void> = Promise.resolve();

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
      await db.execAsync('PRAGMA user_version = 2');
    });
  }

  if (currentVersion < 3) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATION_V3_SQL);
      await db.execAsync('PRAGMA user_version = 3');
    });
  }

  if (currentVersion < 4) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATION_V4_SQL);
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

/**
 * Serialize SQLite write transactions on the shared expo-sqlite connection so
 * concurrent calls (e.g. startup sync + focus refresh) never trigger
 * "cannot start a transaction within a transaction".
 */
export function runInTransaction<T>(
  fn: (db: SQLite.SQLiteDatabase) => Promise<T>
): Promise<T> {
  const next = txChain.then(async () => {
    const db = await getDb();
    let result!: T;
    await db.withTransactionAsync(async () => {
      result = await fn(db);
    });
    return result;
  });

  txChain = next.then(
    () => undefined,
    () => undefined
  );

  return next;
}
