import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { AppButton } from '../../components/AppButton';
import { CycleCalendarCard } from '../../components/CycleCalendarCard';
import { FadeInView } from '../../components/FadeInView';
import { NotificationPermissionModal } from '../../components/NotificationPermissionModal';
import { PremiumCalendarModal } from '../../components/PremiumCalendarModal';
import { PremiumTimeModal } from '../../components/PremiumTimeModal';
import { ReminderScheduleSection } from '../../components/ReminderScheduleSection';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SuccessToast } from '../../components/SuccessToast';
import {
  archivePlan,
  getFlexiblePlanDetail,
  getIncreasingPlanDetail,
  pauseIncreasingPlan,
  recordFlexibleContribution,
  recordIncreasingWithAmount,
  recordToday,
  restorePlan,
  resumeIncreasingPlan,
  reverseContribution,
  startNextCycle,
  updateFlexiblePlan,
  updateIncreasingPlanConfig,
  type FlexiblePlanDetail,
  type IncreasingPlanDetail,
} from '../../db';
import {
  addDays,
  formatCurrency,
  formatDisplayDate,
  formatReminderScheduleLabel,
  getWeekdayFromIso,
  MAX_CYCLE_DURATION_DAYS,
  parseCurrencyToPesewas,
  parseReminderDays,
  pesewasToInputString,
  toDateString,
  type Contribution,
  type ReminderFrequency,
} from '../../domain';
import { hapticSelection, hapticSuccess } from '../../haptics';
import { ensureNotificationPermission, rescheduleAllReminders } from '../../notifications';
import { theme } from '../../theme';

