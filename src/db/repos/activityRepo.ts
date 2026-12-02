import type * as SQLite from 'expo-sqlite';
import type { ActivityRecord, ActivityType } from '../../domain';
import { getDb } from '../client';
import { generateId } from '../id';

export interface LogActivityInput {
  type: ActivityType;
  refType: 'plan' | 'goal' | 'cycle';
  refId: string;
  refName: string;
  amountPesewas?: number | null;
  message: string;
  at?: string;
}

export async function insertActivity(
  db: SQLite.SQLiteDatabase,
  input: LogActivityInput
): Promise<ActivityRecord> {
  const now = input.at ?? new Date().toISOString();
  const id = generateId();
  await db.runAsync(
    `INSERT INTO activity (id, type, ref_type, ref_id, ref_name, amount_pesewas, message, at, created_at, updated_at, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      id,
      input.type,
      input.refType,
      input.refId,
      input.refName,
      input.amountPesewas ?? null,
      input.message,
      now,
      now,
      now,
    ]
  );

  return {
    id,
    type: input.type,
    ref_type: input.refType,
    ref_id: input.refId,
    ref_name: input.refName,
    amount_pesewas: input.amountPesewas ?? null,
    message: input.message,
    at: now,
    created_at: now,
    updated_at: now,
    deleted: 0,
  };
}

export async function listRecentActivity(limit = 100): Promise<ActivityRecord[]> {
  const db = await getDb();
  return db.getAllAsync<ActivityRecord>(
    `SELECT * FROM activity
     WHERE deleted = 0
     ORDER BY at DESC, created_at DESC
     LIMIT ?`,
    [limit]
  );
}
