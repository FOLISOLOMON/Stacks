export const CURRENT_DB_VERSION = 4;

export const MIGRATION_V1_SQL = `
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('increasing', 'flexible')),
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'paused', 'archived')),
  start_amount INTEGER,
  daily_increase INTEGER,
  duration_days INTEGER,
  suggested_amount INTEGER,
  reminder_enabled INTEGER NOT NULL DEFAULT 0,
  reminder_time TEXT,
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cycles (
  id TEXT PRIMARY KEY NOT NULL,
  plan_id TEXT NOT NULL,
  cycle_number INTEGER NOT NULL,
  start_amount INTEGER NOT NULL,
  daily_increase INTEGER NOT NULL,
  duration_days INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('scheduled', 'active', 'paused', 'completed')),
  paused_at_day INTEGER,
  paused_on_date TEXT,
  day_offset_pauses INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (plan_id) REFERENCES plans(id)
);

CREATE INDEX IF NOT EXISTS idx_cycles_plan_id ON cycles(plan_id);

CREATE TABLE IF NOT EXISTS contributions (
  id TEXT PRIMARY KEY NOT NULL,
  owner_type TEXT NOT NULL CHECK(owner_type IN ('plan', 'goal')),
  owner_id TEXT NOT NULL,
  cycle_id TEXT,
  day_number INTEGER,
  kind TEXT NOT NULL CHECK(kind IN ('scheduled', 'excess', 'flexible', 'goal')),
  amount_pesewas INTEGER NOT NULL,
  reversed_of TEXT,
  reversed INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  recorded_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_contributions_owner ON contributions(owner_type, owner_id);
CREATE INDEX IF NOT EXISTS idx_contributions_cycle ON contributions(cycle_id, day_number);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  target_pesewas INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'archived')),
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  ref_type TEXT NOT NULL CHECK(ref_type IN ('plan', 'goal', 'cycle')),
  ref_id TEXT NOT NULL,
  ref_name TEXT NOT NULL,
  amount_pesewas INTEGER,
  message TEXT NOT NULL,
  at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_activity_at ON activity(at DESC);
`;

export const MIGRATION_V2_SQL = `
CREATE TABLE IF NOT EXISTS user_profile (
  id TEXT PRIMARY KEY NOT NULL,
  display_name TEXT NOT NULL,
  initials TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export const MIGRATION_V3_SQL = `
ALTER TABLE user_profile ADD COLUMN onboarded INTEGER NOT NULL DEFAULT 0;
UPDATE user_profile
SET onboarded = 1
WHERE display_name != 'STACKZ Saver'
   OR EXISTS (SELECT 1 FROM plans WHERE deleted = 0 LIMIT 1)
   OR EXISTS (SELECT 1 FROM goals WHERE deleted = 0 LIMIT 1);
`;

export const MIGRATION_V4_SQL = `
ALTER TABLE goals ADD COLUMN target_date TEXT;
ALTER TABLE goals ADD COLUMN reminder_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE goals ADD COLUMN reminder_frequency TEXT;
ALTER TABLE goals ADD COLUMN reminder_days TEXT;
ALTER TABLE goals ADD COLUMN reminder_time TEXT;
ALTER TABLE plans ADD COLUMN reminder_frequency TEXT;
ALTER TABLE plans ADD COLUMN reminder_days TEXT;
`;