export default function PlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [increasingDetail, setIncreasingDetail] = useState<IncreasingPlanDetail | null>(null);
  const [flexibleDetail, setFlexibleDetail] = useState<FlexiblePlanDetail | null>(null);

  // Increasing: custom amount modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customAmountText, setCustomAmountText] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  // Increasing: pick start date for next cycle
  const [nextCycleDateStr, setNextCycleDateStr] = useState(addDays(toDateString(), 1));
  const [showNextCyclePicker, setShowNextCyclePicker] = useState(false);

  // Flexible: add contribution
  const [flexAmountText, setFlexAmountText] = useState('');
  const [flexNoteText, setFlexNoteText] = useState('');

  // Edit modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editStartText, setEditStartText] = useState('');
  const [editIncreaseText, setEditIncreaseText] = useState('');
  const [editDurationText, setEditDurationText] = useState('');
  const [editReminderEnabled, setEditReminderEnabled] = useState(false);
  const [editReminderTime, setEditReminderTime] = useState('09:00');
  const [showEditTimePicker, setShowEditTimePicker] = useState(false);
  const [editSuggestedText, setEditSuggestedText] = useState('');
  const [editFlexReminderEnabled, setEditFlexReminderEnabled] = useState(false);
  const [editFlexReminderFrequency, setEditFlexReminderFrequency] = useState<
    'weekly' | 'twice_weekly'
  >('weekly');
  const [editFlexReminderDays, setEditFlexReminderDays] = useState<number[]>([]);
  const [editFlexReminderTime, setEditFlexReminderTime] = useState('09:00');
  const [permModalOpen, setPermModalOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);
  const [heroScale] = useState(() => new Animated.Value(1));

  function celebrateSave(message: string) {
    hapticSuccess();
    setToastMsg(message);
    setToastKey((k) => k + 1);
    Animated.sequence([
      Animated.spring(heroScale, {
        toValue: 1.025,
        speed: 32,
        bounciness: 6,
        useNativeDriver: true,
      }),
      Animated.spring(heroScale, {
        toValue: 1,
        speed: 24,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const inc = await getIncreasingPlanDetail(id);
      if (inc) {
        setIncreasingDetail(inc);
        setFlexibleDetail(null);
        return;
      }
      const flex = await getFlexiblePlanDetail(id);
      if (flex) {
        setFlexibleDetail(flex);
        setIncreasingDetail(null);
        setFlexAmountText((prev) =>
          prev === '' && flex.plan.suggested_amount !== null
            ? pesewasToInputString(flex.plan.suggested_amount)
            : prev
        );
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleSaveToday() {
    if (!increasingDetail) return;
    setBusy(true);
    try {
      const res = await recordToday(increasingDetail.plan.id);
      if (res.status === 'already_recorded') {
        Alert.alert('Already Recorded', `Day ${res.dayNumber} has already been recorded today.`);
      } else if (res.status === 'rejected') {
        Alert.alert('Cannot Record', res.reason);
      } else {
        await rescheduleAllReminders();
        await load();
        celebrateSave(`+${formatCurrency(res.scheduledPesewas)} recorded for Day ${res.dayNumber}!`);
        return;
      }
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not record contribution.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCustomAmount() {
    if (!increasingDetail) return;
    const pesewas = parseCurrencyToPesewas(customAmountText);
    if (pesewas === null) {
      setCustomError('Enter a valid amount greater than GH₵0.');
      return;
    }

    setBusy(true);
    setCustomError(null);
    try {
      const res = await recordIncreasingWithAmount(increasingDetail.plan.id, pesewas);
      if (res.status === 'rejected') {
        setCustomError(res.reason);
        return;
      }
      setCustomModalOpen(false);
      setCustomAmountText('');
      if (res.status === 'recorded') {
        await rescheduleAllReminders();
        await load();
        celebrateSave(
          `+${formatCurrency(res.scheduledPesewas + res.excessPesewas)} recorded!`
        );
        if (res.excessPesewas > 0) {
          Alert.alert(
            'Saved with Separate Excess',
            `Day ${res.dayNumber} completed with ${formatCurrency(
              res.scheduledPesewas
            )}. The extra ${formatCurrency(res.excessPesewas)} was recorded separately.`
          );
        }
        return;
      }
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not record contribution.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePauseOrResume() {
    if (!increasingDetail) return;
    setBusy(true);
    try {
      if (increasingDetail.plan.status === 'active') {
        await pauseIncreasingPlan(increasingDetail.plan.id);
      } else if (increasingDetail.plan.status === 'paused') {
        await resumeIncreasingPlan(increasingDetail.plan.id);
      }
      await rescheduleAllReminders();
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStartNextCycle(startDate: string) {
    if (!increasingDetail) return;
    setBusy(true);
    try {
      await startNextCycle(increasingDetail.plan.id, startDate);
      await rescheduleAllReminders();
      setShowNextCyclePicker(false);
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not start next cycle.');
    } finally {
      setBusy(false);
    }
  }

  function openEditModal() {
    if (increasingDetail) {
      const p = increasingDetail.plan;
      setEditName(p.name);
      setEditStartText(pesewasToInputString(p.start_amount ?? 100));
      setEditIncreaseText(pesewasToInputString(p.daily_increase ?? 100));
      setEditDurationText(String(p.duration_days ?? 30));
      setEditReminderEnabled(p.reminder_enabled === 1);
      setEditReminderTime(p.reminder_time ?? '09:00');
      setEditModalOpen(true);
    } else if (flexibleDetail) {
      const p = flexibleDetail.plan;
      setEditName(p.name);
      setEditSuggestedText(
        p.suggested_amount !== null ? pesewasToInputString(p.suggested_amount) : ''
      );
      setEditFlexReminderEnabled(p.reminder_enabled === 1);
      setEditFlexReminderFrequency(
        p.reminder_frequency === 'twice_weekly' ? 'twice_weekly' : 'weekly'
      );
      setEditFlexReminderDays(parseReminderDays(p.reminder_days));
      setEditFlexReminderTime(p.reminder_time ?? '09:00');
      setEditModalOpen(true);
    }
  }

  async function handleSaveEdit() {
    setBusy(true);
    try {
      if (increasingDetail) {
        const startP = parseCurrencyToPesewas(editStartText);
        const incP = parseCurrencyToPesewas(editIncreaseText, { allowZero: true });
        const dur = Number.parseInt(editDurationText.trim(), 10);

        if (!editName.trim()) {
          Alert.alert('Invalid Name', 'Plan name is required.');
          return;
        }
        if (startP === null) {
          Alert.alert('Invalid Starting Amount', 'Enter a valid starting amount > GH₵0.');
          return;
        }
        if (incP === null) {
          Alert.alert('Invalid Daily Increase', 'Enter 0 or a valid positive amount.');
          return;
        }
        if (!Number.isInteger(dur) || dur < 1 || dur > MAX_CYCLE_DURATION_DAYS) {
          Alert.alert(
            'Invalid Duration',
            `Duration must be between 1 and ${MAX_CYCLE_DURATION_DAYS} days.`
          );
          return;
        }

        await updateIncreasingPlanConfig(increasingDetail.plan.id, {
          name: editName.trim(),
          startAmountPesewas: startP,
          dailyIncreasePesewas: incP,
          durationDays: dur,
          reminderEnabled: editReminderEnabled,
          reminderTime: editReminderEnabled ? editReminderTime : null,
        });
        await rescheduleAllReminders();
      } else if (flexibleDetail) {
        if (!editName.trim()) {
          Alert.alert('Invalid Name', 'Plan name is required.');
          return;
        }
        let suggested: number | null = null;
        if (editSuggestedText.trim().length > 0) {
          suggested = parseCurrencyToPesewas(editSuggestedText);
          if (suggested === null) {
            Alert.alert('Invalid Amount', 'Leave blank or enter a valid amount > GH₵0.');
            return;
          }
        }
        await updateFlexiblePlan(flexibleDetail.plan.id, {
          name: editName.trim(),
          suggestedAmountPesewas: suggested,
          reminderEnabled: editFlexReminderEnabled,
          reminderFrequency: editFlexReminderEnabled ? editFlexReminderFrequency : null,
          reminderDays: editFlexReminderEnabled ? editFlexReminderDays : null,
          reminderTime: editFlexReminderEnabled ? editFlexReminderTime : null,
        });
        await rescheduleAllReminders();
      }
      setEditModalOpen(false);
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update plan.');
    } finally {
      setBusy(false);
    }
  }

  function handleArchive(planId: string, planName: string) {
    Alert.alert(
      'Archive Plan',
      `Archive "${planName}"? You won't be able to add new contributions, but all historical records and totals will be preserved.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await archivePlan(planId);
              await rescheduleAllReminders();
              router.back();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not archive plan.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  function handleRestore(planId: string, planName: string, type: 'increasing' | 'flexible') {
    Alert.alert(
      'Restore Plan',
      type === 'increasing'
        ? `Restore "${planName}"? It will return to active plans in a paused state so you can choose when to start the next cycle.`
        : `Restore "${planName}" to your active plans?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            setBusy(true);
            try {
              await restorePlan(planId);
              await rescheduleAllReminders();
              await load();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not restore plan.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  function confirmReverse(c: Contribution) {
    Alert.alert(
      'Reverse Contribution',
      `Reverse ${formatCurrency(c.amount_pesewas)}? The original record will stay visible in history as reversed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reverse',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await reverseContribution(c.id);
              await rescheduleAllReminders();
              await load();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not reverse record.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  async function handleAddFlexibleContribution() {
    if (!flexibleDetail) return;
    const pesewas = parseCurrencyToPesewas(flexAmountText);
    if (pesewas === null) {
      Alert.alert('Invalid Amount', 'Enter a valid amount greater than GH₵0.');
      return;
    }

    setBusy(true);
    try {
      await recordFlexibleContribution(flexibleDetail.plan.id, pesewas, flexNoteText);
      setFlexNoteText('');
      if (flexibleDetail.plan.suggested_amount !== null) {
        setFlexAmountText(pesewasToInputString(flexibleDetail.plan.suggested_amount));
      } else {
        setFlexAmountText('');
      }
      await load();
      celebrateSave(`+${formatCurrency(pesewas)} recorded!`);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not record savings.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Plan Details" showBack />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.forest} />
        </View>
      </View>
    );
  }

  if (!increasingDetail && !flexibleDetail) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Plan Details" showBack />
        <View style={styles.centered}>
          <Text style={styles.emptyText}>Plan not found.</Text>
        </View>
      </View>
    );
  }

  // =========================================================================
  // INCREASING SAVINGS VIEW
  // =========================================================================
  if (increasingDetail) {
    const {
      plan,
      latestCycle,
      currentDayNumber,
      todayExpectedPesewas,
      todayCompleted,
      daysState,
      totals,
    } = increasingDetail;

    const isArchived = plan.status === 'archived';
    const isCycleComplete = latestCycle?.status === 'completed';
    const isPausedMidCycle = plan.status === 'paused' && latestCycle?.status === 'paused';
    const isScheduledFuture =
      latestCycle?.status === 'scheduled' ||
      (latestCycle?.status === 'active' && currentDayNumber === null);
    const canRecordToday =
      !isArchived &&
      plan.status === 'active' &&
      latestCycle?.status === 'active' &&
      currentDayNumber !== null &&
      todayExpectedPesewas !== null;

    const tomorrowStr = addDays(toDateString(), 1);
    const completedCount = daysState.filter((d) => d.status === 'completed').length;
    const cycleDur = latestCycle?.duration_days ?? 1;
    const completedPct = Math.min(100, Math.round((completedCount / cycleDur) * 100));

    let currentStreak = 0;
    const streakStartIdx =
      latestCycle?.status === 'completed'
        ? daysState.length - 1
        : currentDayNumber !== null
        ? todayCompleted
          ? currentDayNumber - 1
          : currentDayNumber - 2
        : -1;
    for (let i = Math.min(streakStartIdx, daysState.length - 1); i >= 0; i--) {
      if (daysState[i]?.status === 'completed') {
        currentStreak += 1;
      } else {
        break;
      }
    }

    const statusLabel = isArchived
      ? 'Archived'
      : isCycleComplete
      ? 'Cycle Complete'
      : isPausedMidCycle
      ? 'Paused'
      : isScheduledFuture
      ? 'Scheduled'
      : 'Active';

    return (
      <View style={styles.screen}>
        <ScreenHeader
          title={plan.name}
          subtitle={
            latestCycle
              ? `Cycle ${latestCycle.cycle_number} · ${formatCurrency(
                  latestCycle.start_amount
                )} + ${formatCurrency(latestCycle.daily_increase)}/day`
              : 'Increasing Savings'
          }
          showBack
          rightSlot={
            <Link href={`/plans/${plan.id}/history`} asChild>
              <Pressable style={styles.headerIconBtn}>
                <Ionicons name="time-outline" size={20} color={theme.colors.forest} />
              </Pressable>
            </Link>
          }
        />

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {/* Hero Dark Forest Card */}
          <FadeInView delay={0}>
            <Animated.View
              style={[
                styles.heroCard,
                theme.shadows.floating,
                { transform: [{ scale: heroScale }] },
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.heroStatusGroup}>
                  <View style={styles.heroStatusPill}>
                    <View
                      style={[
                        styles.heroStatusDot,
                        {
                          backgroundColor: isArchived
                            ? theme.colors.textMuted
                            : isCycleComplete || isPausedMidCycle
                            ? theme.colors.accent
                            : theme.colors.lime,
                        },
                      ]}
                    />
                    <Text style={styles.heroStatusText}>{statusLabel}</Text>
                  </View>
                  {currentStreak >= 2 ? (
                    <View style={styles.streakPill}>
                      <Ionicons name="flame" size={13} color={theme.colors.lime} />
                      <Text style={styles.streakPillText}>{currentStreak}-day streak</Text>
                    </View>
                  ) : null}
                </View>
                {latestCycle ? (
                  <Text style={styles.heroMetaRight}>
                    {completedCount}/{latestCycle.duration_days} days saved
                  </Text>
                ) : null}
              </View>

              {canRecordToday && todayExpectedPesewas !== null && currentDayNumber !== null ? (
                <>
                  <Text style={styles.heroOverline}>
                    Day {currentDayNumber} of {latestCycle!.duration_days} · Today&apos;s Target
                  </Text>
                  <Text style={styles.heroAmount}>{formatCurrency(todayExpectedPesewas)}</Text>

                  <AppButton
                    label={todayCompleted ? 'Recorded Today ✓' : "I've Saved Today's Amount"}
                    variant={todayCompleted ? 'emerald' : 'lime'}
                    size="lg"
                    icon={todayCompleted ? 'checkmark-circle' : 'checkmark-circle-outline'}
                    onPress={handleSaveToday}
                    disabled={todayCompleted || busy}
                    style={{ marginTop: 18 }}
                  />

                  {!todayCompleted ? (
                    <Pressable
                      style={styles.customAmountLink}
                      onPress={() => {
                        setCustomAmountText(pesewasToInputString(todayExpectedPesewas));
                        setCustomError(null);
                        setCustomModalOpen(true);
                      }}
                    >
                      <Text style={styles.customAmountLinkText}>Saved a different amount ›</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <View style={{ paddingVertical: 8 }}>
                  <Text style={styles.heroOverline}>Current Cycle Total</Text>
                  <Text style={styles.heroAmount}>
                    {formatCurrency(totals.cycleTotalPesewas)}
                  </Text>
                </View>
              )}
            </Animated.View>
          </FadeInView>

          {/* Scheduled for future */}
          {!isArchived && isScheduledFuture && latestCycle ? (
            <View style={[styles.bannerCard, theme.shadows.card]}>
              <View style={styles.bannerHeader}>
                <Ionicons name="calendar-outline" size={20} color={theme.colors.forest} />
                <Text style={styles.bannerTitle}>
                  Cycle {latestCycle.cycle_number} starts soon
                </Text>
              </View>
              <Text style={styles.bannerText}>
                Day 1 begins on {formatDisplayDate(latestCycle.start_date)} with{' '}
                {formatCurrency(latestCycle.start_amount)}.
              </Text>
            </View>
          ) : null}

          {/* Manually Paused */}
          {!isArchived && isPausedMidCycle && latestCycle ? (
            <View style={[styles.bannerCard, theme.shadows.card]}>
              <View style={styles.bannerHeader}>
                <Ionicons name="pause-circle-outline" size={20} color={theme.colors.accent} />
                <Text style={styles.bannerTitle}>Plan Paused</Text>
              </View>
              <Text style={styles.bannerText}>
                {latestCycle.paused_at_day !== null
                  ? `Paused on Day ${latestCycle.paused_at_day} of ${latestCycle.duration_days}. Resuming will continue directly from Day ${latestCycle.paused_at_day}.`
                  : 'Paused before start date. No missed-day penalties or catch-up payments.'}
              </Text>
              <AppButton
                label="Resume Plan"
                variant="primary"
                size="md"
                onPress={handlePauseOrResume}
                disabled={busy}
              />
            </View>
          ) : null}

          {/* Cycle Completed */}
          {!isArchived && isCycleComplete && latestCycle ? (
            <View style={[styles.bannerCard, theme.shadows.card]}>
              <View style={styles.bannerHeader}>
                <Ionicons name="trophy-outline" size={20} color={theme.colors.accent} />
                <Text style={styles.bannerTitle}>
                  Cycle {latestCycle.cycle_number} Complete
                </Text>
              </View>
              <Text style={styles.bannerText}>
                Start Cycle {latestCycle.cycle_number + 1} whenever you&apos;re ready. It begins
                fresh from {formatCurrency(plan.start_amount ?? 100)}.
              </Text>
              <View style={styles.bannerBtnRow}>
                <AppButton
                  label="Start Tomorrow"
                  variant="primary"
                  size="md"
                  onPress={() => handleStartNextCycle(tomorrowStr)}
                  disabled={busy}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label="Pick a Date"
                  variant="outline"
                  size="md"
                  onPress={() => {
                    setNextCycleDateStr(toDateString());
                    setShowNextCyclePicker(true);
                  }}
                  disabled={busy}
                  style={{ flex: 1 }}
                />
              </View>

              <PremiumCalendarModal
                visible={showNextCyclePicker}
                value={nextCycleDateStr}
                title={`Cycle ${latestCycle.cycle_number + 1} Start Date`}
                minDate={toDateString()}
                highlightDays={plan.duration_days ?? undefined}
                onConfirm={(selectedDateStr) => {
                  setNextCycleDateStr(selectedDateStr);
                  setShowNextCyclePicker(false);
                  handleStartNextCycle(selectedDateStr);
                }}
                onClose={() => setShowNextCyclePicker(false)}
              />
            </View>
          ) : null}

          {/* 3 Bento Totals */}
          <View style={styles.totalsGrid}>
            <View style={[styles.totalBox, theme.shadows.card]}>
              <Text style={styles.totalLabel}>Cycle Total</Text>
              <Text style={styles.totalValue}>{formatCurrency(totals.cycleTotalPesewas)}</Text>
            </View>
            <View style={[styles.totalBox, theme.shadows.card]}>
              <Text style={styles.totalLabel}>Lifetime</Text>
              <Text style={styles.totalValue}>{formatCurrency(totals.lifetimeTotalPesewas)}</Text>
            </View>
            <View style={[styles.totalBox, styles.excessBox, theme.shadows.card]}>
              <Text style={styles.totalLabel}>Excess</Text>
              <Text style={[styles.totalValue, { color: theme.colors.accent }]}>
                {formatCurrency(totals.lifetimeExcessPesewas)}
              </Text>
            </View>
          </View>

          {/* 7-Column Circular Cycle Calendar */}
          {latestCycle ? (
            <FadeInView delay={60}>
              <CycleCalendarCard
                cycle={latestCycle}
                daysState={daysState}
                currentDayNumber={currentDayNumber}
                completedPct={completedPct}
              />
            </FadeInView>
          ) : null}

          {/* Actions Card */}
          <View style={[styles.actionsCard, theme.shadows.card]}>
            <Link href={`/plans/${plan.id}/history`} asChild>
              <Pressable style={styles.actionRow}>
                <View style={styles.actionLeft}>
                  <View style={styles.actionIconCircle}>
                    <Ionicons name="bar-chart-outline" size={18} color={theme.colors.forest} />
                  </View>
                  <Text style={styles.actionRowText}>Cycle History & Audit Records</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </Pressable>
            </Link>

            {!isArchived ? (
              <>
                {!isCycleComplete && plan.status === 'active' ? (
                  <Pressable
                    style={styles.actionRow}
                    onPress={handlePauseOrResume}
                    disabled={busy}
                  >
                    <View style={styles.actionLeft}>
                      <View style={styles.actionIconCircle}>
                        <Ionicons name="pause-outline" size={18} color={theme.colors.accent} />
                      </View>
                      <Text style={styles.actionRowText}>Pause Plan</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
                  </Pressable>
                ) : null}

                <Pressable style={styles.actionRow} onPress={openEditModal}>
                  <View style={styles.actionLeft}>
                    <View style={styles.actionIconCircle}>
                      <Ionicons name="options-outline" size={18} color={theme.colors.forest} />
                    </View>
                    <Text style={styles.actionRowText}>Edit Plan Settings</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
                </Pressable>

                <Pressable
                  style={[styles.actionRow, styles.actionRowLast]}
                  onPress={() => handleArchive(plan.id, plan.name)}
                >
                  <View style={styles.actionLeft}>
                    <View
                      style={[
                        styles.actionIconCircle,
                        { backgroundColor: theme.colors.dangerLight },
                      ]}
                    >
                      <Ionicons name="archive-outline" size={18} color={theme.colors.danger} />
                    </View>
                    <Text style={[styles.actionRowText, { color: theme.colors.danger }]}>
                      Archive Plan
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
                </Pressable>
              </>
            ) : (
              <Pressable
                style={[styles.actionRow, styles.actionRowLast]}
                onPress={() => handleRestore(plan.id, plan.name, 'increasing')}
                disabled={busy}
              >
                <View style={styles.actionLeft}>
                  <View
                    style={[styles.actionIconCircle, { backgroundColor: theme.colors.limeSoft }]}
                  >
                    <Ionicons name="refresh-outline" size={18} color={theme.colors.forest} />
                  </View>
                  <Text style={[styles.actionRowText, { color: theme.colors.forest }]}>
                    Restore Plan
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </Pressable>
            )}
          </View>
        </ScrollView>
        </KeyboardAvoidingView>

        {/* Custom Amount Modal */}
        <Modal
          visible={customModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setCustomModalOpen(false)}
        >
          <KeyboardAvoidingView
            style={styles.modalOverlay}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Saved a Different Amount</Text>
              <Text style={styles.modalSubtitle}>
                Today&apos;s scheduled amount is{' '}
                {todayExpectedPesewas !== null ? formatCurrency(todayExpectedPesewas) : ''}. Any
                extra amount will be recorded separately as Excess.
              </Text>
              <AmountInput
                label="Amount Saved"
                value={customAmountText}
                onChangeText={(t) => {
                  setCustomAmountText(t);
                  setCustomError(null);
                }}
                errorText={customError}
              />
              <View style={styles.modalBtnRow}>
                <AppButton
                  label="Cancel"
                  variant="outline"
                  size="md"
                  onPress={() => setCustomModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label="Save"
                  variant="primary"
                  size="md"
                  onPress={handleSaveCustomAmount}
                  disabled={busy}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Edit Increasing Plan Modal */}
        <Modal
          visible={editModalOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setEditModalOpen(false)}
        >
          <KeyboardAvoidingView
            style={styles.modalOverlay}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView
              contentContainerStyle={styles.modalScrollCenter}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              <View style={styles.modalCard}>
                <Text style={styles.modalTitle}>Edit Plan Settings</Text>
                <View style={styles.noticeBox}>
                  <Ionicons name="information-circle" size={18} color={theme.colors.accent} />
                  <Text style={styles.noticeText}>
                    Changes to starting amount, daily increase, or duration apply from the next
                    cycle. Your current and past cycles stay unchanged.
                  </Text>
                </View>

                <Text style={styles.label}>Plan Name</Text>
                <TextInput
                  style={styles.textInput}
                  value={editName}
                  onChangeText={setEditName}
                />

                <View style={{ height: 12 }} />
                <AmountInput
                  label="Starting Amount (Future Cycles)"
                  value={editStartText}
                  onChangeText={setEditStartText}
                />

                <AmountInput
                  label="Daily Increase (Future Cycles)"
                  value={editIncreaseText}
                  onChangeText={setEditIncreaseText}
                />

                <Text style={styles.label}>Duration (1–30 days)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="number-pad"
                  value={editDurationText}
                  onChangeText={setEditDurationText}
                />

                <View style={styles.editReminderRow}>
                  <Text style={styles.label}>Daily Reminder</Text>
                  <Switch
                    value={editReminderEnabled}
                    onValueChange={async (v) => {
                      if (v) {
                        const granted = await ensureNotificationPermission();
                        if (!granted) setPermModalOpen(true);
                      }
                      setEditReminderEnabled(v);
                    }}
                    trackColor={{ false: theme.colors.border, true: theme.colors.emerald }}
                  />
                </View>

                {editReminderEnabled ? (
                  <>
                    <Pressable
                      style={styles.pickerBtn}
                      onPress={() => setShowEditTimePicker(true)}
                    >
                      <Text style={styles.pickerBtnText}>Reminder time: {editReminderTime}</Text>
                      <Text style={styles.pickerAction}>Change</Text>
                    </Pressable>
                    <PremiumTimeModal
                      visible={showEditTimePicker}
                      value={editReminderTime}
                      onConfirm={(timeStr) => {
                        setEditReminderTime(timeStr);
                        setShowEditTimePicker(false);
                      }}
                      onClose={() => setShowEditTimePicker(false)}
                    />
                  </>
                ) : null}

                <View style={[styles.modalBtnRow, { marginTop: 18 }]}>
                  <AppButton
                    label="Cancel"
                    variant="outline"
                    size="md"
                    onPress={() => setEditModalOpen(false)}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    label="Save"
                    variant="primary"
                    size="md"
                    onPress={handleSaveEdit}
                    disabled={busy}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>

        <SuccessToast message={toastMsg} triggerKey={toastKey} />
        <NotificationPermissionModal
          visible={permModalOpen}
          onClose={() => setPermModalOpen(false)}
          contextLabel="plan"
        />
      </View>
    );
  }

  // =========================================================================
  // FLEXIBLE SAVINGS VIEW
  // =========================================================================
  const flex = flexibleDetail!;
  const isFlexArchived = flex.plan.status === 'archived';

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={flex.plan.name}
        subtitle={
          flex.plan.suggested_amount !== null
            ? `Flexible · Guide ${formatCurrency(flex.plan.suggested_amount)}`
            : 'Flexible Savings · Unrestricted'
        }
        showBack
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <FadeInView delay={0}>
          <Animated.View
            style={[
              styles.heroCard,
              theme.shadows.floating,
              { transform: [{ scale: heroScale }] },
            ]}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.heroStatusPill}>
                <View
                  style={[
                    styles.heroStatusDot,
                    {
                      backgroundColor: isFlexArchived
                        ? theme.colors.textMuted
                        : theme.colors.lime,
                    },
                  ]}
                />
                <Text style={styles.heroStatusText}>
                  {isFlexArchived ? 'Archived' : 'Active'}
                </Text>
              </View>
              <Text style={styles.heroMetaRight}>
                {flex.plan.reminder_enabled === 1 && !isFlexArchived
                  ? formatReminderScheduleLabel(
                      flex.plan.reminder_frequency,
                      flex.plan.reminder_days,
                      flex.plan.reminder_time,
                      flex.plan.created_at
                    )
                  : 'No daily schedule'}
              </Text>
            </View>
            <Text style={styles.heroOverline}>Accumulated Total</Text>
            <Text style={styles.heroAmount}>{formatCurrency(flex.totalPesewas)}</Text>
          </Animated.View>
        </FadeInView>

        <FadeInView delay={60}>
          {!isFlexArchived ? (
            <View style={[styles.card, theme.shadows.card]}>
              <Text style={styles.cardTitle}>Record a Contribution</Text>
              <View style={styles.quickChipsRow}>
                {flex.plan.suggested_amount !== null ? (
                  <Pressable
                    style={[
                      styles.quickChip,
                      flexAmountText === pesewasToInputString(flex.plan.suggested_amount)
                        ? styles.quickChipActive
                        : null,
                    ]}
                    onPress={() => {
                      hapticSelection();
                      setFlexAmountText(pesewasToInputString(flex.plan.suggested_amount!));
                    }}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        flexAmountText === pesewasToInputString(flex.plan.suggested_amount)
                          ? styles.quickChipTextActive
                          : null,
                      ]}
                    >
                      Guide · {formatCurrency(flex.plan.suggested_amount)}
                    </Text>
                  </Pressable>
                ) : null}
                {['10', '20', '50', '100'].map((amt) => {
                  const selected = flexAmountText === amt;
                  return (
                    <Pressable
                      key={amt}
                      style={[styles.quickChip, selected ? styles.quickChipActive : null]}
                      onPress={() => {
                        hapticSelection();
                        setFlexAmountText(amt);
                      }}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          selected ? styles.quickChipTextActive : null,
                        ]}
                      >
                        +GH₵{amt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <AmountInput
                label="Amount"
                value={flexAmountText}
                onChangeText={setFlexAmountText}
                placeholder="0"
              />
              <Text style={styles.label}>Note (Optional)</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Weekend pocket savings"
                placeholderTextColor={theme.colors.textMuted}
                value={flexNoteText}
                onChangeText={setFlexNoteText}
              />
              <AppButton
                label="Record Savings"
                variant="primary"
                size="lg"
                onPress={handleAddFlexibleContribution}
                disabled={busy}
                style={{ marginTop: 14 }}
              />
            </View>
          ) : (
            <View style={[styles.actionsCard, theme.shadows.card]}>
              <Pressable
                style={[styles.actionRow, styles.actionRowLast]}
                onPress={() => handleRestore(flex.plan.id, flex.plan.name, 'flexible')}
                disabled={busy}
              >
                <View style={styles.actionLeft}>
                  <View
                    style={[styles.actionIconCircle, { backgroundColor: theme.colors.limeSoft }]}
                  >
                    <Ionicons name="refresh-outline" size={18} color={theme.colors.forest} />
                  </View>
                  <Text style={[styles.actionRowText, { color: theme.colors.forest }]}>
                    Restore Plan
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </Pressable>
            </View>
          )}
        </FadeInView>

        <View style={[styles.card, theme.shadows.card]}>
          <Text style={styles.cardTitle}>Contribution History</Text>
          {flex.contributions.length === 0 ? (
            <Text style={styles.emptyHistory}>No contributions recorded yet.</Text>
          ) : (
            flex.contributions.map((c, idx) => {
              const isReversed = c.reversed === 1;
              const isLast = idx === flex.contributions.length - 1;
              return (
                <View
                  key={c.id}
                  style={[styles.historyRow, isLast ? { borderBottomWidth: 0 } : null]}
                >
                  <View
                    style={[
                      styles.historyIcon,
                      {
                        backgroundColor: isReversed
                          ? theme.colors.dangerLight
                          : theme.colors.limeSoft,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isReversed ? 'arrow-undo-outline' : 'wallet-outline'}
                      size={18}
                      color={isReversed ? theme.colors.danger : theme.colors.forest}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.historyAmount, isReversed ? styles.reversedText : null]}>
                      {formatCurrency(c.amount_pesewas)}
                      {isReversed ? ' (Reversed)' : ''}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {new Date(c.recorded_at).toLocaleString()}
                      {c.note ? ` · ${c.note}` : ''}
                    </Text>
                  </View>
                  {!isReversed && !isFlexArchived ? (
                    <Pressable style={styles.reverseBtn} onPress={() => confirmReverse(c)}>
                      <Text style={styles.reverseBtnText}>Reverse</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        {!isFlexArchived ? (
          <View style={[styles.actionsCard, theme.shadows.card]}>
            <Pressable style={styles.actionRow} onPress={openEditModal}>
              <View style={styles.actionLeft}>
                <View style={styles.actionIconCircle}>
                  <Ionicons name="options-outline" size={18} color={theme.colors.forest} />
                </View>
                <Text style={styles.actionRowText}>Edit Plan</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
            <Pressable
              style={[styles.actionRow, styles.actionRowLast]}
              onPress={() => handleArchive(flex.plan.id, flex.plan.name)}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[styles.actionIconCircle, { backgroundColor: theme.colors.dangerLight }]}
                >
                  <Ionicons name="archive-outline" size={18} color={theme.colors.danger} />
                </View>
                <Text style={[styles.actionRowText, { color: theme.colors.danger }]}>
                  Archive Plan
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        ) : (
          <View style={[styles.actionsCard, theme.shadows.card]}>
            <Pressable
              style={[styles.actionRow, styles.actionRowLast]}
              onPress={() => handleRestore(flex.plan.id, flex.plan.name, 'flexible')}
              disabled={busy}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[styles.actionIconCircle, { backgroundColor: theme.colors.limeSoft }]}
                >
                  <Ionicons name="refresh-outline" size={18} color={theme.colors.forest} />
                </View>
                <Text style={[styles.actionRowText, { color: theme.colors.forest }]}>
                  Restore Plan
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Edit Flexible Plan Modal */}
      <Modal
        visible={editModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.modalScrollCenter}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Edit Flexible Plan</Text>
              <Text style={styles.label}>Plan Name</Text>
              <TextInput
                style={styles.textInput}
                value={editName}
                onChangeText={setEditName}
              />
              <View style={{ height: 12 }} />
              <AmountInput
                label="Suggested Amount (Optional)"
                value={editSuggestedText}
                onChangeText={setEditSuggestedText}
                placeholder="Blank for none"
              />
              <ReminderScheduleSection
                mode="flexible"
                enabled={editFlexReminderEnabled}
                onToggle={async (v) => {
                  if (v) {
                    const granted = await ensureNotificationPermission();
                    if (!granted) setPermModalOpen(true);
                  }
                  setEditFlexReminderEnabled(v);
                }}
                frequency={editFlexReminderFrequency}
                onChangeFrequency={(f: ReminderFrequency) =>
                  setEditFlexReminderFrequency(f === 'twice_weekly' ? 'twice_weekly' : 'weekly')
                }
                selectedDays={editFlexReminderDays}
                onChangeDays={setEditFlexReminderDays}
                time={editFlexReminderTime}
                onChangeTime={setEditFlexReminderTime}
                fallbackWeekday={getWeekdayFromIso(flex.plan.created_at)}
              />
              <View style={[styles.modalBtnRow, { marginTop: 18 }]}>
                <AppButton
                  label="Cancel"
                  variant="outline"
                  size="md"
                  onPress={() => setEditModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label="Save"
                  variant="primary"
                  size="md"
                  onPress={handleSaveEdit}
                  disabled={busy}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <SuccessToast message={toastMsg} triggerKey={toastKey} />
      <NotificationPermissionModal
        visible={permModalOpen}
        onClose={() => setPermModalOpen(false)}
        contextLabel="plan"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF2EF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 26,
    padding: 20,
    marginBottom: theme.spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  heroStatusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  heroStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.forestMid,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(198,255,51,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  streakPillText: {
    color: theme.colors.lime,
    fontSize: 11.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
  },
  heroStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroStatusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: theme.fonts.medium,
  },
  heroMetaRight: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    fontVariant: ['tabular-nums'],
  },
  heroOverline: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontFamily: theme.fonts.regular,
    marginBottom: 4,
  },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 36,
    fontFamily: theme.fonts.bold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.0,
  },
  customAmountLink: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 4,
  },
  customAmountLinkText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13.5,
    fontFamily: theme.fonts.medium,
  },
  bannerCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: theme.spacing.md,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  bannerTitle: {
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
  },
  bannerText: {
    fontSize: 13.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    lineHeight: 19,
    marginBottom: 12,
  },
  bannerBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  totalsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: theme.spacing.md,
  },
  totalBox: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  excessBox: {
    borderColor: '#FDE68A',
  },
  totalLabel: {
    fontSize: 11,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginBottom: 4,
  },
  totalValue: {
    fontSize: 15.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
    marginBottom: 8,
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  quickChipActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  quickChipText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
  },
  quickChipTextActive: {
    color: theme.colors.lime,
  },
  actionsCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  actionRowLast: {
    borderBottomWidth: 0,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionRowText: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  label: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    fontSize: 15,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  emptyHistory: {
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 12,
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyAmount: {
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  reversedText: {
    textDecorationLine: 'line-through',
    color: theme.colors.textMuted,
  },
  historyMeta: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  reverseBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.dangerLight,
  },
  reverseBtnText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: theme.colors.danger,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13,43,29,0.48)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 26,
    padding: 20,
  },
  modalTitle: {
    fontSize: 19,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.3,
    color: theme.colors.text,
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    lineHeight: 19,
    marginBottom: theme.spacing.md,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: theme.colors.accentLight,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    lineHeight: 17,
  },
  editReminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  pickerBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    marginTop: 8,
  },
  pickerBtnText: {
    fontSize: 14,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  pickerAction: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.emerald,
  },
});
