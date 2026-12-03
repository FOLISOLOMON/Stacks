import {
  currentDay,
  expectedAmount,
  formatCurrency,
  splitContribution,
  toDateString,
  type Contribution,
  type Cycle,
  type Goal,
  type Plan,
} from '../../domain';
import { getDb, runInTransaction } from '../client';
import { generateId } from '../id';
import { insertActivity } from './activityRepo';
import { syncPlanCycleInTx } from './plansRepo';

export type RecordIncreasingResult =
  | { status: 'already_recorded'; dayNumber: number }
  | {
      status: 'recorded';
      dayNumber: number;
      scheduledPesewas: number;
      excessPesewas: number;
    }
  | { status: 'rejected'; reason: string };

export async function recordToday(
  planId: string,
  today: string = toDateString()
): Promise<RecordIncreasingResult> {
  return recordIncreasingInternal(planId, null, today);
}

export async function recordIncreasingWithAmount(
  planId: string,
  amountPesewas: number,
  today: string = toDateString()
): Promise<RecordIncreasingResult> {
  return recordIncreasingInternal(planId, amountPesewas, today);
}

async function recordIncreasingInternal(
  planId: string,
  customAmountPesewas: number | null,
  today: string
): Promise<RecordIncreasingResult> {
  let result: RecordIncreasingResult = { status: 'rejected', reason: 'Unknown error.' };

  await runInTransaction(async (db) => {
    const plan = await db.getFirstAsync<Plan>(
      `SELECT * FROM plans WHERE id = ? AND deleted = 0`,
      [planId]
    );
    if (!plan) throw new Error('Plan not found.');
    if (plan.type !== 'increasing') throw new Error('Not an Increasing Savings plan.');
    if (plan.status === 'archived') throw new Error('Archived plans cannot receive contributions.');
    if (plan.status === 'paused') throw new Error('Plan is paused. Resume or start a new cycle first.');

    await syncPlanCycleInTx(db, plan, today);

    const refreshedPlan = await db.getFirstAsync<Plan>(
      `SELECT * FROM plans WHERE id = ? AND deleted = 0`,
      [planId]
    );
    if (!refreshedPlan || refreshedPlan.status !== 'active') {
      throw new Error('Cycle has ended. Start a new cycle to continue.');
    }

    const cycle = await db.getFirstAsync<Cycle>(
      `SELECT * FROM cycles WHERE plan_id = ? AND deleted = 0 ORDER BY cycle_number DESC LIMIT 1`,
      [planId]
    );
    if (!cycle || cycle.status === 'completed') {
      throw new Error('Cycle has ended. Start a new cycle to continue.');
    }
    if (cycle.status === 'scheduled') {
      throw new Error(`This cycle starts on ${cycle.start_date}.`);
    }

    const day = currentDay(cycle, today);
    if (day === null) {
      throw new Error(`This cycle starts on ${cycle.start_date}.`);
    }
    if (day > cycle.duration_days) {
      throw new Error('Cycle has ended. Start a new cycle to continue.');
    }

    // Idempotency: check if today's scheduled contribution already exists
    const existing = await db.getFirstAsync<Contribution>(
      `SELECT * FROM contributions
       WHERE owner_type = 'plan' AND owner_id = ? AND cycle_id = ? AND day_number = ?
         AND kind = 'scheduled' AND reversed = 0 AND reversed_of IS NULL AND deleted = 0`,
      [planId, cycle.id, day]
    );
    if (existing) {
      result = { status: 'already_recorded', dayNumber: day };
      return;
    }

    const expected = expectedAmount(cycle.start_amount, cycle.daily_increase, day);
    const amountToRecord = customAmountPesewas ?? expected;
    const split = splitContribution(amountToRecord, expected);

    if (!split.ok) {
      result = { status: 'rejected', reason: split.reason };
      return;
    }

    const now = new Date().toISOString();
    const schedId = generateId();

    await db.runAsync(
      `INSERT INTO contributions (
        id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
        reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
      ) VALUES (?, 'plan', ?, ?, ?, 'scheduled', ?, NULL, 0, NULL, ?, ?, ?, 0)`,
      [schedId, planId, cycle.id, day, split.scheduledPesewas, now, now, now]
    );

    await insertActivity(db, {
      type: 'contribution_recorded',
      refType: 'plan',
      refId: planId,
      refName: plan.name,
      amountPesewas: split.scheduledPesewas,
      message: `Saved ${formatCurrency(split.scheduledPesewas)} for Day ${day} of "${plan.name}"`,
      at: now,
    });

    if (split.excessPesewas > 0) {
      const excessId = generateId();
      await db.runAsync(
        `INSERT INTO contributions (
          id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
          reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
        ) VALUES (?, 'plan', ?, ?, ?, 'excess', ?, NULL, 0, ?, ?, ?, ?, 0)`,
        [
          excessId,
          planId,
          cycle.id,
          day,
          split.excessPesewas,
          `Excess from Day ${day}`,
          now,
          now,
          now,
        ]
      );

      await insertActivity(db, {
        type: 'excess_recorded',
        refType: 'plan',
        refId: planId,
        refName: plan.name,
        amountPesewas: split.excessPesewas,
        message: `Recorded ${formatCurrency(split.excessPesewas)} separate excess on Day ${day} of "${plan.name}"`,
        at: now,
      });
    }

    result = {
      status: 'recorded',
      dayNumber: day,
      scheduledPesewas: split.scheduledPesewas,
      excessPesewas: split.excessPesewas,
    };
  });

  return result;
}

