import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform, Vibration } from 'react-native';
import {
  addDays,
  addMonthsToDate,
  computeGoalPacing,
  currentDay,
  daysBetween,
  expectedAmount,
  formatCurrency,
  getWeekdayFromIso,
  isActiveContribution,
  resolveReminderDays,
  toDateString,
} from './domain';
import { getDb } from './db/client';
import { listGoalsForReminders } from './db/repos/goalsRepo';
import {
  listFlexiblePlansForReminders,
  listPlansForReminders,
  syncAllActivePlanCycles,
} from './db/repos/plansRepo';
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

    const [plans, flexiblePlans, reminderGoals] = await Promise.all([
      listPlansForReminders(),
      listFlexiblePlansForReminders(),
      listGoalsForReminders(),
    ]);
    if (plans.length === 0 && flexiblePlans.length === 0 && reminderGoals.length === 0) {
      return;
    }

    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;

    await ensureReminderChannel();

    const db = await getDb();
    const now = new Date();

    // 1. Increasing Savings Plans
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

    // 2. Flexible Savings Check-in Reminders
    for (const plan of flexiblePlans) {
      const freq = plan.reminder_frequency === 'twice_weekly' ? 'twice_weekly' : 'weekly';
      const days = resolveReminderDays(freq, plan.reminder_days, plan.created_at);
      const { hour, minute } = parseTimeHHMM(plan.reminder_time);
      const guideSuffix =
        plan.suggested_amount !== null
          ? ` (Guide: ${formatCurrency(plan.suggested_amount)})`
          : '';

      for (let offset = 0; offset < 14; offset++) {
        const targetDateStr = addDays(today, offset);
        const dow = getWeekdayFromIso(targetDateStr);
        if (!days.includes(dow)) continue;

        const [y, m, d] = targetDateStr.split('-').map(Number);
        const fireDate = new Date(y, m - 1, d, hour, minute, 0, 0);
        if (fireDate.getTime() <= now.getTime()) continue;

        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'STACKZ Check-in',
            body: `Do you have any money you'd like to save for ${plan.name} today?${guideSuffix}`,
            sound: 'default',
            vibrate: REMINDER_VIBRATION_PATTERN,
            data: { planId: plan.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: fireDate,
            ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
          },
        });
      }
    }

    // 3. Goal Reminders
    for (const { goal, progress } of reminderGoals) {
      if (progress.achieved) continue;

      const freq = goal.reminder_frequency ?? 'weekly';
      const days = resolveReminderDays(freq, goal.reminder_days, goal.created_at);
      const { hour, minute } = parseTimeHHMM(goal.reminder_time);

      const createdParsed = new Date(goal.created_at);
      const createdDateStr = Number.isNaN(createdParsed.getTime())
        ? today
        : toDateString(createdParsed);

      const targetDateStrings: string[] = [];
      if (freq === 'daily') {
        for (let offset = 0; offset < 7; offset++) {
          targetDateStrings.push(addDays(today, offset));
        }
      } else if (freq === 'weekly' || freq === 'twice_weekly') {
        for (let offset = 0; offset < 21; offset++) {
          const dStr = addDays(today, offset);
          if (days.includes(getWeekdayFromIso(dStr))) {
            targetDateStrings.push(dStr);
          }
        }
      } else if (freq === 'biweekly') {
        const targetDow = days[0] ?? getWeekdayFromIso(createdDateStr);
        for (let offset = 0; offset < 28; offset++) {
          const dStr = addDays(today, offset);
          if (getWeekdayFromIso(dStr) !== targetDow) continue;
          const weeksFromAnchor = Math.floor(Math.abs(daysBetween(createdDateStr, dStr)) / 7);
          if (weeksFromAnchor % 2 === 0) {
            targetDateStrings.push(dStr);
          }
        }
      } else if (freq === 'monthly') {
        const [ty, tm] = today.split('-').map(Number);
        const [cy, cm] = createdDateStr.split('-').map(Number);
        const monthsDiff = Math.max(0, (ty - cy) * 12 + (tm - cm));
        for (let mOff = 0; mOff <= 2; mOff++) {
          const candidate = addMonthsToDate(createdDateStr, monthsDiff + mOff);
          if (candidate >= today && targetDateStrings.length < 2) {
            targetDateStrings.push(candidate);
          }
        }
      }

      for (const targetDateStr of targetDateStrings) {
        const [y, m, d] = targetDateStr.split('-').map(Number);
        const fireDate = new Date(y, m - 1, d, hour, minute, 0, 0);
        if (fireDate.getTime() <= now.getTime()) continue;

        const pacing = computeGoalPacing(
          goal.target_date,
          progress.remainingPesewas,
          false,
          targetDateStr
        );
        const body =
          pacing && pacing.suggestedWeeklyPesewas !== null && !pacing.isOverdue
            ? `${formatCurrency(progress.remainingPesewas)} left · ~${formatCurrency(
                pacing.suggestedWeeklyPesewas
              )}/wk to stay on track (${pacing.timeLeftLabel}).`
            : `${progress.percent}% complete (${formatCurrency(
                progress.remainingPesewas
              )} left). Ready to add a little today?`;

        await Notifications.scheduleNotificationAsync({
          content: {
            title: `STACKZ Goal · ${goal.name}`,
            body,
            sound: 'default',
            vibrate: REMINDER_VIBRATION_PATTERN,
            data: { goalId: goal.id },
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
