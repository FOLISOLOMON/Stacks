import { daysBetween, toDateString } from './dates';
import { isActiveContribution } from './increasing';
import type { Contribution, ReminderFrequency } from './types';

export interface GoalProgress {
  targetPesewas: number;
  recordedPesewas: number;
  remainingPesewas: number;
  percent: number; // integer or rounded 1 decimal? Let's provide integer floor/round + exact clamped
  achieved: boolean;
}

export interface GoalPacing {
  daysLeft: number;
  timeLeftLabel: string;
  suggestedWeeklyPesewas: number | null;
  isOverdue: boolean;
}

export const WEEKDAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Compute goal progress from target and goal contributions.
 * Contributions above target are allowed; remaining floors at 0 and percent can exceed 100%.
 */
export function computeGoalProgress(
  targetPesewas: number,
  contributions: Contribution[]
): GoalProgress {
  const recordedPesewas = contributions
    .filter((c) => c.owner_type === 'goal' && c.kind === 'goal' && isActiveContribution(c))
    .reduce((sum, c) => sum + c.amount_pesewas, 0);

  const remainingPesewas = Math.max(0, targetPesewas - recordedPesewas);
  const percent =
    targetPesewas > 0 ? Math.floor((recordedPesewas / targetPesewas) * 100) : 0;

  return {
    targetPesewas,
    recordedPesewas,
    remainingPesewas,
    percent,
    achieved: targetPesewas > 0 && recordedPesewas >= targetPesewas,
  };
}

/**
 * Add whole calendar months to a 'YYYY-MM-DD' date string using UTC math,
 * clamping to the last day of the target month when needed (e.g. Jan 31 + 1 mo -> Feb 28).
 */
export function addMonthsToDate(dateStr: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date string: ${dateStr}. Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);

  const totalMonths = year * 12 + monthIdx + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIdx = ((totalMonths % 12) + 12) % 12;
  const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonthIdx + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInMonth);

  const mm = String(targetMonthIdx + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

/**
 * Compute gentle, non-punitive pacing info for a Goal with an optional target date.
 */
export function computeGoalPacing(
  targetDate: string | null,
  remainingPesewas: number,
  achieved: boolean,
  today: string = toDateString()
): GoalPacing | null {
  if (!targetDate) return null;
  const daysLeft = daysBetween(today, targetDate);

  if (achieved) {
    return {
      daysLeft: Math.max(0, daysLeft),
      timeLeftLabel: 'Achieved',
      suggestedWeeklyPesewas: null,
      isOverdue: false,
    };
  }

  if (daysLeft < 0) {
    return {
      daysLeft: 0,
      timeLeftLabel: 'Target date passed',
      suggestedWeeklyPesewas: null,
      isOverdue: true,
    };
  }

  if (daysLeft === 0) {
    return {
      daysLeft: 0,
      timeLeftLabel: 'Due today',
      suggestedWeeklyPesewas: remainingPesewas > 0 ? remainingPesewas : null,
      isOverdue: false,
    };
  }

  let timeLeftLabel: string;
  if (daysLeft >= 330) {
    const years = Math.max(1, Math.round(daysLeft / 365));
    timeLeftLabel = years === 1 ? '~1 yr left' : `~${years} yrs left`;
  } else if (daysLeft >= 45) {
    const mos = Math.max(1, Math.round(daysLeft / 30));
    timeLeftLabel = mos === 1 ? '1 mo left' : `${mos} mos left`;
  } else if (daysLeft >= 14) {
    const wks = Math.max(2, Math.round(daysLeft / 7));
    timeLeftLabel = `${wks} wks left`;
  } else {
    timeLeftLabel = daysLeft === 1 ? '1 day left' : `${daysLeft} days left`;
  }

  const weeksRemaining = Math.max(1, daysLeft / 7);
  const suggestedWeeklyPesewas =
    remainingPesewas > 0 ? Math.ceil(remainingPesewas / weeksRemaining) : 0;

  return {
    daysLeft,
    timeLeftLabel,
    suggestedWeeklyPesewas,
    isOverdue: false,
  };
}

export function parseReminderDays(raw: string | null | undefined): number[] {
  if (!raw) return [];
  const nums = raw
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

export function serializeReminderDays(days: number[] | null | undefined): string | null {
  if (!days || days.length === 0) return null;
  const cleaned = Array.from(
    new Set(days.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))
  ).sort((a, b) => a - b);
  return cleaned.length > 0 ? cleaned.join(',') : null;
}

export function getWeekdayFromIso(isoOrDate: string): number {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoOrDate);
  if (dateOnly) {
    const d = new Date(
      Number(dateOnly[1]),
      Number(dateOnly[2]) - 1,
      Number(dateOnly[3])
    );
    return Number.isNaN(d.getTime()) ? 0 : d.getDay();
  }
  const parsed = new Date(isoOrDate);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getDay();
}

export function getDefaultReminderDays(
  frequency: ReminderFrequency,
  createdAtIso: string
): number[] {
  if (frequency === 'daily' || frequency === 'monthly') {
    return [];
  }
  const createdDow = getWeekdayFromIso(createdAtIso);
  if (frequency === 'twice_weekly') {
    return Array.from(new Set([createdDow, (createdDow + 3) % 7])).sort((a, b) => a - b);
  }
  return [createdDow];
}

export function resolveReminderDays(
  frequency: ReminderFrequency,
  rawDays: string | number[] | null | undefined,
  createdAtIso: string
): number[] {
  if (frequency === 'daily' || frequency === 'monthly') {
    return [];
  }
  const parsed = Array.isArray(rawDays)
    ? Array.from(new Set(rawDays.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))).sort(
        (a, b) => a - b
      )
    : parseReminderDays(rawDays);

  if (parsed.length > 0) {
    return frequency === 'twice_weekly' ? parsed.slice(0, 2) : [parsed[0]];
  }
  return getDefaultReminderDays(frequency, createdAtIso);
}

export function formatReminderScheduleLabel(
  frequency: ReminderFrequency | null,
  rawDays: string | null,
  time: string | null,
  createdAtIso: string
): string {
  const freq = frequency ?? 'weekly';
  const timePart = time ?? '09:00';
  const resolvedDays = resolveReminderDays(freq, rawDays, createdAtIso);
  const daysText = resolvedDays.map((d) => WEEKDAY_NAMES_SHORT[d]).join(', ');

  switch (freq) {
    case 'daily':
      return `Daily · ${timePart}`;
    case 'twice_weekly':
      return `2×/wk (${daysText}) · ${timePart}`;
    case 'weekly':
      return `Weekly (${daysText}) · ${timePart}`;
    case 'biweekly':
      return `Every 2 wks (${daysText}) · ${timePart}`;
    case 'monthly':
      return `Monthly · ${timePart}`;
  }
}
