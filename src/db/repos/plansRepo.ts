import type * as SQLite from 'expo-sqlite';
import {
  addDays,
  computeIncreasingPlanTotals,
  computeResumeState,
  currentDay,
  daysBetween,
  expectedAmount,
  formatCurrency,
  getCycleDaysState,
  isActiveContribution,
  MAX_CYCLE_DURATION_DAYS,
  MIN_CYCLE_DURATION_DAYS,
  resolveReminderDays,
  serializeReminderDays,
  toDateString,
  type Contribution,
  type Cycle,
  type CycleDayState,
  type Plan,
  type PlanTotals,
  type ReminderFrequency,
} from '../../domain';
import { getDb, runInTransaction } from '../client';
import { generateId } from '../id';
import { insertActivity } from './activityRepo';

export interface PlanSummary {
  plan: Plan;
  latestCycle: Cycle | null;
  currentDayNumber: number | null;
  todayExpectedPesewas: number | null;
  todayCompleted: boolean;
  cycleTotalPesewas: number;
  lifetimeTotalPesewas: number;
  excessTotalPesewas: number;
}

export interface IncreasingPlanDetail {
  plan: Plan;
  cycles: Cycle[];
  latestCycle: Cycle | null;
  currentDayNumber: number | null;
  todayExpectedPesewas: number | null;
  todayCompleted: boolean;
  daysState: CycleDayState[];
  totals: PlanTotals;
  contributions: Contribution[];
}

export interface FlexiblePlanDetail {
  plan: Plan;
  totalPesewas: number;
  contributions: Contribution[];
}

/**
 * Synchronize a single increasing plan's latest cycle with `today` (YYYY-MM-DD):
 * - Promote 'scheduled' cycle to 'active' if start_date <= today.
 * - Complete 'active' cycle if currentDay > duration_days, pausing the plan.
 */
export async function syncPlanCycleInTx(
  db: SQLite.SQLiteDatabase,
  plan: Plan,
  today: string
): Promise<void> {
  if (plan.type !== 'increasing' || plan.status === 'archived') return;

  const latestCycle = await db.getFirstAsync<Cycle>(
    `SELECT * FROM cycles WHERE plan_id = ? AND deleted = 0 ORDER BY cycle_number DESC LIMIT 1`,
    [plan.id]
  );
  if (!latestCycle) return;

  const now = new Date().toISOString();

  if (latestCycle.status === 'scheduled' && latestCycle.start_date <= today) {
    await db.runAsync(
      `UPDATE cycles SET status = 'active', updated_at = ? WHERE id = ?`,
      [now, latestCycle.id]
    );
    latestCycle.status = 'active';
  }

  if (latestCycle.status === 'active') {
    const day = currentDay(latestCycle, today);
    if (day !== null && day > latestCycle.duration_days) {
      await db.runAsync(
        `UPDATE cycles SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?`,
        [now, now, latestCycle.id]
      );
      await db.runAsync(
        `UPDATE plans SET status = 'paused', updated_at = ? WHERE id = ?`,
        [now, plan.id]
      );
      await insertActivity(db, {
        type: 'cycle_completed',
        refType: 'plan',
        refId: plan.id,
        refName: plan.name,
        message: `Completed Cycle ${latestCycle.cycle_number} of "${plan.name}"`,
        at: now,
      });
    }
  }
}

export async function syncAllActivePlanCycles(today: string = toDateString()): Promise<void> {
  const db = await getDb();
  const plans = await db.getAllAsync<Plan>(
    `SELECT * FROM plans WHERE type = 'increasing' AND status = 'active' AND deleted = 0`
  );
  if (plans.length === 0) return;

  await runInTransaction(async (txDb) => {
    for (const plan of plans) {
      await syncPlanCycleInTx(txDb, plan, today);
    }
  });
}

