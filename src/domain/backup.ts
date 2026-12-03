import type {
  ActivityRecord,
  ActivityType,
  Contribution,
  ContributionKind,
  ContributionOwnerType,
  Cycle,
  CycleStatus,
  Goal,
  GoalStatus,
  Plan,
  PlanStatus,
  PlanType,
  ReminderFrequency,
  UserProfile,
} from './types';

export const STACKZ_BACKUP_FORMAT = 'stackz-backup' as const;
export const STACKZ_BACKUP_VERSION = 1 as const;

export interface StackzBackupData {
  user_profile: UserProfile[];
  plans: Plan[];
  cycles: Cycle[];
  contributions: Contribution[];
  goals: Goal[];
  activity: ActivityRecord[];
}

export interface StackzBackupPayload {
  format: typeof STACKZ_BACKUP_FORMAT;
  version: typeof STACKZ_BACKUP_VERSION;
  exportedAt: string;
  dbVersion: number;
  data: StackzBackupData;
}

export interface BackupSummary {
  plansCount: number;
  cyclesCount: number;
  contributionsCount: number;
  goalsCount: number;
  activityCount: number;
}

export type ParseBackupResult =
  | { ok: true; payload: StackzBackupPayload; summary: BackupSummary }
  | { ok: false; error: string };

