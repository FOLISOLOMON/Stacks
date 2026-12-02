import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { FooterNote } from '../../components/FooterNote';
import { PremiumCalendarModal } from '../../components/PremiumCalendarModal';
import { PremiumTimeModal } from '../../components/PremiumTimeModal';
import { ScreenHeader } from '../../components/ScreenHeader';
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
  MAX_CYCLE_DURATION_DAYS,
  parseCurrencyToPesewas,
  pesewasToInputString,
  toDateString,
  type Contribution,
} from '../../domain';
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

  const [busy, setBusy] = useState(false);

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
        if (res.excessPesewas > 0) {
          Alert.alert(
            'Saved with Separate Excess',
            `Day ${res.dayNumber} completed with ${formatCurrency(
              res.scheduledPesewas
            )}. The extra ${formatCurrency(res.excessPesewas)} was recorded separately.`
          );
        }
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
        });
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

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Hero Dark Forest Card */}
          <View style={[styles.heroCard, theme.shadows.floating]}>
            <View style={styles.heroTopRow}>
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

                <Pressable
                  style={({ pressed }) => [
                    styles.limeCtaBtn,
                    todayCompleted ? styles.emeraldDoneBtn : null,
                    busy ? { opacity: 0.8 } : null,
                    pressed ? { opacity: 0.9 } : null,
                  ]}
                  onPress={handleSaveToday}
                  disabled={todayCompleted || busy}
                >
                  <Ionicons
                    name={todayCompleted ? 'checkmark-circle' : 'checkmark-circle-outline'}
                    size={20}
                    color={todayCompleted ? '#FFFFFF' : theme.colors.forest}
                  />
                  <Text
                    style={[
                      styles.limeCtaText,
                      todayCompleted ? { color: '#FFFFFF' } : null,
                    ]}
                  >
                    {todayCompleted ? 'Recorded Today ✓' : "I've Saved Today's Amount"}
                  </Text>
                </Pressable>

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
          </View>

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
              <Pressable
                style={styles.forestBtn}
                onPress={handlePauseOrResume}
                disabled={busy}
              >
                <Text style={styles.forestBtnText}>Resume Plan</Text>
              </Pressable>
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
                <Pressable
                  style={[styles.forestBtn, { flex: 1 }]}
                  onPress={() => handleStartNextCycle(tomorrowStr)}
                  disabled={busy}
                >
                  <Text style={styles.forestBtnText}>Start Tomorrow</Text>
                </Pressable>
                <Pressable
                  style={[styles.outlineBtn, { flex: 1 }]}
                  onPress={() => {
                    setNextCycleDateStr(toDateString());
                    setShowNextCyclePicker(true);
                  }}
                  disabled={busy}
                >
                  <Text style={styles.outlineBtnText}>Pick a Date</Text>
                </Pressable>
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

          {/* Day Grid Card */}
          {latestCycle ? (
            <View style={[styles.card, theme.shadows.card]}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardTitle}>
                  Cycle {latestCycle.cycle_number} Schedule
                </Text>
                <Text style={styles.cardPctBadge}>{completedPct}%</Text>
              </View>

              <View style={styles.cycleProgressTrack}>
                <View style={[styles.cycleProgressFill, { width: `${completedPct}%` }]} />
              </View>

              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.colors.lime }]} />
                  <Text style={styles.legendLabel}>Done</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.colors.forest }]} />
                  <Text style={styles.legendLabel}>Today</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.colors.surfaceMuted }]} />
                  <Text style={styles.legendLabel}>Missed</Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      {
                        backgroundColor: theme.colors.surface,
                        borderWidth: 1,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  />
                  <Text style={styles.legendLabel}>Upcoming</Text>
                </View>
              </View>

              <View style={styles.dayGrid}>
                {daysState.map((d) => {
                  const isDone = d.status === 'completed';
                  const isMissed = d.status === 'missed';
                  const isToday = d.status === 'today_pending';
                  return (
                    <View
                      key={d.dayNumber}
                      style={[
                        styles.dayCell,
                        isDone
                          ? styles.dayCellDone
                          : isToday
                          ? styles.dayCellToday
                          : isMissed
                          ? styles.dayCellMissed
                          : styles.dayCellUpcoming,
                      ]}
                    >
                      <View style={styles.dayCellTop}>
                        <Text
                          style={[
                            styles.dayCellNum,
                            isDone ? { color: theme.colors.forest } : null,
                            isToday ? { color: theme.colors.lime } : null,
                          ]}
                        >
                          D{d.dayNumber}
                        </Text>
                        {isDone ? (
                          <Ionicons name="checkmark-circle" size={12} color={theme.colors.success} />
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.dayCellAmount,
                          isToday ? { color: '#FFFFFF' } : null,
                          isMissed ? { color: theme.colors.missedText } : null,
                        ]}
                      >
                        {formatCurrency(d.expectedPesewas)}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <Text style={styles.gridLegend}>
                Missed days stay missed without debt or shifting future targets.
              </Text>
            </View>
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

          <FooterNote />
        </ScrollView>

        {/* Custom Amount Modal */}
        <Modal
          visible={customModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setCustomModalOpen(false)}
        >
          <View style={styles.modalOverlay}>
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
                <Pressable
                  style={[styles.outlineBtn, { flex: 1 }]}
                  onPress={() => setCustomModalOpen(false)}
                >
                  <Text style={styles.outlineBtnText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.forestBtn, { flex: 1, marginTop: 0 }]}
                  onPress={handleSaveCustomAmount}
                  disabled={busy}
                >
                  <Text style={styles.forestBtnText}>Save</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        {/* Edit Increasing Plan Modal */}
        <Modal
          visible={editModalOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setEditModalOpen(false)}
        >
          <View style={styles.modalOverlay}>
            <ScrollView contentContainerStyle={styles.modalScrollCenter}>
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
                      if (v) await ensureNotificationPermission();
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
                  <Pressable
                    style={[styles.outlineBtn, { flex: 1 }]}
                    onPress={() => setEditModalOpen(false)}
                  >
                    <Text style={styles.outlineBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.forestBtn, { flex: 1, marginTop: 0 }]}
                    onPress={handleSaveEdit}
                    disabled={busy}
                  >
                    <Text style={styles.forestBtnText}>Save</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </View>
        </Modal>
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

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, theme.shadows.floating]}>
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
            <Text style={styles.heroMetaRight}>No daily schedule</Text>
          </View>
          <Text style={styles.heroOverline}>Accumulated Total</Text>
          <Text style={styles.heroAmount}>{formatCurrency(flex.totalPesewas)}</Text>
        </View>

        {!isFlexArchived ? (
          <View style={[styles.card, theme.shadows.card]}>
            <Text style={styles.cardTitle}>Record a Contribution</Text>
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
            <Pressable
              style={[styles.forestBtn, { marginTop: 14 }, busy ? { opacity: 0.7 } : null]}
              onPress={handleAddFlexibleContribution}
              disabled={busy}
            >
              <Text style={styles.forestBtnText}>Record Savings</Text>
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

        <FooterNote />
      </ScrollView>

      {/* Edit Flexible Plan Modal */}
      <Modal
        visible={editModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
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
            <View style={styles.modalBtnRow}>
              <Pressable
                style={[styles.outlineBtn, { flex: 1 }]}
                onPress={() => setEditModalOpen(false)}
              >
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.forestBtn, { flex: 1, marginTop: 0 }]}
                onPress={handleSaveEdit}
                disabled={busy}
              >
                <Text style={styles.forestBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    color: theme.colors.textSecondary,
  },
  headerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 24,
    padding: 20,
    marginBottom: theme.spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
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
  heroStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroStatusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  heroMetaRight: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12,
    fontWeight: '600',
  },
  heroOverline: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  limeCtaBtn: {
    marginTop: 18,
    height: 52,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emeraldDoneBtn: {
    backgroundColor: theme.colors.emerald,
  },
  limeCtaText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: theme.colors.forest,
  },
  customAmountLink: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 4,
  },
  customAmountLinkText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13.5,
    fontWeight: '600',
  },
  bannerCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 20,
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
    fontWeight: '800',
    color: theme.colors.text,
  },
  bannerText: {
    fontSize: 13.5,
    color: theme.colors.textSecondary,
    lineHeight: 19,
    marginBottom: 12,
  },
  bannerBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  forestBtn: {
    height: 50,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  forestBtnText: {
    color: theme.colors.lime,
    fontSize: 15,
    fontWeight: '800',
  },
  outlineBtn: {
    height: 50,
    borderRadius: theme.radius.full,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  outlineBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: theme.colors.text,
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
    fontWeight: '600',
    color: theme.colors.textMuted,
    marginBottom: 4,
  },
  totalValue: {
    fontSize: 15.5,
    fontWeight: '800',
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
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 8,
  },
  cardPctBadge: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.forest,
    backgroundColor: theme.colors.limeSoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
  },
  cycleProgressTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: 14,
  },
  cycleProgressFill: {
    height: '100%',
    backgroundColor: theme.colors.lime,
    borderRadius: theme.radius.full,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  legendLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayCell: {
    width: '18%',
    minWidth: 56,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  dayCellTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 2,
  },
  dayCellDone: {
    backgroundColor: theme.colors.limeSoft,
    borderColor: theme.colors.lime,
  },
  dayCellToday: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  dayCellMissed: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: 'transparent',
  },
  dayCellUpcoming: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
  },
  dayCellNum: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    marginBottom: 2,
  },
  dayCellAmount: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.text,
  },
  gridLegend: {
    marginTop: 14,
    fontSize: 12,
    color: theme.colors.textMuted,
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
    fontWeight: '700',
    color: theme.colors.text,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.text,
  },
  emptyHistory: {
    fontSize: 14,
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
    fontWeight: '800',
    color: theme.colors.text,
  },
  reversedText: {
    textDecorationLine: 'line-through',
    color: theme.colors.textMuted,
  },
  historyMeta: {
    fontSize: 12,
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
    fontWeight: '700',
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
    borderRadius: 24,
    padding: 20,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13.5,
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
    height: 48,
    marginTop: 8,
  },
  pickerBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text,
  },
  pickerAction: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.emerald,
  },
});
