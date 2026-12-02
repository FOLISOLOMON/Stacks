import { daysBetween } from './dates';
import { formatCurrency } from './money';
import type { Contribution, Cycle } from './types';

export const MAX_CYCLE_DURATION_DAYS = 30;
export const MIN_CYCLE_DURATION_DAYS = 1;

/**
 * Expected contribution amount in pesewas for a given day (1-indexed).
 * Formula: startAmount + (dayNumber - 1) * dailyIncrease
 */
export function expectedAmount(
  startAmountPesewas: number,
  dailyIncreasePesewas: number,
  dayNumber: number
): number {
  if (dayNumber < 1) {
    throw new Error(`Day number must be >= 1, got ${dayNumber}`);
  }
  return startAmountPesewas + (dayNumber - 1) * dailyIncreasePesewas;
}

/**
 * Generate the full daily schedule for a cycle.
 */
export function buildSchedule(
  startAmountPesewas: number,
  dailyIncreasePesewas: number,
  durationDays: number
): { dayNumber: number; expectedPesewas: number }[] {
  const days: { dayNumber: number; expectedPesewas: number }[] = [];
  for (let day = 1; day <= durationDays; day++) {
    days.push({
      dayNumber: day,
      expectedPesewas: expectedAmount(startAmountPesewas, dailyIncreasePesewas, day),
    });
  }
  return days;
}

/**
 * Calculate the current scheduled day number for a cycle on `today` ('YYYY-MM-DD').
 * - While paused: frozen at `cycle.paused_at_day` (which may be null if paused before start_date).
 * - If `today` is before `start_date`: returns null (cycle hasn't started yet).
 * - If result > `duration_days`: returns the number (> duration_days), signaling cycle completion.
 * - If completed: returns `duration_days`.
 */
export function currentDay(
  cycle: Pick<
    Cycle,
    'start_date' | 'duration_days' | 'status' | 'paused_at_day' | 'day_offset_pauses'
  >,
  today: string
): number | null {
  if (cycle.status === 'paused') {
    return cycle.paused_at_day;
  }
  if (cycle.status === 'completed') {
    return cycle.duration_days;
  }

  const diff = daysBetween(cycle.start_date, today);
  if (diff < 0) {
    return null;
  }

  const day = diff + 1 - cycle.day_offset_pauses;
  if (day < 1) {
    return null;
  }
  return day;
}

/**
 * Compute updated pause offset and status when resuming a paused cycle on `resumeDate`.
 */
export function computeResumeState(
  cycle: Pick<
    Cycle,
    'start_date' | 'status' | 'paused_at_day' | 'paused_on_date' | 'day_offset_pauses'
  >,
  resumeDate: string
): {
  status: 'scheduled' | 'active';
  day_offset_pauses: number;
} {
  if (cycle.status !== 'paused') {
    throw new Error(`Cannot resume cycle with status "${cycle.status}"`);
  }

  if (cycle.paused_at_day !== null && cycle.paused_on_date !== null) {
    const elapsedPaused = Math.max(0, daysBetween(cycle.paused_on_date, resumeDate));
    return {
      status: 'active',
      day_offset_pauses: cycle.day_offset_pauses + elapsedPaused,
    };
  }

  // Paused before start_date
  if (daysBetween(cycle.start_date, resumeDate) < 0) {
    return {
      status: 'scheduled',
      day_offset_pauses: cycle.day_offset_pauses,
    };
  }

  const elapsedSinceStart = Math.max(0, daysBetween(cycle.start_date, resumeDate));
  return {
    status: 'active',
    day_offset_pauses: cycle.day_offset_pauses + elapsedSinceStart,
  };
}

export type DayStatus = 'completed' | 'missed' | 'today_pending' | 'upcoming';

export interface CycleDayState {
  dayNumber: number;
  expectedPesewas: number;
  status: DayStatus;
  scheduledContribution: Contribution | null;
  excessContributions: Contribution[];
}

/**
 * Check if a contribution is active (neither reversed nor a reversal entry).
 */
export function isActiveContribution(c: Contribution): boolean {
  return c.deleted === 0 && c.reversed === 0 && c.reversed_of === null;
}

/**
 * Derive per-day statuses for every day in a cycle.
 * Missing a scheduled day never shifts future days or creates catch-up debt.
 */
