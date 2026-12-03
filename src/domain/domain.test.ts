import {
  buildSchedule,
  computeIncreasingPlanTotals,
  computeResumeState,
  currentDay,
  expectedAmount,
  getCycleDaysState,
  getPriorCycleDays,
  splitContribution,
} from './increasing';
import { formatCurrency, parseCurrencyToPesewas } from './money';
import { parseAndValidateBackup, serializeBackup } from './backup';
import {
  addMonthsToDate,
  computeGoalPacing,
  computeGoalProgress,
  resolveReminderDays,
} from './goals';
import type { Contribution, Cycle, Goal, Plan } from './types';

function makeCycle(overrides: Partial<Cycle> = {}): Cycle {
  return {
    id: 'cycle-1',
    plan_id: 'plan-1',
    cycle_number: 1,
    start_amount: 100, // GH₵1
    daily_increase: 100, // GH₵1
    duration_days: 7,
    start_date: '2026-12-01',
    status: 'active',
    paused_at_day: null,
    paused_on_date: null,
    day_offset_pauses: 0,
    completed_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    deleted: 0,
    ...overrides,
  };
}

function makeContribution(overrides: Partial<Contribution> = {}): Contribution {
  return {
    id: 'contrib-1',
    owner_type: 'plan',
    owner_id: 'plan-1',
    cycle_id: 'cycle-1',
    day_number: 1,
    kind: 'scheduled',
    amount_pesewas: 100,
    reversed_of: null,
    reversed: 0,
    note: null,
    recorded_at: '2026-12-01T10:00:00Z',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    deleted: 0,
    ...overrides,
  };
}

describe('STACKZ currency formatting and parsing', () => {
  it('formats whole cedis without decimals and fractional cedis with 2 decimals', () => {
    expect(formatCurrency(100)).toBe('GH₵1');
    expect(formatCurrency(500)).toBe('GH₵5');
    expect(formatCurrency(550)).toBe('GH₵5.50');
    expect(formatCurrency(505)).toBe('GH₵5.05');
    expect(formatCurrency(800000)).toBe('GH₵8,000');
    expect(formatCurrency(0)).toBe('GH₵0');
  });

  it('parses valid cedi strings to pesewas and rejects invalid ones', () => {
    expect(parseCurrencyToPesewas('5')).toBe(500);
    expect(parseCurrencyToPesewas('5.5')).toBe(550);
    expect(parseCurrencyToPesewas('5.50')).toBe(550);
    expect(parseCurrencyToPesewas('1,200.25')).toBe(120025);
    expect(parseCurrencyToPesewas('0')).toBeNull();
    expect(parseCurrencyToPesewas('0', { allowZero: true })).toBe(0);
    expect(parseCurrencyToPesewas('-5')).toBeNull();
    expect(parseCurrencyToPesewas('1.234')).toBeNull();
    expect(parseCurrencyToPesewas('abc')).toBeNull();
  });
});

describe('Increasing Savings schedule formula', () => {
  it('calculates GH₵1 start + GH₵1 daily increase for 7 days', () => {
    const schedule = buildSchedule(100, 100, 7);
    expect(schedule.map((d) => d.expectedPesewas)).toEqual([
      100, 200, 300, 400, 500, 600, 700,
    ]);
  });

  it('calculates GH₵2 start + GH₵2 daily increase for 7 days', () => {
    const schedule = buildSchedule(200, 200, 7);
    expect(schedule.map((d) => d.expectedPesewas)).toEqual([
      200, 400, 600, 800, 1000, 1200, 1400,
    ]);
  });

  it('allows 0 daily increase (flat daily target)', () => {
    expect(expectedAmount(500, 0, 1)).toBe(500);
    expect(expectedAmount(500, 0, 10)).toBe(500);
  });
});

