import type { UserProfile } from '../../domain';
import { getDb } from '../client';

const DEFAULT_PROFILE_ID = 'default';
const DEFAULT_DISPLAY_NAME = 'STACKZ Saver';

export function deriveInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return 'SZ';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export async function getProfile(): Promise<UserProfile> {
  const db = await getDb();
  const existing = await db.getFirstAsync<UserProfile>(
    `SELECT * FROM user_profile WHERE id = ?`,
    [DEFAULT_PROFILE_ID]
  );
  if (existing) return existing;

  const [existingPlan, existingGoal] = await Promise.all([
    db.getFirstAsync<{ one: number }>(`SELECT 1 AS one FROM plans WHERE deleted = 0 LIMIT 1`),
    db.getFirstAsync<{ one: number }>(`SELECT 1 AS one FROM goals WHERE deleted = 0 LIMIT 1`),
  ]);
  const onboarded = existingPlan || existingGoal ? 1 : 0;

  const now = new Date().toISOString();
  const initials = deriveInitials(DEFAULT_DISPLAY_NAME);
  await db.runAsync(
    `INSERT OR IGNORE INTO user_profile (id, display_name, initials, onboarded, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [DEFAULT_PROFILE_ID, DEFAULT_DISPLAY_NAME, initials, onboarded, now]
  );

  return {
    id: DEFAULT_PROFILE_ID,
    display_name: DEFAULT_DISPLAY_NAME,
    initials,
    onboarded,
    updated_at: now,
  };
}

export async function updateProfile(displayName: string): Promise<UserProfile> {
  const trimmed = displayName.trim();
  if (!trimmed) {
    throw new Error('Display name cannot be empty.');
  }

  const db = await getDb();
  const now = new Date().toISOString();
  const initials = deriveInitials(trimmed);

  await db.runAsync(
    `INSERT INTO user_profile (id, display_name, initials, onboarded, updated_at)
     VALUES (?, ?, ?, 1, ?)
     ON CONFLICT(id) DO UPDATE SET
       display_name = excluded.display_name,
       initials = excluded.initials,
       onboarded = 1,
       updated_at = excluded.updated_at`,
    [DEFAULT_PROFILE_ID, trimmed, initials, now]
  );

  return {
    id: DEFAULT_PROFILE_ID,
    display_name: trimmed,
    initials,
    onboarded: 1,
    updated_at: now,
  };
}