export async function createIncreasingPlan(input: {
  name: string;
  startAmountPesewas: number;
  dailyIncreasePesewas: number;
  durationDays: number;
  startDate: string;
  reminderEnabled: boolean;
  reminderTime: string | null;
  completedPriorDays?: number[];
  today?: string;
}): Promise<{ plan: Plan; cycle: Cycle }> {
  const name = input.name.trim();
  if (!name) throw new Error('Plan name is required.');
  if (input.startAmountPesewas <= 0) {
    throw new Error('Starting amount must be greater than GH₵0.');
  }
  if (input.dailyIncreasePesewas < 0) {
    throw new Error('Daily increase cannot be negative.');
  }
  if (
    !Number.isInteger(input.durationDays) ||
    input.durationDays < MIN_CYCLE_DURATION_DAYS ||
    input.durationDays > MAX_CYCLE_DURATION_DAYS
  ) {
    throw new Error(`Cycle duration must be between 1 and ${MAX_CYCLE_DURATION_DAYS} days.`);
  }

  const today = input.today ?? toDateString();
  const elapsed = daysBetween(input.startDate, today);
  if (elapsed >= input.durationDays) {
    throw new Error(
      `That start date is already past a ${input.durationDays}-day cycle. Choose a more recent start date.`
    );
  }

  const maxPriorDay = Math.max(0, Math.min(input.durationDays, elapsed));
  const validPriorDays = Array.from(
    new Set(
      (input.completedPriorDays ?? []).filter(
        (d) => Number.isInteger(d) && d >= 1 && d <= maxPriorDay
      )
    )
  ).sort((a, b) => a - b);

  const db = await getDb();
  const now = new Date().toISOString();
  const planId = generateId();
  const cycleId = generateId();
  const cycleStatus = input.startDate > today ? 'scheduled' : 'active';

  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `INSERT INTO plans (
        id, type, name, status, start_amount, daily_increase, duration_days,
        suggested_amount, reminder_enabled, reminder_time, archived_at,
        created_at, updated_at, deleted
      ) VALUES (?, 'increasing', ?, 'active', ?, ?, ?, NULL, ?, ?, NULL, ?, ?, 0)`,
      [
        planId,
        name,
        input.startAmountPesewas,
        input.dailyIncreasePesewas,
        input.durationDays,
        input.reminderEnabled ? 1 : 0,
        input.reminderEnabled ? input.reminderTime ?? '09:00' : null,
        now,
        now,
      ]
    );

    await txDb.runAsync(
      `INSERT INTO cycles (
        id, plan_id, cycle_number, start_amount, daily_increase, duration_days,
        start_date, status, paused_at_day, paused_on_date, day_offset_pauses,
        completed_at, created_at, updated_at, deleted
      ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, NULL, NULL, 0, NULL, ?, ?, 0)`,
      [
        cycleId,
        planId,
        input.startAmountPesewas,
        input.dailyIncreasePesewas,
        input.durationDays,
        input.startDate,
        cycleStatus,
        now,
        now,
      ]
    );

    await insertActivity(txDb, {
      type: 'plan_created',
      refType: 'plan',
      refId: planId,
      refName: name,
      message: `Created Increasing plan "${name}" (${input.durationDays}-day cycle, starting at ${formatCurrency(input.startAmountPesewas)})`,
      at: now,
    });

    if (validPriorDays.length > 0) {
      let priorTotal = 0;
      for (const day of validPriorDays) {
        const amt = expectedAmount(input.startAmountPesewas, input.dailyIncreasePesewas, day);
        priorTotal += amt;
        const recordedAt = `${addDays(input.startDate, day - 1)}T12:00:00.000Z`;
        await txDb.runAsync(
          `INSERT INTO contributions (
            id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
            reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
          ) VALUES (?, 'plan', ?, ?, ?, 'scheduled', ?, NULL, 0, 'Saved before STACKZ', ?, ?, ?, 0)`,
          [generateId(), planId, cycleId, day, amt, recordedAt, now, now]
        );
      }

      await insertActivity(txDb, {
        type: 'contribution_recorded',
        refType: 'plan',
        refId: planId,
        refName: name,
        amountPesewas: priorTotal,
        message: `Imported ${validPriorDays.length} prior saved ${
          validPriorDays.length === 1 ? 'day' : 'days'
        } (${formatCurrency(priorTotal)}) for "${name}"`,
        at: now,
      });
    }
  });

  const plan = await db.getFirstAsync<Plan>(`SELECT * FROM plans WHERE id = ?`, [planId]);
  const cycle = await db.getFirstAsync<Cycle>(`SELECT * FROM cycles WHERE id = ?`, [cycleId]);
  if (!plan || !cycle) throw new Error('Failed to create Increasing plan.');
  return { plan, cycle };
}