describe('Start date & Day 1 numbering', () => {
  it('treats Dec 10 start date as Day 1, Dec 11 as Day 2, Dec 12 as Day 3', () => {
    const cycle = makeCycle({ start_date: '2026-12-10', duration_days: 14 });
    expect(currentDay(cycle, '2026-12-09')).toBeNull();
    expect(currentDay(cycle, '2026-12-10')).toBe(1);
    expect(currentDay(cycle, '2026-12-11')).toBe(2);
    expect(currentDay(cycle, '2026-12-12')).toBe(3);
  });

  it('returns > duration_days once cycle duration has elapsed', () => {
    const cycle = makeCycle({ start_date: '2026-12-01', duration_days: 7 });
    expect(currentDay(cycle, '2026-12-07')).toBe(7);
    expect(currentDay(cycle, '2026-12-08')).toBe(8);
  });
});

describe('Missed days never shift the schedule or create debt', () => {
  it('keeps Day 4 expected amount at GH₵4 even when Day 3 is missed', () => {
    const cycle = makeCycle({
      start_date: '2026-12-01',
      start_amount: 100,
      daily_increase: 100,
      duration_days: 7,
    });
    const contributions: Contribution[] = [
      makeContribution({ id: 'c1', day_number: 1, amount_pesewas: 100 }),
      makeContribution({ id: 'c2', day_number: 2, amount_pesewas: 200 }),
      // Day 3 missed
    ];

    const states = getCycleDaysState(cycle, contributions, '2026-12-04');
    expect(states[0].status).toBe('completed');
    expect(states[1].status).toBe('completed');
    expect(states[2].status).toBe('missed');
    expect(states[2].expectedPesewas).toBe(300);
    expect(states[3].status).toBe('today_pending');
    expect(states[3].expectedPesewas).toBe(400); // Still GH₵4!
    expect(states[4].status).toBe('upcoming');
    expect(states[4].expectedPesewas).toBe(500);
  });
});

describe('Contribution splitting (above/below/equal to expected)', () => {
  it('rejects GH₵3 when GH₵5 is expected', () => {
    const res = splitContribution(300, 500);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toContain('GH₵5');
    }
  });

  it('records GH₵5 scheduled with 0 excess when GH₵5 is expected', () => {
    const res = splitContribution(500, 500);
    expect(res).toEqual({
      ok: true,
      scheduledPesewas: 500,
      excessPesewas: 0,
    });
  });

  it('splits GH₵7 into GH₵5 scheduled and GH₵2 separate excess', () => {
    const res = splitContribution(700, 500);
    expect(res).toEqual({
      ok: true,
      scheduledPesewas: 500,
      excessPesewas: 200,
    });
  });
});

describe('Pause and resume continues from the exact scheduled day', () => {
  it('freezes at paused_at_day and resumes on the same scheduled day', () => {
    // Started Dec 1. On Dec 3, it is Day 3. User pauses on Dec 3.
    const pausedCycle = makeCycle({
      start_date: '2026-12-01',
      duration_days: 7,
      status: 'paused',
      paused_at_day: 3,
      paused_on_date: '2026-12-03',
      day_offset_pauses: 0,
    });

    // While paused on Dec 5, currentDay remains 3
    expect(currentDay(pausedCycle, '2026-12-05')).toBe(3);

    // User resumes on Dec 6 (3 calendar days paused)
    const resumed = computeResumeState(pausedCycle, '2026-12-06');
    expect(resumed).toEqual({
      status: 'active',
      day_offset_pauses: 3,
    });

    const activeCycle = makeCycle({
      ...pausedCycle,
      status: resumed.status,
      paused_at_day: null,
      paused_on_date: null,
      day_offset_pauses: resumed.day_offset_pauses,
    });

    // On Dec 6 (resume day), it is still Day 3!
    expect(currentDay(activeCycle, '2026-12-06')).toBe(3);
    // On Dec 7, it advances to Day 4!
    expect(currentDay(activeCycle, '2026-12-07')).toBe(4);
  });
});

