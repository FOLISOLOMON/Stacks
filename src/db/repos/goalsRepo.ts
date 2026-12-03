import {
  computeGoalProgress,
  formatCurrency,
  resolveReminderDays,
  serializeReminderDays,
  type Contribution,
  type Goal,
  type GoalProgress,
  type ReminderFrequency,
} from '../../domain';
import { getDb, runInTransaction } from '../client';
import { generateId } from '../id';
import { insertActivity } from './activityRepo';

export interface GoalWithProgress {
  goal: Goal;
  progress: GoalProgress;
}

export interface GoalDetail {
  goal: Goal;
  progress: GoalProgress;
  contributions: Contribution[];
}

export async function createGoal(input: {
  name: string;
  targetPesewas: number;
  initialAmountPesewas?: number | null;
  targetDate?: string | null;
  reminderEnabled?: boolean;
  reminderFrequency?: ReminderFrequency | null;
  reminderDays?: number[] | null;
  reminderTime?: string | null;
}): Promise<Goal> {
  const name = input.name.trim();
  if (!name) throw new Error('Goal name is required.');
  if (input.targetPesewas <= 0) throw new Error('Target amount must be greater than GH₵0.');
  if (
    input.initialAmountPesewas !== undefined &&
    input.initialAmountPesewas !== null &&
    input.initialAmountPesewas <= 0
  ) {
    throw new Error('Already saved amount must be greater than GH₵0.');
  }

  const db = await getDb();
  const now = new Date().toISOString();
  const id = generateId();
  const targetDate = input.targetDate ?? null;
  const reminderEnabled = Boolean(input.reminderEnabled);
  const reminderFrequency: ReminderFrequency | null = reminderEnabled
    ? input.reminderFrequency ?? 'weekly'
    : null;
  const reminderDaysStr =
    reminderEnabled && reminderFrequency
      ? serializeReminderDays(
          resolveReminderDays(reminderFrequency, input.reminderDays, now)
        )
      : null;
  const reminderTime = reminderEnabled ? input.reminderTime ?? '09:00' : null;

  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `INSERT INTO goals (
        id, name, target_pesewas, target_date, reminder_enabled, reminder_frequency,
        reminder_days, reminder_time, status, archived_at, created_at, updated_at, deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', NULL, ?, ?, 0)`,
      [
        id,
        name,
        input.targetPesewas,
        targetDate,
        reminderEnabled ? 1 : 0,
        reminderFrequency,
        reminderDaysStr,
        reminderTime,
        now,
        now,
      ]
    );

    await insertActivity(txDb, {
      type: 'goal_created',
      refType: 'goal',
      refId: id,
      refName: name,
      amountPesewas: input.targetPesewas,
      message: `Created goal "${name}" (${formatCurrency(input.targetPesewas)} target)`,
      at: now,
    });

    if (input.initialAmountPesewas && input.initialAmountPesewas > 0) {
      await txDb.runAsync(
        `INSERT INTO contributions (
          id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
          reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
        ) VALUES (?, 'goal', ?, NULL, NULL, 'goal', ?, NULL, 0, 'Saved before STACKZ', ?, ?, ?, 0)`,
        [generateId(), id, input.initialAmountPesewas, now, now, now]
      );

      await insertActivity(txDb, {
        type: 'contribution_recorded',
        refType: 'goal',
        refId: id,
        refName: name,
        amountPesewas: input.initialAmountPesewas,
        message: `Recorded ${formatCurrency(input.initialAmountPesewas)} starting savings for goal "${name}"`,
        at: now,
      });
    }
  });

  const created = await db.getFirstAsync<Goal>(`SELECT * FROM goals WHERE id = ?`, [id]);
  if (!created) throw new Error('Failed to create goal.');
  return created;
}

export async function listGoals(status: 'active' | 'archived' = 'active'): Promise<GoalWithProgress[]> {
  const db = await getDb();
  const goals = await db.getAllAsync<Goal>(
    `SELECT * FROM goals WHERE status = ? AND deleted = 0 ORDER BY created_at DESC`,
    [status]
  );

  if (goals.length === 0) return [];

  const allContributions = await db.getAllAsync<Contribution>(
    `SELECT * FROM contributions WHERE owner_type = 'goal' AND deleted = 0`
  );

  return goals.map((goal) => {
    const goalContribs = allContributions.filter((c) => c.owner_id === goal.id);
    return {
      goal,
      progress: computeGoalProgress(goal.target_pesewas, goalContribs),
    };
  });
}