export async function createFlexiblePlan(input: {
  name: string;
  suggestedAmountPesewas: number | null;
  initialAmountPesewas?: number | null;
  reminderEnabled?: boolean;
  reminderFrequency?: 'weekly' | 'twice_weekly' | null;
  reminderDays?: number[] | null;
  reminderTime?: string | null;
}): Promise<Plan> {
  const name = input.name.trim();
  if (!name) throw new Error('Plan name is required.');
  if (input.suggestedAmountPesewas !== null && input.suggestedAmountPesewas <= 0) {
    throw new Error('Suggested amount must be greater than GH₵0.');
  }
  if (
    input.initialAmountPesewas !== undefined &&
    input.initialAmountPesewas !== null &&
    input.initialAmountPesewas <= 0
  ) {
    throw new Error('Already saved amount must be greater than GH₵0.');
  }

  const db = await getDb();
  const now = new Date().toISOString();
  const planId = generateId();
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
      `INSERT INTO plans (
        id, type, name, status, start_amount, daily_increase, duration_days,
        suggested_amount, reminder_enabled, reminder_frequency, reminder_days, reminder_time,
        archived_at, created_at, updated_at, deleted
      ) VALUES (?, 'flexible', ?, 'active', NULL, NULL, NULL, ?, ?, ?, ?, ?, NULL, ?, ?, 0)`,
      [
        planId,
        name,
        input.suggestedAmountPesewas,
        reminderEnabled ? 1 : 0,
        reminderFrequency,
        reminderDaysStr,
        reminderTime,
        now,
        now,
      ]
    );

    await insertActivity(txDb, {
      type: 'plan_created',
      refType: 'plan',
      refId: planId,
      refName: name,
      message: `Created Flexible plan "${name}"`,
      at: now,
    });

    if (input.initialAmountPesewas && input.initialAmountPesewas > 0) {
      await txDb.runAsync(
        `INSERT INTO contributions (
          id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
          reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
        ) VALUES (?, 'plan', ?, NULL, NULL, 'flexible', ?, NULL, 0, 'Saved before STACKZ', ?, ?, ?, 0)`,
        [generateId(), planId, input.initialAmountPesewas, now, now, now]
      );

      await insertActivity(txDb, {
        type: 'contribution_recorded',
        refType: 'plan',
        refId: planId,
        refName: name,
        amountPesewas: input.initialAmountPesewas,
        message: `Recorded ${formatCurrency(input.initialAmountPesewas)} starting savings for "${name}"`,
        at: now,
      });
    }
  });

  const plan = await db.getFirstAsync<Plan>(`SELECT * FROM plans WHERE id = ?`, [planId]);
  if (!plan) throw new Error('Failed to create Flexible plan.');
  return plan;
}

export async function listPlanSummaries(
  archivedOnly = false,
  today: string = toDateString()
): Promise<PlanSummary[]> {
  if (!archivedOnly) {
    await syncAllActivePlanCycles(today);
  }

  const db = await getDb();
  const plans = archivedOnly
    ? await db.getAllAsync<Plan>(
        `SELECT * FROM plans WHERE status = 'archived' AND deleted = 0 ORDER BY archived_at DESC, updated_at DESC`
      )
    : await db.getAllAsync<Plan>(
        `SELECT * FROM plans WHERE status != 'archived' AND deleted = 0 ORDER BY created_at DESC`
      );

  if (plans.length === 0) return [];

  const allCycles = await db.getAllAsync<Cycle>(
    `SELECT * FROM cycles WHERE deleted = 0 ORDER BY cycle_number DESC`
  );
  const allContribs = await db.getAllAsync<Contribution>(
    `SELECT * FROM contributions WHERE owner_type = 'plan' AND deleted = 0`
  );

  return plans.map((plan) => {
    const planContribs = allContribs.filter((c) => c.owner_id === plan.id);

    if (plan.type === 'flexible') {
      const total = planContribs
        .filter((c) => c.kind === 'flexible' && isActiveContribution(c))
        .reduce((sum, c) => sum + c.amount_pesewas, 0);

      return {
        plan,
        latestCycle: null,
        currentDayNumber: null,
        todayExpectedPesewas: null,
        todayCompleted: false,
        cycleTotalPesewas: total,
        lifetimeTotalPesewas: total,
        excessTotalPesewas: 0,
      };
    }

    const latestCycle = allCycles.find((c) => c.plan_id === plan.id) ?? null;
    const totals = computeIncreasingPlanTotals(planContribs, latestCycle?.id ?? null);
    const dayNum = latestCycle ? currentDay(latestCycle, today) : null;

    let todayExpectedPesewas: number | null = null;
    let todayCompleted = false;

    if (
      latestCycle &&
      dayNum !== null &&
      dayNum >= 1 &&
      dayNum <= latestCycle.duration_days
    ) {
      todayExpectedPesewas = expectedAmount(
        latestCycle.start_amount,
        latestCycle.daily_increase,
        dayNum
      );
      todayCompleted = planContribs.some(
        (c) =>
          c.cycle_id === latestCycle.id &&
          c.day_number === dayNum &&
          c.kind === 'scheduled' &&
          isActiveContribution(c)
      );
    }

    return {
      plan,
      latestCycle,
      currentDayNumber: dayNum,
      todayExpectedPesewas,
      todayCompleted,
      cycleTotalPesewas: totals.cycleTotalPesewas,
      lifetimeTotalPesewas: totals.lifetimeTotalPesewas,
      excessTotalPesewas: totals.lifetimeExcessPesewas,
    };
  });
}