describe('Cycle totals, excess separation, and cycle snapshots', () => {
  it('separates cycle total, lifetime total, and excess total, ignoring reversed records', () => {
    const contributions: Contribution[] = [
      makeContribution({ id: 'c1', cycle_id: 'cycle-1', kind: 'scheduled', amount_pesewas: 100 }),
      makeContribution({ id: 'c2', cycle_id: 'cycle-1', kind: 'scheduled', amount_pesewas: 200 }),
      makeContribution({ id: 'c3', cycle_id: 'cycle-2', kind: 'scheduled', amount_pesewas: 100 }),
      makeContribution({ id: 'c4', cycle_id: 'cycle-2', kind: 'excess', amount_pesewas: 200 }),
      makeContribution({
        id: 'c5',
        cycle_id: 'cycle-2',
        kind: 'scheduled',
        amount_pesewas: 500,
        reversed: 1,
      }),
      makeContribution({
        id: 'c6',
        cycle_id: 'cycle-2',
        kind: 'scheduled',
        amount_pesewas: -500,
        reversed_of: 'c5',
      }),
    ];

    const totals = computeIncreasingPlanTotals(contributions, 'cycle-2');
    expect(totals.cycleScheduledPesewas).toBe(100);
    expect(totals.cycleExcessPesewas).toBe(200);
    expect(totals.cycleTotalPesewas).toBe(300);
    expect(totals.lifetimeScheduledPesewas).toBe(400);
    expect(totals.lifetimeExcessPesewas).toBe(200);
    expect(totals.lifetimeTotalPesewas).toBe(600);
  });

  it('new cycle starts at Day 1 with its own snapshotted config while old cycle keeps old config', () => {
    const cycle1 = makeCycle({
      id: 'cycle-1',
      cycle_number: 1,
      start_amount: 100,
      daily_increase: 100,
      duration_days: 30,
      status: 'completed',
    });
    const cycle2 = makeCycle({
      id: 'cycle-2',
      cycle_number: 2,
      start_amount: 200,
      daily_increase: 200,
      duration_days: 14,
      start_date: '2027-01-01',
      status: 'active',
    });

    // Cycle 1 Day 1 remains GH₵1 and Day 30 remains GH₵30
    expect(expectedAmount(cycle1.start_amount, cycle1.daily_increase, 1)).toBe(100);
    expect(expectedAmount(cycle1.start_amount, cycle1.daily_increase, 30)).toBe(3000);
    // Cycle 2 Day 1 starts fresh at GH₵2 (not GH₵31)
    expect(expectedAmount(cycle2.start_amount, cycle2.daily_increase, 1)).toBe(200);
  });
});

describe('Goals progress calculation', () => {
  it('computes 25% progress for GH₵2,000 recorded out of GH₵8,000 target', () => {
    const contributions: Contribution[] = [
      makeContribution({
        id: 'g1',
        owner_type: 'goal',
        owner_id: 'goal-1',
        cycle_id: null,
        day_number: null,
        kind: 'goal',
        amount_pesewas: 200000,
      }),
    ];

    const progress = computeGoalProgress(800000, contributions);
    expect(progress).toEqual({
      targetPesewas: 800000,
      recordedPesewas: 200000,
      remainingPesewas: 600000,
      percent: 25,
      achieved: false,
    });
  });

  it('allows contributions beyond target and marks goal achieved with 0 remaining', () => {
    const contributions: Contribution[] = [
      makeContribution({
        id: 'g1',
        owner_type: 'goal',
        owner_id: 'goal-1',
        cycle_id: null,
        day_number: null,
        kind: 'goal',
        amount_pesewas: 900000,
      }),
    ];

    const progress = computeGoalProgress(800000, contributions);
    expect(progress).toEqual({
      targetPesewas: 800000,
      recordedPesewas: 900000,
      remainingPesewas: 0,
      percent: 112,
      achieved: true,
    });
  });
});

