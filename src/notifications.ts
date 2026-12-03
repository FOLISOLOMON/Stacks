import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform, Vibration } from 'react-native';
import {
  addDays,
  currentDay,
  expectedAmount,
  formatCurrency,
  isActiveContribution,
  toDateString,
} from './domain';
import { getDb } from './db/client';
import { listPlansForReminders, syncAllActivePlanCycles } from './db/repos/plansRepo';
import type { Contribution } from './domain';

const REMINDER_CHANNEL_ID = 'stackz-reminders-v2';
const REMINDER_VIBRATION_PATTERN = [0, 280, 140, 280];

Notifications.setNotificationHandler({
  handleNotification: async () => {
    if (Platform.OS !== 'web') {
      Vibration.vibrate(REMINDER_VIBRATION_PATTERN);
    }
    return {
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    };
  },
});

async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: 'Savings Reminders',
    importance: AndroidImportance.HIGH,
    sound: 'default',
    enableVibrate: true,
    vibrationPattern: REMINDER_VIBRATION_PATTERN,
    lightColor: '#C6FF33',
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    if (Platform.OS === 'web') return false;

    await ensureReminderChannel();

    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;

    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

function parseTimeHHMM(timeStr: string | null): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr ?? '');
  if (!match) return { hour: 9, minute: 0 };
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  return { hour, minute };
}

/**
 * Rebuilds local scheduled reminders for all active Increasing Savings plans
 * that have reminders enabled.
 * - Skips today if today's scheduled contribution is already recorded.
 * - Never creates debt or catch-up notifications.
 */
export async function rescheduleAllReminders(): Promise<void> {
  try {
    if (Platform.OS === 'web') return;

    const today = toDateString();
    await syncAllActivePlanCycles(today);
    await Notifications.cancelAllScheduledNotificationsAsync();

    const plans = await listPlansForReminders();
    if (plans.length === 0) return;

    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;

    await ensureReminderChannel();

    const db = await getDb();
    const now = new Date();

    for (const { plan, latestCycle } of plans) {
      if (!latestCycle) continue;
      if (latestCycle.status === 'completed' || latestCycle.status === 'paused') continue;

      const { hour, minute } = parseTimeHHMM(plan.reminder_time);

      const cycleContribs = await db.getAllAsync<Contribution>(
        `SELECT * FROM contributions
         WHERE owner_type = 'plan' AND owner_id = ? AND cycle_id = ? AND deleted = 0`,
        [plan.id, latestCycle.id]
      );

      // Schedule up to the next 7 upcoming days of the cycle
      for (let offset = 0; offset < 7; offset++) {
        const targetDateStr = addDays(today, offset);
        const dayNum = currentDay(
          {
            ...latestCycle,
            status:
              latestCycle.status === 'scheduled' && targetDateStr >= latestCycle.start_date
                ? 'active'
                : latestCycle.status,
          },
          targetDateStr
        );

        if (dayNum === null || dayNum < 1 || dayNum > latestCycle.duration_days) {
          continue;
        }

        const alreadyCompleted = cycleContribs.some(
          (c) =>
            c.day_number === dayNum &&
            c.kind === 'scheduled' &&
            isActiveContribution(c)
        );
        if (alreadyCompleted) continue;

        const [y, m, d] = targetDateStr.split('-').map(Number);
        const fireDate = new Date(y, m - 1, d, hour, minute, 0, 0);
        if (fireDate.getTime() <= now.getTime()) continue;

        const expected = expectedAmount(
          latestCycle.start_amount,
          latestCycle.daily_increase,
          dayNum
        );

        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'STACKZ Reminder',
            body: `Today's STACKZ amount for ${plan.name}: ${formatCurrency(expected)}`,
            sound: 'default',
            vibrate: REMINDER_VIBRATION_PATTERN,
            data: { planId: plan.id, dayNumber: dayNum },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: fireDate,
            ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
          },
        });
      }
    }
  } catch {
    // Non-fatal on simulators or restricted environments
  }
}

/**
 * Schedule a one-off local test notification in 5 seconds so users can verify
 * device reminder delivery immediately.
 */
export async function sendTestReminderNotification(): Promise<boolean> {
  try {
    if (Platform.OS === 'web') return false;
    const granted = await ensureNotificationPermission();
    if (!granted) return false;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'STACKZ Test Reminder',
        body: 'Notifications are working! Your daily savings reminders will appear like this.',
        sound: 'default',
        vibrate: REMINDER_VIBRATION_PATTERN,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 5,
        repeats: false,
        ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
      },
    });
    return true;
  } catch {
    return false;
  }
}