export async function getIncreasingPlanDetail(
  planId: string,
  today: string = toDateString()
): Promise<IncreasingPlanDetail | null> {
  const db = await getDb();
  let plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND type = 'increasing' AND deleted = 0`,
    [planId]
  );
  if (!plan) return null;

  await runInTransaction(async (txDb) => {
    await syncPlanCycleInTx(txDb, plan!, today);
  });

  plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND deleted = 0`,
    [planId]
  );
  if (!plan) return null;

  const cycles = await db.getAllAsync<Cycle>(
    `SELECT * FROM cycles WHERE plan_id = ? AND deleted = 0 ORDER BY cycle_number DESC`,
    [planId]
  );
  const contributions = await db.getAllAsync<Contribution>(
    `SELECT * FROM contributions
     WHERE owner_type = 'plan' AND owner_id = ? AND deleted = 0 AND reversed_of IS NULL
     ORDER BY recorded_at DESC, created_at DESC`,
    [planId]
  );

  const latestCycle = cycles[0] ?? null;
  const currentDayNumber = latestCycle ? currentDay(latestCycle, today) : null;
  const daysState = latestCycle ? getCycleDaysState(latestCycle, contributions, today) : [];
  const totals = computeIncreasingPlanTotals(contributions, latestCycle?.id ?? null);

  let todayExpectedPesewas: number | null = null;
  let todayCompleted = false;
  if (
    latestCycle &&
    currentDayNumber !== null &&
    currentDayNumber >= 1 &&
    currentDayNumber <= latestCycle.duration_days
  ) {
    todayExpectedPesewas = expectedAmount(
      latestCycle.start_amount,
      latestCycle.daily_increase,
      currentDayNumber
    );
    todayCompleted =
      daysState.find((d) => d.dayNumber === currentDayNumber)?.status === 'completed';
  }

  return {
    plan,
    cycles,
    latestCycle,
    currentDayNumber,
    todayExpectedPesewas,
    todayCompleted,
    daysState,
    totals,
    contributions,
  };
}

export async function getFlexiblePlanDetail(planId: string): Promise<FlexiblePlanDetail | null> {
  const db = await getDb();
  const plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND type = 'flexible' AND deleted = 0`,
    [planId]
  );
  if (!plan) return null;

  const contributions = await db.getAllAsync<Contribution>(
    `SELECT * FROM contributions
     WHERE owner_type = 'plan' AND owner_id = ? AND deleted = 0 AND reversed_of IS NULL
     ORDER BY recorded_at DESC, created_at DESC`,
    [planId]
  );

  const totalPesewas = contributions
    .filter((c) => c.kind === 'flexible' && isActiveContribution(c))
    .reduce((sum, c) => sum + c.amount_pesewas, 0);

  return {
    plan,
    totalPesewas,
    contributions,
  };
}

export async function getCycleDetail(
  cycleId: string,
  today: string = toDateString()
): Promise<{ plan: Plan; cycle: Cycle; daysState: CycleDayState[]; contributions: Contribution[] } | null> {
  const db = await getDb();
  const cycle = await db.getFirstAsync<Cycle>(
    `SELECT * FROM cycles WHERE id = ? AND deleted = 0`,
    [cycleId]
  );
  if (!cycle) return null;

  const plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND deleted = 0`,
    [cycle.plan_id]
  );
  if (!plan) return null;

  const contributions = await db.getAllAsync<Contribution>(
    `SELECT * FROM contributions
     WHERE owner_type = 'plan' AND cycle_id = ? AND deleted = 0 AND reversed_of IS NULL
     ORDER BY recorded_at DESC, created_at DESC`,
    [cycleId]
  );

  return {
    plan,
    cycle,
    daysState: getCycleDaysState(cycle, contributions, today),
    contributions,
  };
}