const PLAN_TYPES: ReadonlySet<string> = new Set<PlanType>(['increasing', 'flexible']);
const PLAN_STATUSES: ReadonlySet<string> = new Set<PlanStatus>(['active', 'paused', 'archived']);
const CYCLE_STATUSES: ReadonlySet<string> = new Set<CycleStatus>([
  'scheduled',
  'active',
  'paused',
  'completed',
]);
const GOAL_STATUSES: ReadonlySet<string> = new Set<GoalStatus>(['active', 'archived']);
const OWNER_TYPES: ReadonlySet<string> = new Set<ContributionOwnerType>(['plan', 'goal']);
const CONTRIBUTION_KINDS: ReadonlySet<string> = new Set<ContributionKind>([
  'scheduled',
  'excess',
  'flexible',
  'goal',
]);
const REMINDER_FREQUENCIES: ReadonlySet<string> = new Set<ReminderFrequency>([
  'daily',
  'twice_weekly',
  'weekly',
  'biweekly',
  'monthly',
]);
const REF_TYPES: ReadonlySet<string> = new Set(['plan', 'goal', 'cycle']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isIntOrNull(value: unknown): value is number | null {
  return value === null || isInt(value);
}

function validateUserProfile(row: unknown, idx: number): UserProfile | string {
  if (!isRecord(row)) return `Invalid user_profile entry at index ${idx}.`;
  if (
    !isNonEmptyString(row.id) ||
    !isNonEmptyString(row.display_name) ||
    !isNonEmptyString(row.initials) ||
    !isInt(row.onboarded ?? 1) ||
    !isNonEmptyString(row.updated_at)
  ) {
    return `Invalid user_profile fields at index ${idx}.`;
  }
  return {
    id: row.id,
    display_name: row.display_name,
    initials: row.initials,
    onboarded: (row.onboarded ?? 1) as number,
    updated_at: row.updated_at,
  };
}

function validatePlan(row: unknown, idx: number): Plan | string {
  if (!isRecord(row)) return `Invalid plan entry at index ${idx}.`;
  const rawFreq = row.reminder_frequency ?? null;
  if (
    !isNonEmptyString(row.id) ||
    typeof row.type !== 'string' ||
    !PLAN_TYPES.has(row.type) ||
    !isNonEmptyString(row.name) ||
    typeof row.status !== 'string' ||
    !PLAN_STATUSES.has(row.status) ||
    !isIntOrNull(row.start_amount ?? null) ||
    !isIntOrNull(row.daily_increase ?? null) ||
    !isIntOrNull(row.duration_days ?? null) ||
    !isIntOrNull(row.suggested_amount ?? null) ||
    !isInt(row.reminder_enabled ?? 0) ||
    (rawFreq !== null && (typeof rawFreq !== 'string' || !REMINDER_FREQUENCIES.has(rawFreq))) ||
    !isStringOrNull(row.reminder_days ?? null) ||
    !isStringOrNull(row.reminder_time ?? null) ||
    !isStringOrNull(row.archived_at ?? null) ||
    !isNonEmptyString(row.created_at) ||
    !isNonEmptyString(row.updated_at) ||
    !isInt(row.deleted ?? 0)
  ) {
    return `Invalid plan fields at index ${idx}.`;
  }

  return {
    id: row.id,
    type: row.type as PlanType,
    name: row.name,
    status: row.status as PlanStatus,
    start_amount: (row.start_amount ?? null) as number | null,
    daily_increase: (row.daily_increase ?? null) as number | null,
    duration_days: (row.duration_days ?? null) as number | null,
    suggested_amount: (row.suggested_amount ?? null) as number | null,
    reminder_enabled: (row.reminder_enabled ?? 0) as number,
    reminder_frequency: rawFreq as ReminderFrequency | null,
    reminder_days: (row.reminder_days ?? null) as string | null,
    reminder_time: (row.reminder_time ?? null) as string | null,
    archived_at: (row.archived_at ?? null) as string | null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted: (row.deleted ?? 0) as number,
  };
}

function validateCycle(
  row: unknown,
  idx: number,
  planIds: ReadonlySet<string>
): Cycle | string {
  if (!isRecord(row)) return `Invalid cycle entry at index ${idx}.`;
  if (
    !isNonEmptyString(row.id) ||
    !isNonEmptyString(row.plan_id) ||
    !isInt(row.cycle_number) ||
    row.cycle_number < 1 ||
    !isInt(row.start_amount) ||
    !isInt(row.daily_increase) ||
    !isInt(row.duration_days) ||
    row.duration_days < 1 ||
    !isNonEmptyString(row.start_date) ||
    typeof row.status !== 'string' ||
    !CYCLE_STATUSES.has(row.status) ||
    !isIntOrNull(row.paused_at_day ?? null) ||
    !isStringOrNull(row.paused_on_date ?? null) ||
    !isInt(row.day_offset_pauses ?? 0) ||
    !isStringOrNull(row.completed_at ?? null) ||
    !isNonEmptyString(row.created_at) ||
    !isNonEmptyString(row.updated_at) ||
    !isInt(row.deleted ?? 0)
  ) {
    return `Invalid cycle fields at index ${idx}.`;
  }
  if (!planIds.has(row.plan_id)) {
    return `Cycle ${row.id} references missing plan ${row.plan_id}.`;
  }
  return {
    id: row.id,
    plan_id: row.plan_id,
    cycle_number: row.cycle_number,
    start_amount: row.start_amount,
    daily_increase: row.daily_increase,
    duration_days: row.duration_days,
    start_date: row.start_date,
    status: row.status as CycleStatus,
    paused_at_day: (row.paused_at_day ?? null) as number | null,
    paused_on_date: (row.paused_on_date ?? null) as string | null,
    day_offset_pauses: (row.day_offset_pauses ?? 0) as number,
    completed_at: (row.completed_at ?? null) as string | null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted: (row.deleted ?? 0) as number,
  };
}

function validateGoal(row: unknown, idx: number): Goal | string {
  if (!isRecord(row)) return `Invalid goal entry at index ${idx}.`;
  const rawFreq = row.reminder_frequency ?? null;
  if (
    !isNonEmptyString(row.id) ||
    !isNonEmptyString(row.name) ||
    !isInt(row.target_pesewas) ||
    row.target_pesewas <= 0 ||
    !isStringOrNull(row.target_date ?? null) ||
    !isInt(row.reminder_enabled ?? 0) ||
    (rawFreq !== null && (typeof rawFreq !== 'string' || !REMINDER_FREQUENCIES.has(rawFreq))) ||
    !isStringOrNull(row.reminder_days ?? null) ||
    !isStringOrNull(row.reminder_time ?? null) ||
    typeof row.status !== 'string' ||
    !GOAL_STATUSES.has(row.status) ||
    !isStringOrNull(row.archived_at ?? null) ||
    !isNonEmptyString(row.created_at) ||
    !isNonEmptyString(row.updated_at) ||
    !isInt(row.deleted ?? 0)
  ) {
    return `Invalid goal fields at index ${idx}.`;
  }
  return {
    id: row.id,
    name: row.name,
    target_pesewas: row.target_pesewas,
    target_date: (row.target_date ?? null) as string | null,
    reminder_enabled: (row.reminder_enabled ?? 0) as number,
    reminder_frequency: rawFreq as ReminderFrequency | null,
    reminder_days: (row.reminder_days ?? null) as string | null,
    reminder_time: (row.reminder_time ?? null) as string | null,
    status: row.status as GoalStatus,
    archived_at: (row.archived_at ?? null) as string | null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted: (row.deleted ?? 0) as number,
  };
}

function validateContribution(
  row: unknown,
  idx: number,
  planIds: ReadonlySet<string>,
  goalIds: ReadonlySet<string>,
  cycleIds: ReadonlySet<string>
): Contribution | string {
  if (!isRecord(row)) return `Invalid contribution entry at index ${idx}.`;
  if (
    !isNonEmptyString(row.id) ||
    typeof row.owner_type !== 'string' ||
    !OWNER_TYPES.has(row.owner_type) ||
    !isNonEmptyString(row.owner_id) ||
    !isStringOrNull(row.cycle_id ?? null) ||
    !isIntOrNull(row.day_number ?? null) ||
    typeof row.kind !== 'string' ||
    !CONTRIBUTION_KINDS.has(row.kind) ||
    !isInt(row.amount_pesewas) ||
    !isStringOrNull(row.reversed_of ?? null) ||
    !isInt(row.reversed ?? 0) ||
    !isStringOrNull(row.note ?? null) ||
    !isNonEmptyString(row.recorded_at) ||
    !isNonEmptyString(row.created_at) ||
    !isNonEmptyString(row.updated_at) ||
    !isInt(row.deleted ?? 0)
  ) {
    return `Invalid contribution fields at index ${idx}.`;
  }
  if (row.owner_type === 'plan' && !planIds.has(row.owner_id)) {
    return `Contribution ${row.id} references missing plan ${row.owner_id}.`;
  }
  if (row.owner_type === 'goal' && !goalIds.has(row.owner_id)) {
    return `Contribution ${row.id} references missing goal ${row.owner_id}.`;
  }
  if (typeof row.cycle_id === 'string' && !cycleIds.has(row.cycle_id)) {
    return `Contribution ${row.id} references missing cycle ${row.cycle_id}.`;
  }
  return {
    id: row.id,
    owner_type: row.owner_type as ContributionOwnerType,
    owner_id: row.owner_id,
    cycle_id: (row.cycle_id ?? null) as string | null,
    day_number: (row.day_number ?? null) as number | null,
    kind: row.kind as ContributionKind,
    amount_pesewas: row.amount_pesewas,
    reversed_of: (row.reversed_of ?? null) as string | null,
    reversed: (row.reversed ?? 0) as number,
    note: (row.note ?? null) as string | null,
    recorded_at: row.recorded_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted: (row.deleted ?? 0) as number,
  };
}

function validateActivity(row: unknown, idx: number): ActivityRecord | string {
  if (!isRecord(row)) return `Invalid activity entry at index ${idx}.`;
  if (
    !isNonEmptyString(row.id) ||
    !isNonEmptyString(row.type) ||
    typeof row.ref_type !== 'string' ||
    !REF_TYPES.has(row.ref_type) ||
    !isNonEmptyString(row.ref_id) ||
    !isNonEmptyString(row.ref_name) ||
    !isIntOrNull(row.amount_pesewas ?? null) ||
    !isNonEmptyString(row.message) ||
    !isNonEmptyString(row.at) ||
    !isNonEmptyString(row.created_at) ||
    !isNonEmptyString(row.updated_at) ||
    !isInt(row.deleted ?? 0)
  ) {
    return `Invalid activity fields at index ${idx}.`;
  }
  return {
    id: row.id,
    type: row.type as ActivityType,
    ref_type: row.ref_type as 'plan' | 'goal' | 'cycle',
    ref_id: row.ref_id,
    ref_name: row.ref_name,
    amount_pesewas: (row.amount_pesewas ?? null) as number | null,
    message: row.message,
    at: row.at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted: (row.deleted ?? 0) as number,
  };
}

export function serializeBackup(
  data: StackzBackupData,
  dbVersion: number,
  exportedAt = new Date().toISOString()
): string {
  const payload: StackzBackupPayload = {
    format: STACKZ_BACKUP_FORMAT,
    version: STACKZ_BACKUP_VERSION,
    exportedAt,
    dbVersion,
    data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateBackup(rawJson: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Selected file is not valid JSON.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Backup file structure is invalid.' };
  }
  if (parsed.format !== STACKZ_BACKUP_FORMAT) {
    return { ok: false, error: 'This file is not a recognized STACKZ backup.' };
  }
  if (parsed.version !== STACKZ_BACKUP_VERSION) {
    return {
      ok: false,
      error: `Unsupported backup version (${String(parsed.version)}).`,
    };
  }
  if (!isNonEmptyString(parsed.exportedAt) || !isInt(parsed.dbVersion)) {
    return { ok: false, error: 'Backup metadata is missing or invalid.' };
  }
  if (!isRecord(parsed.data)) {
    return { ok: false, error: 'Backup data section is missing.' };
  }

  const rawData = parsed.data;
  const rawProfiles = rawData.user_profile ?? [];
  if (
    !Array.isArray(rawProfiles) ||
    !Array.isArray(rawData.plans) ||
    !Array.isArray(rawData.cycles) ||
    !Array.isArray(rawData.contributions) ||
    !Array.isArray(rawData.goals) ||
    !Array.isArray(rawData.activity)
  ) {
    return { ok: false, error: 'Backup data tables are missing or malformed.' };
  }

  const user_profile: UserProfile[] = [];
  for (let i = 0; i < rawProfiles.length; i++) {
    const res = validateUserProfile(rawProfiles[i], i);
    if (typeof res === 'string') return { ok: false, error: res };
    user_profile.push(res);
  }

  const plans: Plan[] = [];
  const planIds = new Set<string>();
  for (let i = 0; i < rawData.plans.length; i++) {
    const res = validatePlan(rawData.plans[i], i);
    if (typeof res === 'string') return { ok: false, error: res };
    plans.push(res);
    planIds.add(res.id);
  }

  const goals: Goal[] = [];
  const goalIds = new Set<string>();
  for (let i = 0; i < rawData.goals.length; i++) {
    const res = validateGoal(rawData.goals[i], i);
    if (typeof res === 'string') return { ok: false, error: res };
    goals.push(res);
    goalIds.add(res.id);
  }

  const cycles: Cycle[] = [];
  const cycleIds = new Set<string>();
  for (let i = 0; i < rawData.cycles.length; i++) {
    const res = validateCycle(rawData.cycles[i], i, planIds);
    if (typeof res === 'string') return { ok: false, error: res };
    cycles.push(res);
    cycleIds.add(res.id);
  }

  const contributions: Contribution[] = [];
  for (let i = 0; i < rawData.contributions.length; i++) {
    const res = validateContribution(
      rawData.contributions[i],
      i,
      planIds,
      goalIds,
      cycleIds
    );
    if (typeof res === 'string') return { ok: false, error: res };
    contributions.push(res);
  }

  const activity: ActivityRecord[] = [];
  for (let i = 0; i < rawData.activity.length; i++) {
    const res = validateActivity(rawData.activity[i], i);
    if (typeof res === 'string') return { ok: false, error: res };
    activity.push(res);
  }

  const payload: StackzBackupPayload = {
    format: STACKZ_BACKUP_FORMAT,
    version: STACKZ_BACKUP_VERSION,
    exportedAt: parsed.exportedAt,
    dbVersion: parsed.dbVersion,
    data: {
      user_profile,
      plans,
      cycles,
      contributions,
      goals,
      activity,
    },
  };

  return {
    ok: true,
    payload,
    summary: {
      plansCount: plans.filter((p) => p.deleted === 0).length,
      cyclesCount: cycles.filter((c) => c.deleted === 0).length,
      contributionsCount: contributions.filter((c) => c.deleted === 0 && c.reversed === 0).length,
      goalsCount: goals.filter((g) => g.deleted === 0).length,
      activityCount: activity.filter((a) => a.deleted === 0).length,
    },
  };
}