export function getCycleDaysState(
  cycle: Cycle,
  contributions: Contribution[],
  today: string
): CycleDayState[] {
  const activeContribs = contributions.filter(
    (c) => c.cycle_id === cycle.id && isActiveContribution(c)
  );
  const dayNumNow = currentDay(cycle, today);

  const states: CycleDayState[] = [];
  for (let day = 1; day <= cycle.duration_days; day++) {
    const scheduled =
      activeContribs.find((c) => c.day_number === day && c.kind === 'scheduled') ?? null;
    const excess = activeContribs.filter(
      (c) => c.day_number === day && c.kind === 'excess'
    );

    let status: DayStatus;
    if (scheduled) {
      status = 'completed';
    } else if (cycle.status === 'completed') {
      status = 'missed';
    } else if (dayNumNow === null) {
      status = 'upcoming';
    } else if (day < dayNumNow) {
      status = 'missed';
    } else if (day === dayNumNow) {
      status = 'today_pending';
    } else {
      status = 'upcoming';
    }

    states.push({
      dayNumber: day,
      expectedPesewas: expectedAmount(cycle.start_amount, cycle.daily_increase, day),
      status,
      scheduledContribution: scheduled,
      excessContributions: excess,
    });
  }

  return states;
}

export type SplitContributionResult =
  | {
      ok: false;
      reason: string;
    }
  | {
      ok: true;
      scheduledPesewas: number;
      excessPesewas: number;
    };

/**
 * Split a user-entered amount against today's expected amount.
 * - Below expected: rejected (does not meet today's target).
 * - Equal to expected: scheduled only.
 * - Above expected: scheduled + separate excess.
 */
export function splitContribution(
  amountPesewas: number,
  expectedPesewas: number
): SplitContributionResult {
  if (!Number.isFinite(amountPesewas) || amountPesewas <= 0) {
    return {
      ok: false,
      reason: 'Enter a valid amount greater than GH₵0.',
    };
  }
  if (amountPesewas < expectedPesewas) {
    return {
      ok: false,
      reason: `Doesn't meet today's ${formatCurrency(expectedPesewas)}`,
    };
  }
  return {
    ok: true,
    scheduledPesewas: expectedPesewas,
    excessPesewas: amountPesewas - expectedPesewas,
  };
}

export interface PlanTotals {
  cycleScheduledPesewas: number;
  cycleExcessPesewas: number;
  cycleTotalPesewas: number;
  lifetimeScheduledPesewas: number;
  lifetimeExcessPesewas: number;
  lifetimeTotalPesewas: number;
}

/**
 * Compute totals for an Increasing Savings plan from its non-reversed contributions.
 */
export function computeIncreasingPlanTotals(
  contributions: Contribution[],
  activeCycleId: string | null
): PlanTotals {
  let cycleScheduledPesewas = 0;
  let cycleExcessPesewas = 0;
  let lifetimeScheduledPesewas = 0;
  let lifetimeExcessPesewas = 0;

  for (const c of contributions) {
    if (!isActiveContribution(c)) continue;
    if (c.kind === 'scheduled') {
      lifetimeScheduledPesewas += c.amount_pesewas;
      if (activeCycleId && c.cycle_id === activeCycleId) {
        cycleScheduledPesewas += c.amount_pesewas;
      }
    } else if (c.kind === 'excess') {
      lifetimeExcessPesewas += c.amount_pesewas;
      if (activeCycleId && c.cycle_id === activeCycleId) {
        cycleExcessPesewas += c.amount_pesewas;
      }
    }
  }

  return {
    cycleScheduledPesewas,
    cycleExcessPesewas,
    cycleTotalPesewas: cycleScheduledPesewas + cycleExcessPesewas,
    lifetimeScheduledPesewas,
    lifetimeExcessPesewas,
    lifetimeTotalPesewas: lifetimeScheduledPesewas + lifetimeExcessPesewas,
  };
}

export interface PriorCycleDaysInfo {
  priorDays: number[];
  todayDayNumber: number | null;
  cycleAlreadyElapsed: boolean;
}

/**
 * Determine which cycle days occurred prior to `today` when a user picks a past
 * start date during Increasing plan creation.
 */
export function getPriorCycleDays(
  startDate: string,
  durationDays: number,
  today: string
): PriorCycleDaysInfo {
  const elapsed = daysBetween(startDate, today);
  if (elapsed <= 0) {
    return {
      priorDays: [],
      todayDayNumber: elapsed === 0 ? 1 : null,
      cycleAlreadyElapsed: false,
    };
  }
  if (elapsed >= durationDays) {
    return {
      priorDays: [],
      todayDayNumber: elapsed + 1,
      cycleAlreadyElapsed: true,
    };
  }
  const priorDays: number[] = [];
  for (let d = 1; d <= elapsed; d++) {
    priorDays.push(d);
  }
  return {
    priorDays,
    todayDayNumber: elapsed + 1,
    cycleAlreadyElapsed: false,
  };
}