/**
 * Update an Increasing plan's configuration.
 * Schedule changes apply only to future cycles; existing cycles keep their snapshotted config.
 */
export async function updateIncreasingPlanConfig(
  planId: string,
  input: {
    name: string;
    startAmountPesewas: number;
    dailyIncreasePesewas: number;
    durationDays: number;
    reminderEnabled: boolean;
    reminderTime: string | null;
  }
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error('Plan name is required.');
  if (input.startAmountPesewas <= 0) {
    throw new Error('Starting amount must be greater than GH₵0.');
  }
  if (input.dailyIncreasePesewas < 0) {
    throw new Error('Daily increase cannot be negative.');
  }
  if (
    !Number.isInteger(input.durationDays) ||
    input.durationDays < MIN_CYCLE_DURATION_DAYS ||
    input.durationDays > MAX_CYCLE_DURATION_DAYS
  ) {
    throw new Error(`Cycle duration must be between 1 and ${MAX_CYCLE_DURATION_DAYS} days.`);
  }

  const db = await getDb();
  const existing = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND type = 'increasing' AND deleted = 0`,
    [planId]
  );
  if (!existing) throw new Error('Plan not found.');
  if (existing.status === 'archived') throw new Error('Archived plans cannot be edited.');

  const now = new Date().toISOString();
  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `UPDATE plans SET
        name = ?, start_amount = ?, daily_increase = ?, duration_days = ?,
        reminder_enabled = ?, reminder_time = ?, updated_at = ?
       WHERE id = ?`,
      [
        name,
        input.startAmountPesewas,
        input.dailyIncreasePesewas,
        input.durationDays,
        input.reminderEnabled ? 1 : 0,
        input.reminderEnabled ? input.reminderTime ?? '09:00' : null,
        now,
        planId,
      ]
    );

    await insertActivity(txDb, {
      type: 'plan_updated',
      refType: 'plan',
      refId: planId,
      refName: name,
      message: `Updated settings for "${name}" (schedule changes apply to future cycles)`,
      at: now,
    });
  });
}

export async function updateFlexiblePlan(
  planId: string,
  input: {
    name: string;
    suggestedAmountPesewas: number | null;
    reminderEnabled?: boolean;
    reminderFrequency?: 'weekly' | 'twice_weekly' | null;
    reminderDays?: number[] | null;
    reminderTime?: string | null;
  }
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error('Plan name is required.');
  if (input.suggestedAmountPesewas !== null && input.suggestedAmountPesewas <= 0) {
    throw new Error('Suggested amount must be greater than GH₵0.');
  }

  const db = await getDb();
  const existing = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND type = 'flexible' AND deleted = 0`,
    [planId]
  );
  if (!existing) throw new Error('Plan not found.');
  if (existing.status === 'archived') throw new Error('Archived plans cannot be edited.');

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
      `UPDATE plans
       SET name = ?, suggested_amount = ?,
           reminder_enabled = ?, reminder_frequency = ?, reminder_days = ?, reminder_time = ?,
           updated_at = ?
       WHERE id = ?`,
      [
        name,
        input.suggestedAmountPesewas,
        reminderEnabled ? 1 : 0,
        reminderFrequency,
        reminderDaysStr,
        reminderTime,
        now,
        planId,
      ]
    );

    await insertActivity(txDb, {
      type: 'plan_updated',
      refType: 'plan',
      refId: planId,
      refName: name,
      message: `Updated Flexible plan "${name}"`,
      at: now,
    });
  });
}

