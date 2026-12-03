import {
  parseAndValidateBackup,
  serializeBackup,
  type ActivityRecord,
  type Contribution,
  type Cycle,
  type Goal,
  type Plan,
  type UserProfile,
} from '../../domain';
import { getDb, runInTransaction } from '../client';
import { CURRENT_DB_VERSION } from '../schema';

export interface ExportBackupResult {
  json: string;
  exportedAt: string;
}

export async function exportAllDataToJson(): Promise<ExportBackupResult> {
  const db = await getDb();
  const [user_profile, plans, cycles, contributions, goals, activity] =
    await Promise.all([
      db.getAllAsync<UserProfile>('SELECT * FROM user_profile'),
      db.getAllAsync<Plan>('SELECT * FROM plans ORDER BY created_at ASC'),
      db.getAllAsync<Cycle>('SELECT * FROM cycles ORDER BY plan_id ASC, cycle_number ASC'),
      db.getAllAsync<Contribution>(
        'SELECT * FROM contributions ORDER BY recorded_at ASC'
      ),
      db.getAllAsync<Goal>('SELECT * FROM goals ORDER BY created_at ASC'),
      db.getAllAsync<ActivityRecord>('SELECT * FROM activity ORDER BY at ASC'),
    ]);

  const exportedAt = new Date().toISOString();
  const json = serializeBackup(
    { user_profile, plans, cycles, contributions, goals, activity },
    CURRENT_DB_VERSION,
    exportedAt
  );

  return { json, exportedAt };
}

export async function restoreDataFromBackup(
  payload: Extract<ReturnType<typeof parseAndValidateBackup>, { ok: true }>['payload']
): Promise<void> {
  const { user_profile, plans, cycles, contributions, goals, activity } = payload.data;

  await runInTransaction(async (db) => {
    await db.execAsync(`
      DELETE FROM activity;
      DELETE FROM contributions;
      DELETE FROM cycles;
      DELETE FROM plans;
      DELETE FROM goals;
      DELETE FROM user_profile;
    `);

    for (const u of user_profile) {
      await db.runAsync(
        `INSERT INTO user_profile (id, display_name, initials, onboarded, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        u.id,
        u.display_name,
        u.initials,
        u.onboarded ?? 1,
        u.updated_at
      );
    }

    for (const p of plans) {
      await db.runAsync(
        `INSERT INTO plans (
           id, type, name, status, start_amount, daily_increase, duration_days,
           suggested_amount, reminder_enabled, reminder_frequency, reminder_days, reminder_time,
           archived_at, created_at, updated_at, deleted
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p.id,
        p.type,
        p.name,
        p.status,
        p.start_amount,
        p.daily_increase,
        p.duration_days,
        p.suggested_amount,
        p.reminder_enabled,
        p.reminder_frequency ?? null,
        p.reminder_days ?? null,
        p.reminder_time,
        p.archived_at,
        p.created_at,
        p.updated_at,
        p.deleted
      );
    }

    for (const c of cycles) {
      await db.runAsync(
        `INSERT INTO cycles (
           id, plan_id, cycle_number, start_amount, daily_increase, duration_days,
           start_date, status, paused_at_day, paused_on_date, day_offset_pauses,
           completed_at, created_at, updated_at, deleted
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        c.id,
        c.plan_id,
        c.cycle_number,
        c.start_amount,
        c.daily_increase,
        c.duration_days,
        c.start_date,
        c.status,
        c.paused_at_day,
        c.paused_on_date,
        c.day_offset_pauses,
        c.completed_at,
        c.created_at,
        c.updated_at,
        c.deleted
      );
    }

    for (const g of goals) {
      await db.runAsync(
        `INSERT INTO goals (
           id, name, target_pesewas, target_date, reminder_enabled, reminder_frequency,
           reminder_days, reminder_time, status, archived_at, created_at, updated_at, deleted
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        g.id,
        g.name,
        g.target_pesewas,
        g.target_date ?? null,
        g.reminder_enabled ?? 0,
        g.reminder_frequency ?? null,
        g.reminder_days ?? null,
        g.reminder_time ?? null,
        g.status,
        g.archived_at,
        g.created_at,
        g.updated_at,
        g.deleted
      );
    }

    for (const contrib of contributions) {
      await db.runAsync(
        `INSERT INTO contributions (
           id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
           reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        contrib.id,
        contrib.owner_type,
        contrib.owner_id,
        contrib.cycle_id,
        contrib.day_number,
        contrib.kind,
        contrib.amount_pesewas,
        contrib.reversed_of,
        contrib.reversed,
        contrib.note,
        contrib.recorded_at,
        contrib.created_at,
        contrib.updated_at,
        contrib.deleted
      );
    }

    for (const act of activity) {
      await db.runAsync(
        `INSERT INTO activity (
           id, type, ref_type, ref_id, ref_name, amount_pesewas, message,
           at, created_at, updated_at, deleted
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        act.id,
        act.type,
        act.ref_type,
        act.ref_id,
        act.ref_name,
        act.amount_pesewas,
        act.message,
        act.at,
        act.created_at,
        act.updated_at,
        act.deleted
      );
    }
  });
}