describe('Prior cycle days for already-started savers', () => {
  it('returns prior days 1..7 and today as Day 8 when started 7 days ago on a 30-day cycle', () => {
    const info = getPriorCycleDays('2026-11-25', 30, '2026-12-02');
    expect(info).toEqual({
      priorDays: [1, 2, 3, 4, 5, 6, 7],
      todayDayNumber: 8,
      cycleAlreadyElapsed: false,
    });
  });

  it('returns empty priorDays when starting today or in the future', () => {
    expect(getPriorCycleDays('2026-12-02', 30, '2026-12-02')).toEqual({
      priorDays: [],
      todayDayNumber: 1,
      cycleAlreadyElapsed: false,
    });
    expect(getPriorCycleDays('2026-12-10', 30, '2026-12-02')).toEqual({
      priorDays: [],
      todayDayNumber: null,
      cycleAlreadyElapsed: false,
    });
  });

  it('flags cycleAlreadyElapsed when start date is >= durationDays in the past', () => {
    const info = getPriorCycleDays('2026-11-01', 14, '2026-12-02');
    expect(info.cycleAlreadyElapsed).toBe(true);
    expect(info.priorDays).toEqual([]);
  });
});

describe('Backup serialization and validation', () => {
  it('round-trips a valid backup and returns accurate counts', () => {
    const plan: Plan = {
      id: 'plan-1',
      type: 'increasing',
      name: '30-Day Challenge',
      status: 'active',
      start_amount: 100,
      daily_increase: 100,
      duration_days: 30,
      suggested_amount: null,
      reminder_enabled: 0,
      reminder_frequency: null,
      reminder_days: null,
      reminder_time: null,
      archived_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      deleted: 0,
    };
    const cycle = makeCycle();
    const goal: Goal = {
      id: 'goal-1',
      name: 'Laptop',
      target_pesewas: 500000,
      target_date: null,
      reminder_enabled: 0,
      reminder_frequency: null,
      reminder_days: null,
      reminder_time: null,
      status: 'active',
      archived_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      deleted: 0,
    };
    const contrib = makeContribution({
      id: 'c1',
      owner_type: 'plan',
      owner_id: 'plan-1',
      cycle_id: 'cycle-1',
    });

    const json = serializeBackup(
      {
        user_profile: [
          {
            id: 'default',
            display_name: 'Kwame',
            initials: 'KW',
            onboarded: 1,
            updated_at: '2026-12-01T00:00:00Z',
          },
        ],
        plans: [plan],
        cycles: [cycle],
        contributions: [contrib],
        goals: [goal],
        activity: [],
      },
      2,
      '2026-12-03T01:00:00Z'
    );

    const parsed = parseAndValidateBackup(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.summary).toEqual({
        plansCount: 1,
        cyclesCount: 1,
        contributionsCount: 1,
        goalsCount: 1,
        activityCount: 0,
      });
      expect(parsed.payload.data.plans[0].name).toBe('30-Day Challenge');
    }
  });

  it('defaults onboarded to 1 for older backups lacking the onboarded field', () => {
    const legacyJson = JSON.stringify({
      format: 'stackz-backup',
      version: 1,
      exportedAt: '2026-12-03T00:00:00Z',
      dbVersion: 2,
      data: {
        user_profile: [
          {
            id: 'default',
            display_name: 'Legacy User',
            initials: 'LU',
            updated_at: '2026-12-01T00:00:00Z',
          },
        ],
        plans: [],
        cycles: [],
        contributions: [],
        goals: [],
        activity: [],
      },
    });
    const parsed = parseAndValidateBackup(legacyJson);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.data.user_profile[0].onboarded).toBe(1);
    }
  });

  it('rejects malformed JSON', () => {
    const res = parseAndValidateBackup('{not-json');
    expect(res.ok).toBe(false);
  });

  it('rejects wrong backup format or unsupported version', () => {
    const wrongFormat = JSON.stringify({
      format: 'other-app',
      version: 1,
      exportedAt: '2026-12-03T00:00:00Z',
      dbVersion: 2,
      data: { user_profile: [], plans: [], cycles: [], contributions: [], goals: [], activity: [] },
    });
    expect(parseAndValidateBackup(wrongFormat).ok).toBe(false);

    const wrongVersion = JSON.stringify({
      format: 'stackz-backup',
      version: 99,
      exportedAt: '2026-12-03T00:00:00Z',
      dbVersion: 2,
      data: { user_profile: [], plans: [], cycles: [], contributions: [], goals: [], activity: [] },
    });
    expect(parseAndValidateBackup(wrongVersion).ok).toBe(false);
  });

  it('rejects orphan cycles referencing missing plans', () => {
    const orphanJson = serializeBackup(
      {
        user_profile: [],
        plans: [],
        cycles: [makeCycle({ plan_id: 'missing-plan' })],
        contributions: [],
        goals: [],
        activity: [],
      },
      2
    );
    const res = parseAndValidateBackup(orphanJson);
    expect(res.ok).toBe(false);
  });

  it('defaults v4 duration and reminder fields when importing an older backup', () => {
    const legacyV3Json = JSON.stringify({
      format: 'stackz-backup',
      version: 1,
      exportedAt: '2026-12-03T00:00:00Z',
      dbVersion: 3,
      data: {
        user_profile: [],
        plans: [
          {
            id: 'flex-1',
            type: 'flexible',
            name: 'Side Hustle',
            status: 'active',
            start_amount: null,
            daily_increase: null,
            duration_days: null,
            suggested_amount: 5000,
            reminder_enabled: 0,
            reminder_time: null,
            archived_at: null,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
            deleted: 0,
          },
        ],
        cycles: [],
        contributions: [],
        goals: [
          {
            id: 'goal-old',
            name: 'Old Phone Goal',
            target_pesewas: 200000,
            status: 'active',
            archived_at: null,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
            deleted: 0,
          },
        ],
        activity: [],
      },
    });
    const parsed = parseAndValidateBackup(legacyV3Json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.data.plans[0].reminder_frequency).toBeNull();
      expect(parsed.payload.data.plans[0].reminder_days).toBeNull();
      expect(parsed.payload.data.goals[0].target_date).toBeNull();
      expect(parsed.payload.data.goals[0].reminder_enabled).toBe(0);
    }
  });
});