export async function pauseIncreasingPlan(
  planId: string,
  today: string = toDateString()
): Promise<void> {
  const db = await getDb();
  const plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND type = 'increasing' AND deleted = 0`,
    [planId]
  );
  if (!plan) throw new Error('Plan not found.');
  if (plan.status !== 'active') throw new Error('Only active plans can be paused.');

  await runInTransaction(async (txDb) => {
    await syncPlanCycleInTx(txDb, plan, today);
    const refreshedPlan = await txDb.getFirstAsync<Plan>(`SELECT * FROM plans WHERE id = ?`, [planId]);
    if (!refreshedPlan || refreshedPlan.status !== 'active') return;

    const cycle = await txDb.getFirstAsync<Cycle>(
      `SELECT * FROM cycles WHERE plan_id = ? AND deleted = 0 ORDER BY cycle_number DESC LIMIT 1`,
      [planId]
    );
    if (!cycle || cycle.status === 'completed' || cycle.status === 'paused') return;

    const day = currentDay(cycle, today);
    const now = new Date().toISOString();

    await txDb.runAsync(
      `UPDATE cycles SET status = 'paused', paused_at_day = ?, paused_on_date = ?, updated_at = ? WHERE id = ?`,
      [day, today, now, cycle.id]
    );
    await txDb.runAsync(
      `UPDATE plans SET status = 'paused', updated_at = ? WHERE id = ?`,
      [now, planId]
    );

    await insertActivity(txDb, {
      type: 'plan_paused',
      refType: 'plan',
      refId: planId,
      refName: plan.name,
      message:
        day !== null
          ? `Paused "${plan.name}" on Day ${day}`
          : `Paused "${plan.name}" before start date`,
      at: now,
    });
  });
}

export async function resumeIncreasingPlan(
  planId: string,
  today: string = toDateString()
): Promise<void> {
  const db = await getDb();
  const plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND type = 'increasing' AND deleted = 0`,
    [planId]
  );
  if (!plan) throw new Error('Plan not found.');
  if (plan.status !== 'paused') throw new Error('Only paused plans can be resumed.');

  const cycle = await db.getFirstAsync<Cycle>(
    `SELECT * FROM cycles WHERE plan_id = ? AND deleted = 0 ORDER BY cycle_number DESC LIMIT 1`,
    [planId]
  );
  if (!cycle || cycle.status !== 'paused') {
    throw new Error('This cycle has ended. Start a new cycle to continue.');
  }

  const nextState = computeResumeState(cycle, today);
  const now = new Date().toISOString();

  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `UPDATE cycles
       SET status = ?, day_offset_pauses = ?, paused_at_day = NULL, paused_on_date = NULL, updated_at = ?
       WHERE id = ?`,
      [nextState.status, nextState.day_offset_pauses, now, cycle.id]
    );
    await txDb.runAsync(
      `UPDATE plans SET status = 'active', updated_at = ? WHERE id = ?`,
      [now, planId]
    );

    await insertActivity(txDb, {
      type: 'plan_resumed',
      refType: 'plan',
      refId: planId,
      refName: plan.name,
      message:
        cycle.paused_at_day !== null
          ? `Resumed "${plan.name}" at Day ${cycle.paused_at_day}`
          : `Resumed "${plan.name}"`,
      at: now,
    });
  });
}