export async function recordFlexibleContribution(
  planId: string,
  amountPesewas: number,
  note?: string
): Promise<Contribution> {
  if (!Number.isFinite(amountPesewas) || amountPesewas <= 0) {
    throw new Error('Amount must be greater than GH₵0.');
  }

  const db = await getDb();
  const plan = await db.getFirstAsync<Plan>(
    `SELECT * FROM plans WHERE id = ? AND deleted = 0`,
    [planId]
  );
  if (!plan) throw new Error('Plan not found.');
  if (plan.type !== 'flexible') throw new Error('Not a Flexible Savings plan.');
  if (plan.status === 'archived') throw new Error('Archived plans cannot receive contributions.');

  const now = new Date().toISOString();
  const id = generateId();
  const cleanNote = note?.trim() || null;

  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `INSERT INTO contributions (
        id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
        reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
      ) VALUES (?, 'plan', ?, NULL, NULL, 'flexible', ?, NULL, 0, ?, ?, ?, ?, 0)`,
      [id, planId, amountPesewas, cleanNote, now, now, now]
    );

    await insertActivity(txDb, {
      type: 'contribution_recorded',
      refType: 'plan',
      refId: planId,
      refName: plan.name,
      amountPesewas,
      message: `Saved ${formatCurrency(amountPesewas)} to "${plan.name}"`,
      at: now,
    });
  });

  const created = await db.getFirstAsync<Contribution>(
    `SELECT * FROM contributions WHERE id = ?`,
    [id]
  );
  if (!created) throw new Error('Failed to record contribution.');
  return created;
}

export async function recordGoalContribution(
  goalId: string,
  amountPesewas: number,
  note?: string
): Promise<Contribution> {
  if (!Number.isFinite(amountPesewas) || amountPesewas <= 0) {
    throw new Error('Amount must be greater than GH₵0.');
  }

  const db = await getDb();
  const goal = await db.getFirstAsync<Goal>(
    `SELECT * FROM goals WHERE id = ? AND deleted = 0`,
    [goalId]
  );
  if (!goal) throw new Error('Goal not found.');
  if (goal.status === 'archived') throw new Error('Archived goals cannot receive contributions.');

  const now = new Date().toISOString();
  const id = generateId();
  const cleanNote = note?.trim() || null;

  await runInTransaction(async (txDb) => {
    await txDb.runAsync(
      `INSERT INTO contributions (
        id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
        reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
      ) VALUES (?, 'goal', ?, NULL, NULL, 'goal', ?, NULL, 0, ?, ?, ?, ?, 0)`,
      [id, goalId, amountPesewas, cleanNote, now, now, now]
    );

    await insertActivity(txDb, {
      type: 'contribution_recorded',
      refType: 'goal',
      refId: goalId,
      refName: goal.name,
      amountPesewas,
      message: `Recorded ${formatCurrency(amountPesewas)} towards goal "${goal.name}"`,
      at: now,
    });
  });

  const created = await db.getFirstAsync<Contribution>(
    `SELECT * FROM contributions WHERE id = ?`,
    [id]
  );
  if (!created) throw new Error('Failed to record goal contribution.');
  return created;
}

/**
 * Reverse an existing contribution without deleting it.
 * Marks the original row `reversed = 1` and inserts an audit reversal row (`reversed_of = original.id`).
 */
export async function reverseContribution(contributionId: string): Promise<void> {
  await runInTransaction(async (db) => {
    const original = await db.getFirstAsync<Contribution>(
      `SELECT * FROM contributions WHERE id = ? AND deleted = 0`,
      [contributionId]
    );
    if (!original) throw new Error('Contribution record not found.');
    if (original.reversed === 1 || original.reversed_of !== null) {
      throw new Error('This contribution has already been reversed.');
    }

    let refName = 'Unknown';
    if (original.owner_type === 'plan') {
      const plan = await db.getFirstAsync<Plan>(
        `SELECT * FROM plans WHERE id = ?`,
        [original.owner_id]
      );
      if (plan) refName = plan.name;
    } else {
      const goal = await db.getFirstAsync<Goal>(
        `SELECT * FROM goals WHERE id = ?`,
        [original.owner_id]
      );
      if (goal) refName = goal.name;
    }

    const now = new Date().toISOString();
    const reversalId = generateId();

    await db.runAsync(
      `UPDATE contributions SET reversed = 1, updated_at = ? WHERE id = ?`,
      [now, original.id]
    );

    await db.runAsync(
      `INSERT INTO contributions (
        id, owner_type, owner_id, cycle_id, day_number, kind, amount_pesewas,
        reversed_of, reversed, note, recorded_at, created_at, updated_at, deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 0)`,
      [
        reversalId,
        original.owner_type,
        original.owner_id,
        original.cycle_id,
        original.day_number,
        original.kind,
        -original.amount_pesewas,
        original.id,
        `Reversal of ${formatCurrency(original.amount_pesewas)}`,
        now,
        now,
        now,
      ]
    );

    const dayPart = original.day_number ? ` (Day ${original.day_number})` : '';
    const kindPart = original.kind === 'excess' ? ' excess' : '';
    await insertActivity(db, {
      type: 'contribution_reversed',
      refType: original.owner_type,
      refId: original.owner_id,
      refName,
      amountPesewas: -original.amount_pesewas,
      message: `Reversed ${formatCurrency(original.amount_pesewas)}${kindPart} in "${refName}"${dayPart}`,
      at: now,
    });
  });
}

export async function listActiveContributionDatesSince(
  sinceIso: string
): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ recorded_at: string }>(
    `SELECT recorded_at FROM contributions
     WHERE deleted = 0 AND reversed = 0 AND reversed_of IS NULL AND recorded_at >= ?`,
    [sinceIso]
  );
  return rows.map((row) => toDateString(new Date(row.recorded_at)));
}