export async function getGoalDetail(goalId: string): Promise<GoalDetail | null> {
  const db = await getDb();
  const goal = await db.getFirstAsync<Goal>(
    `SELECT * FROM goals WHERE id = ? AND deleted = 0`,
    [goalId]
  );
  if (!goal) return null;

  const contributions = await db.getAllAsync<Contribution>(
    `SELECT * FROM contributions
     WHERE owner_type = 'goal' AND owner_id = ? AND deleted = 0 AND reversed_of IS NULL
     ORDER BY recorded_at DESC, created_at DESC`,
    [goalId]
  );

  return {
    goal,
    progress: computeGoalProgress(goal.target_pesewas, contributions),
    contributions,
  };
}

export async function updateGoal(
  goalId: string,
  input: {
    name: string;
    targetPesewas: number;
    targetDate?: string | null;
    reminderEnabled?: boolean;
    reminderFrequency?: ReminderFrequency | null;
    reminderDays?: number[] | null;
    reminderTime?: string | null;
  }
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error('Goal name is required.');
  if (input.targetPesewas <= 0) throw new Error('Target amount must be greater than GH₵0.');

  const db = await getDb();
  const existing = await db.getFirstAsync<Goal>(
    `SELECT * FROM goals WHERE id = ? AND deleted = 0`,
    [goalId]
  );
  if (!existing) throw new Error('Goal not found.');
  if (existing.status === 'archived') throw new Error('Archived goals cannot be edited.');

  const targetDate =
    input.targetDate !== undefined ? input.targetDate : existing.target_date;
  const reminderEnabled =
    input.reminderEnabled !== undefined
      ? input.reminderEnabled
      : existing.reminder_enabled === 1;
  const reminderFrequency: ReminderFrequency | null = reminderEnabled
    ? input.reminderFrequency ?? existing.reminder_frequency ?? 'weekly'
    : null;
  const reminderDaysStr =
    reminderEnabled && reminderFrequency
      ? serializeReminderDays(
          resolveReminderDays(
            reminderFrequency,
            input.reminderDays !== undefined ? input.reminderDays : existing.reminder_days,
            existing.created_at
          )
        )
      : null;
  const reminderTime = reminderEnabled
    ? input.reminderTime ?? existing.reminder_time ?? '09:00'
    : null;

  const now = new Date().toISOString();
  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `UPDATE goals
       SET name = ?, target_pesewas = ?, target_date = ?,
           reminder_enabled = ?, reminder_frequency = ?, reminder_days = ?, reminder_time = ?,
           updated_at = ?
       WHERE id = ?`,
      [
        name,
        input.targetPesewas,
        targetDate,
        reminderEnabled ? 1 : 0,
        reminderFrequency,
        reminderDaysStr,
        reminderTime,
        now,
        goalId,
      ]
    );

    await insertActivity(txDb, {
      type: 'goal_updated',
      refType: 'goal',
      refId: goalId,
      refName: name,
      amountPesewas: input.targetPesewas,
      message: `Updated goal "${name}" (target ${formatCurrency(input.targetPesewas)})`,
      at: now,
    });
  });
}

export async function archiveGoal(goalId: string): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<Goal>(
    `SELECT * FROM goals WHERE id = ? AND deleted = 0`,
    [goalId]
  );
  if (!existing) throw new Error('Goal not found.');
  if (existing.status === 'archived') return;

  const now = new Date().toISOString();
  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `UPDATE goals SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?`,
      [now, now, goalId]
    );

    await insertActivity(txDb, {
      type: 'goal_archived',
      refType: 'goal',
      refId: goalId,
      refName: existing.name,
      message: `Archived goal "${existing.name}"`,
      at: now,
    });
  });
}

export async function restoreGoal(goalId: string): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<Goal>(
    `SELECT * FROM goals WHERE id = ? AND deleted = 0`,
    [goalId]
  );
  if (!existing) throw new Error('Goal not found.');
  if (existing.status !== 'archived') {
    throw new Error('Only archived goals can be restored.');
  }

  const now = new Date().toISOString();
  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `UPDATE goals SET status = 'active', archived_at = NULL, updated_at = ? WHERE id = ?`,
      [now, goalId]
    );

    await insertActivity(txDb, {
      type: 'goal_restored',
      refType: 'goal',
      refId: goalId,
      refName: existing.name,
      message: `Restored goal "${existing.name}" from archive`,
      at: now,
    });
  });
}

export async function listGoalsForReminders(): Promise<GoalWithProgress[]> {
  const db = await getDb();
  const goals = await db.getAllAsync<Goal>(
    `SELECT * FROM goals
     WHERE status = 'active' AND reminder_enabled = 1 AND deleted = 0`
  );
  if (goals.length === 0) return [];

  const allContributions = await db.getAllAsync<Contribution>(
    `SELECT * FROM contributions WHERE owner_type = 'goal' AND deleted = 0`
  );

  return goals.map((goal) => {
    const goalContribs = allContributions.filter((c) => c.owner_id === goal.id);
    return {
      goal,
      progress: computeGoalProgress(goal.target_pesewas, goalContribs),
    };
  });
}