export async function startNextCycle(
  planId: string,
  startDate: string,
  today: string = toDateString()
): Promise<Cycle> {
  const db = await getDb();
  const plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND type = 'increasing' AND deleted = 0`,
    [planId]
  );
  if (!plan) throw new Error('Plan not found.');
  if (plan.status === 'archived') throw new Error('Archived plans cannot start new cycles.');

  const latestCycle = await db.getFirstAsync<Cycle>(
    `SELECT * FROM cycles WHERE plan_id = ? AND deleted = 0 ORDER BY cycle_number DESC LIMIT 1`,
    [planId]
  );
  if (latestCycle && latestCycle.status !== 'completed') {
    throw new Error('Current cycle must be completed before starting a new cycle.');
  }

  const nextCycleNumber = (latestCycle?.cycle_number ?? 0) + 1;
  const startAmount = plan.start_amount ?? 100;
  const dailyIncrease = plan.daily_increase ?? 100;
  const durationDays = plan.duration_days ?? 30;
  const cycleStatus = startDate > today ? 'scheduled' : 'active';
  const cycleId = generateId();
  const now = new Date().toISOString();

  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `INSERT INTO cycles (
        id, plan_id, cycle_number, start_amount, daily_increase, duration_days,
        start_date, status, paused_at_day, paused_on_date, day_offset_pauses,
        completed_at, created_at, updated_at, deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, NULL, ?, ?, 0)`,
      [
        cycleId,
        planId,
        nextCycleNumber,
        startAmount,
        dailyIncrease,
        durationDays,
        startDate,
        cycleStatus,
        now,
        now,
      ]
    );

    await txDb.runAsync(
      `UPDATE plans SET status = 'active', updated_at = ? WHERE id = ?`,
      [now, planId]
    );

    await insertActivity(txDb, {
      type: 'cycle_started',
      refType: 'plan',
      refId: planId,
      refName: plan.name,
      message: `Started Cycle ${nextCycleNumber} for "${plan.name}" starting ${startDate}`,
      at: now,
    });
  });

  const created = await db.getFirstAsync<Cycle>(`SELECT * FROM cycles WHERE id = ?`, [cycleId]);
  if (!created) throw new Error('Failed to start new cycle.');
  return created;
}

export async function archivePlan(planId: string): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND deleted = 0`,
    [planId]
  );
  if (!existing) throw new Error('Plan not found.');
  if (existing.status === 'archived') return;

  const now = new Date().toISOString();
  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `UPDATE plans SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?`,
      [now, now, planId]
    );

    await insertActivity(txDb, {
      type: 'plan_archived',
      refType: 'plan',
      refId: planId,
      refName: existing.name,
      message: `Archived plan "${existing.name}"`,
      at: now,
    });
  });
}

export async function restorePlan(planId: string): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND deleted = 0`,
    [planId]
  );
  if (!existing) throw new Error('Plan not found.');
  if (existing.status !== 'archived') {
    throw new Error('Only archived plans can be restored.');
  }

  const now = new Date().toISOString();
  await runInTransaction(async (txDb) => {
    if (existing.type === 'flexible') {
      await txDb.runAsync(
        `UPDATE plans SET status = 'active', archived_at = NULL, updated_at = ? WHERE id = ?`,
        [now, planId]
      );
    } else {
      await txDb.runAsync(
        `UPDATE plans SET status = 'paused', archived_at = NULL, updated_at = ? WHERE id = ?`,
        [now, planId]
      );

      const latestCycle = await txDb.getFirstAsync<Cycle>(
        `SELECT * FROM cycles WHERE plan_id = ? AND deleted = 0 ORDER BY cycle_number DESC LIMIT 1`,
        [planId]
      );
      if (latestCycle && latestCycle.status !== 'completed') {
        await txDb.runAsync(
          `UPDATE cycles SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?`,
          [existing.archived_at ?? now, now, latestCycle.id]
        );
      }
    }

    await insertActivity(txDb, {
      type: 'plan_restored',
      refType: 'plan',
      refId: planId,
      refName: existing.name,
      message: `Restored plan "${existing.name}" from archive`,
      at: now,
    });
  });
}

export async function listPlansForReminders(): Promise<
  { plan: Plan; latestCycle: Cycle | null }[]
> {
  const db = await getDb();
  const plans = await db.getAllAsync<Plan>(
    `SELECT * FROM plans
     WHERE type = 'increasing' AND status = 'active' AND reminder_enabled = 1 AND deleted = 0`
  );
  if (plans.length === 0) return [];

  const cycles = await db.getAllAsync<Cycle>(
    `SELECT * FROM cycles WHERE deleted = 0 ORDER BY cycle_number DESC`
  );
  return plans.map((plan) => ({
    plan,
    latestCycle: cycles.find((c) => c.plan_id === plan.id) ?? null,
  }));
}

export async function listFlexiblePlansForReminders(): Promise<Plan[]> {
  const db = await getDb();
  return db.getAllAsync<Plan>(
    `SELECT * FROM plans
     WHERE type = 'flexible' AND status = 'active' AND reminder_enabled = 1 AND deleted = 0`
  );
}