describe('Goal duration pacing and weekday reminder resolution', () => {
  it('adds calendar months accurately with end-of-month clamping', () => {
    expect(addMonthsToDate('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsToDate('2026-12-03', 4)).toBe('2027-04-03');
    expect(addMonthsToDate('2026-12-03', 12)).toBe('2027-12-03');
  });

  it('computes gentle pacing for active, achieved, and past-target goals', () => {
    // 28 days left = 4 weeks; GH₵400 remaining -> GH₵100/week
    const active = computeGoalPacing('2026-12-31', 40000, false, '2026-12-03');
    expect(active).toEqual({
      daysLeft: 28,
      timeLeftLabel: '4 wks left',
      suggestedWeeklyPesewas: 10000,
      isOverdue: false,
    });

    const achieved = computeGoalPacing('2026-12-31', 0, true, '2026-12-03');
    expect(achieved).toEqual({
      daysLeft: 28,
      timeLeftLabel: 'Achieved',
      suggestedWeeklyPesewas: null,
      isOverdue: false,
    });

    const overdue = computeGoalPacing('2026-12-01', 15000, false, '2026-12-03');
    expect(overdue).toEqual({
      daysLeft: 0,
      timeLeftLabel: 'Target date passed',
      suggestedWeeklyPesewas: null,
      isOverdue: true,
    });
  });

  it('uses user-chosen weekdays or falls back to the creation weekday', () => {
    // 2026-12-03 is a Thursday (weekday 4)
    expect(resolveReminderDays('weekly', [1], '2026-12-03T10:00:00Z')).toEqual([1]);
    expect(resolveReminderDays('twice_weekly', '2,5', '2026-12-03T10:00:00Z')).toEqual([2, 5]);
    // Unselected -> falls back to Thursday (4), and for twice_weekly Thursday (4) + Sunday (0)
    expect(resolveReminderDays('weekly', [], '2026-12-03T10:00:00Z')).toEqual([4]);
    expect(resolveReminderDays('twice_weekly', null, '2026-12-03T10:00:00Z')).toEqual([0, 4]);
    expect(resolveReminderDays('daily', [1, 3], '2026-12-03T10:00:00Z')).toEqual([]);
  });
});
