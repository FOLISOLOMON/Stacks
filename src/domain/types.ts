export type PlanType = 'increasing' | 'flexible';
export type PlanStatus = 'active' | 'paused' | 'archived';
export type CycleStatus = 'scheduled' | 'active' | 'paused' | 'completed';
export type GoalStatus = 'active' | 'archived';
export type ContributionOwnerType = 'plan' | 'goal';
export type ContributionKind = 'scheduled' | 'excess' | 'flexible' | 'goal';
export type ReminderFrequency = 'daily' | 'twice_weekly' | 'weekly' | 'biweekly' | 'monthly';

export interface Plan {
  id: string;
  type: PlanType;
  name: string;
  status: PlanStatus;
  start_amount: number | null; // pesewas
  daily_increase: number | null; // pesewas
  duration_days: number | null; // 1..30
  suggested_amount: number | null; // pesewas
  reminder_enabled: number; // 0 | 1
  reminder_frequency: ReminderFrequency | null;
  reminder_days: string | null; // comma-separated weekday numbers 0..6 (0 = Sun)
  reminder_time: string | null; // 'HH:MM'
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted: number;
}

export interface Cycle {
  id: string;
  plan_id: string;
  cycle_number: number;
  start_amount: number; // pesewas
  daily_increase: number; // pesewas
  duration_days: number; // 1..30
  start_date: string; // 'YYYY-MM-DD'
  status: CycleStatus;
  paused_at_day: number | null;
  paused_on_date: string | null;
  day_offset_pauses: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted: number;
}

export interface Contribution {
  id: string;
  owner_type: ContributionOwnerType;
  owner_id: string;
  cycle_id: string | null;
  day_number: number | null;
  kind: ContributionKind;
  amount_pesewas: number;
  reversed_of: string | null;
  reversed: number; // 0 | 1
  note: string | null;
  recorded_at: string;
  created_at: string;
  updated_at: string;
  deleted: number;
}

export interface Goal {
  id: string;
  name: string;
  target_pesewas: number;
  target_date: string | null; // 'YYYY-MM-DD'
  reminder_enabled: number; // 0 | 1
  reminder_frequency: ReminderFrequency | null;
  reminder_days: string | null; // comma-separated weekday numbers 0..6 (0 = Sun)
  reminder_time: string | null; // 'HH:MM'
  status: GoalStatus;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted: number;
}

export type ActivityType =
  | 'plan_created'
  | 'plan_updated'
  | 'plan_paused'
  | 'plan_resumed'
  | 'plan_archived'
  | 'plan_restored'
  | 'cycle_started'
  | 'cycle_completed'
  | 'contribution_recorded'
  | 'excess_recorded'
  | 'contribution_reversed'
  | 'goal_created'
  | 'goal_updated'
  | 'goal_archived'
  | 'goal_restored';

export interface UserProfile {
  id: string;
  display_name: string;
  initials: string;
  onboarded: number; // 0 | 1
  updated_at: string;
}

export interface ActivityRecord {
  id: string;
  type: ActivityType;
  ref_type: 'plan' | 'goal' | 'cycle';
  ref_id: string;
  ref_name: string;
  amount_pesewas: number | null;
  message: string;
  at: string;
  created_at: string;
  updated_at: string;
  deleted: number;
}
