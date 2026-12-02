import DateTimePicker from '@react-native-community/datetimepicker';
import { Link, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { FooterNote } from '../../components/FooterNote';
import {
  archivePlan,
  getFlexiblePlanDetail,
  getIncreasingPlanDetail,
  pauseIncreasingPlan,
  recordFlexibleContribution,
  recordIncreasingWithAmount,
  recordToday,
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
  dateStringToLocalDate,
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
  const navigation = useNavigation();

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
        navigation.setOptions({ title: inc.plan.name });
        return;
      }
      const flex = await getFlexiblePlanDetail(id);
      if (flex) {
        setFlexibleDetail(flex);
        setIncreasingDetail(null);
        navigation.setOptions({ title: flex.plan.name });
        setFlexAmountText((prev) =>
          prev === '' && flex.plan.suggested_amount !== null
            ? pesewasToInputString(flex.plan.suggested_amount)
            : prev
        );
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigation]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const editTimeObj = useMemo(() => {
    const [h, m] = editReminderTime.split(':').map(Number);
    const d = new Date();
    d.setHours(Number.isFinite(h) ? h : 9, Number.isFinite(m) ? m : 0, 0, 0);
    return d;
  }, [editReminderTime]);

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
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!increasingDetail && !flexibleDetail) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>Plan not found.</Text>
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

    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        {/* Status header */}
        <View style={styles.headerCard}>
          <View style={styles.headerTopRow}>
            <Text style={styles.planTitle}>{plan.name}</Text>
            <View
              style={[
                styles.statusPill,
                isArchived
                  ? styles.pillMuted
                  : isCycleComplete || isPausedMidCycle
                  ? styles.pillAmber
                  : styles.pillTeal,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  isArchived
                    ? styles.pillTextMuted
                    : isCycleComplete || isPausedMidCycle
                    ? styles.pillTextAmber
                    : styles.pillTextTeal,
                ]}
              >
                {isArchived
                  ? 'Archived'
                  : isCycleComplete
                  ? 'Cycle Complete'
                  : isPausedMidCycle
                  ? 'Paused'
                  : isScheduledFuture
                  ? 'Scheduled'
                  : 'Active'}
              </Text>
            </View>
          </View>

          {latestCycle ? (
            <Text style={styles.cycleMeta}>
              Cycle {latestCycle.cycle_number} · Start {formatCurrency(latestCycle.start_amount)} +{' '}
              {formatCurrency(latestCycle.daily_increase)}/day · {latestCycle.duration_days} days
            </Text>
          ) : null}
        </View>

        {/* Primary Action Area */}
        {canRecordToday && todayExpectedPesewas !== null && currentDayNumber !== null ? (
          <View style={styles.todayCard}>
            <Text style={styles.todayDayLabel}>
              Day {currentDayNumber} of {latestCycle!.duration_days}
            </Text>
            <Text style={styles.todayAmount}>{formatCurrency(todayExpectedPesewas)}</Text>
            <Text style={styles.todaySub}>Today&apos;s scheduled savings</Text>

            <Pressable
              style={[
                styles.primaryBtn,
                todayCompleted ? styles.primaryBtnDone : null,
                busy ? styles.btnDisabled : null,
              ]}
              onPress={handleSaveToday}
              disabled={todayCompleted || busy}
            >
              <Text style={styles.primaryBtnText}>
                {todayCompleted ? 'Recorded ✓' : "I've Saved Today's Amount"}
              </Text>
            </Pressable>

            {!todayCompleted ? (
              <Pressable
                style={styles.secondaryLinkBtn}
                onPress={() => {
                  setCustomAmountText(pesewasToInputString(todayExpectedPesewas));
                  setCustomError(null);
                  setCustomModalOpen(true);
                }}
              >
                <Text style={styles.secondaryLinkText}>Saved a different amount</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Scheduled for future */}
        {!isArchived && isScheduledFuture && latestCycle ? (
          <View style={styles.bannerCard}>
            <Text style={styles.bannerTitle}>Cycle {latestCycle.cycle_number} starts soon</Text>
            <Text style={styles.bannerText}>
              Day 1 begins on {formatDisplayDate(latestCycle.start_date)} with{' '}
              {formatCurrency(latestCycle.start_amount)}.
            </Text>
          </View>
        ) : null}

        {/* Manually Paused */}
        {!isArchived && isPausedMidCycle && latestCycle ? (
          <View style={styles.bannerCard}>
            <Text style={styles.bannerTitle}>Plan Paused</Text>
            <Text style={styles.bannerText}>
              {latestCycle.paused_at_day !== null
                ? `Paused on Day ${latestCycle.paused_at_day} of ${latestCycle.duration_days}. Resuming will continue directly from Day ${latestCycle.paused_at_day}.`
                : 'Paused before start date. No missed-day penalties or catch-up payments.'}
            </Text>
            <Pressable
              style={styles.primaryBtn}
              onPress={handlePauseOrResume}
              disabled={busy}
            >
              <Text style={styles.primaryBtnText}>Resume Plan</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Cycle Completed */}
        {!isArchived && isCycleComplete && latestCycle ? (
          <View style={styles.bannerCard}>
            <Text style={styles.bannerTitle}>
              Cycle {latestCycle.cycle_number} Complete
            </Text>
            <Text style={styles.bannerText}>
              When would you like to begin Cycle {latestCycle.cycle_number + 1}? The next cycle starts fresh from your plan&apos;s configured starting amount ({formatCurrency(plan.start_amount ?? 100)}).
            </Text>
            <View style={styles.bannerBtnRow}>
              <Pressable
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={() => handleStartNextCycle(tomorrowStr)}
                disabled={busy}
              >
                <Text style={styles.primaryBtnText}>Start Tomorrow</Text>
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

            {showNextCyclePicker ? (
              <View style={{ marginTop: 12 }}>
                <DateTimePicker
                  value={dateStringToLocalDate(nextCycleDateStr)}
                  mode="date"
                  minimumDate={new Date()}
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(_e, selectedDate) => {
                    if (Platform.OS === 'android') {
                      setShowNextCyclePicker(false);
                      if (selectedDate) {
                        handleStartNextCycle(toDateString(selectedDate));
                      }
                    } else if (selectedDate) {
                      setNextCycleDateStr(toDateString(selectedDate));
                    }
                  }}
                />
                {Platform.OS === 'ios' ? (
                  <Pressable
                    style={[styles.primaryBtn, { marginTop: 8 }]}
                    onPress={() => handleStartNextCycle(nextCycleDateStr)}
                  >
                    <Text style={styles.primaryBtnText}>
                      Start on {formatDisplayDate(nextCycleDateStr)}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Totals */}
        <View style={styles.totalsGrid}>
          <View style={styles.totalBox}>
            <Text style={styles.totalLabel}>Current Cycle Total</Text>
            <Text style={styles.totalValue}>{formatCurrency(totals.cycleTotalPesewas)}</Text>
          </View>
          <View style={styles.totalBox}>
            <Text style={styles.totalLabel}>Lifetime Total</Text>
            <Text style={styles.totalValue}>{formatCurrency(totals.lifetimeTotalPesewas)}</Text>
          </View>
          <View style={[styles.totalBox, styles.excessBox]}>
            <Text style={styles.totalLabel}>Separate Excess</Text>
            <Text style={[styles.totalValue, { color: theme.colors.accent }]}>
              {formatCurrency(totals.lifetimeExcessPesewas)}
            </Text>
          </View>
        </View>

        {/* Day Grid */}
        {latestCycle ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Cycle {latestCycle.cycle_number} Schedule
            </Text>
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
                    <Text
                      style={[
                        styles.dayCellNum,
                        isDone ? { color: theme.colors.success } : null,
                        isToday ? { color: theme.colors.primaryDark } : null,
                      ]}
                    >
                      D{d.dayNumber} {isDone ? '✓' : isMissed ? '·' : ''}
                    </Text>
                    <Text
                      style={[
                        styles.dayCellAmount,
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
              ✓ Completed · Missed days stay missed without debt or shifting your schedule.
            </Text>
          </View>
        ) : null}

        {/* Actions */}
        <View style={styles.actionsCard}>
          <Link href={`/plans/${plan.id}/history`} asChild>
            <Pressable style={styles.actionRow}>
              <Text style={styles.actionRowText}>Cycle History & Contribution Records</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          </Link>

          {!isArchived ? (
            <>
              {!isCycleComplete && plan.status === 'active' ? (
                <Pressable style={styles.actionRow} onPress={handlePauseOrResume} disabled={busy}>
                  <Text style={styles.actionRowText}>Pause Plan</Text>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              ) : null}

              <Pressable style={styles.actionRow} onPress={openEditModal}>
                <Text style={styles.actionRowText}>Edit Plan Settings</Text>
                <Text style={styles.chevron}>›</Text>
              </Pressable>

              <Pressable
                style={[styles.actionRow, styles.actionRowLast]}
                onPress={() => handleArchive(plan.id, plan.name)}
              >
                <Text style={[styles.actionRowText, { color: theme.colors.danger }]}>
                  Archive Plan
                </Text>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            </>
          ) : null}
        </View>

        <FooterNote />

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
                  style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                  onPress={handleSaveCustomAmount}
                  disabled={busy}
                >
                  <Text style={styles.primaryBtnText}>Save</Text>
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
                    trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
                  />
                </View>

                {editReminderEnabled ? (
                  <>
                    <Pressable
                      style={styles.pickerBtn}
                      onPress={() => setShowEditTimePicker((p) => !p)}
                    >
                      <Text style={styles.pickerBtnText}>Reminder time: {editReminderTime}</Text>
                      <Text style={styles.pickerAction}>Change</Text>
                    </Pressable>
                    {showEditTimePicker ? (
                      <DateTimePicker
                        value={editTimeObj}
                        mode="time"
                        is24Hour
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(_e, selected) => {
                          if (Platform.OS === 'android') setShowEditTimePicker(false);
                          if (selected) {
                            const hh = String(selected.getHours()).padStart(2, '0');
                            const mm = String(selected.getMinutes()).padStart(2, '0');
                            setEditReminderTime(`${hh}:${mm}`);
                          }
                        }}
                      />
                    ) : null}
                  </>
                ) : null}

                <View style={[styles.modalBtnRow, { marginTop: 16 }]}>
                  <Pressable
                    style={[styles.outlineBtn, { flex: 1 }]}
                    onPress={() => setEditModalOpen(false)}
                  >
                    <Text style={styles.outlineBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                    onPress={handleSaveEdit}
                    disabled={busy}
                  >
                    <Text style={styles.primaryBtnText}>Save</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </View>
        </Modal>
      </ScrollView>
    );
  }

  // =========================================================================
  // FLEXIBLE SAVINGS VIEW
  // =========================================================================
  const flex = flexibleDetail!;
  const isFlexArchived = flex.plan.status === 'archived';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <Text style={styles.planTitle}>{flex.plan.name}</Text>
          <View
            style={[
              styles.statusPill,
              isFlexArchived ? styles.pillMuted : styles.pillTeal,
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                isFlexArchived ? styles.pillTextMuted : styles.pillTextTeal,
              ]}
            >
              {isFlexArchived ? 'Archived' : 'Flexible · Active'}
            </Text>
          </View>
        </View>
        <Text style={styles.cycleMeta}>
          {flex.plan.suggested_amount !== null
            ? `Suggested guide: ${formatCurrency(flex.plan.suggested_amount)}`
            : 'No schedule · Save any amount whenever you want'}
        </Text>
      </View>

      <View style={styles.todayCard}>
        <Text style={styles.todayDayLabel}>Accumulated Total</Text>
        <Text style={styles.todayAmount}>{formatCurrency(flex.totalPesewas)}</Text>
        <Text style={styles.todaySub}>Continuous total across all contributions</Text>
      </View>

      {!isFlexArchived ? (
        <View style={styles.card}>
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
            style={[styles.primaryBtn, busy ? styles.btnDisabled : null]}
            onPress={handleAddFlexibleContribution}
            disabled={busy}
          >
            <Text style={styles.primaryBtnText}>Record Savings</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Contribution History</Text>
        {flex.contributions.length === 0 ? (
          <Text style={styles.emptyHistory}>No contributions recorded yet.</Text>
        ) : (
          flex.contributions.map((c) => {
            const isReversed = c.reversed === 1;
            return (
              <View key={c.id} style={styles.historyRow}>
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
                  <Pressable
                    style={styles.reverseBtn}
                    onPress={() => confirmReverse(c)}
                  >
                    <Text style={styles.reverseBtnText}>Reverse</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })
        )}
      </View>

      {!isFlexArchived ? (
        <View style={styles.actionsCard}>
          <Pressable style={styles.actionRow} onPress={openEditModal}>
            <Text style={styles.actionRowText}>Edit Plan</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
          <Pressable
            style={[styles.actionRow, styles.actionRowLast]}
            onPress={() => handleArchive(flex.plan.id, flex.plan.name)}
          >
            <Text style={[styles.actionRowText, { color: theme.colors.danger }]}>
              Archive Plan
            </Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>
      ) : null}

      <FooterNote />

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
                style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                onPress={handleSaveEdit}
                disabled={busy}
              >
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  content: {
    padding: theme.spacing.lg,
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
  headerCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  planTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.text,
  },
  cycleMeta: {
    fontSize: 13,
    color: theme.colors.textSecondary,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  pillTeal: { backgroundColor: theme.colors.primaryLight },
  pillAmber: { backgroundColor: theme.colors.accentLight },
  pillMuted: { backgroundColor: theme.colors.surfaceMuted },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  pillTextTeal: { color: theme.colors.primaryDark },
  pillTextAmber: { color: theme.colors.accent },
  pillTextMuted: { color: theme.colors.textMuted },
  todayCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  todayDayLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  todayAmount: {
    fontSize: 36,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 4,
  },
  todaySub: {
    fontSize: 13,
    color: theme.colors.textMuted,
    marginBottom: theme.spacing.lg,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.spacing.sm,
  },
  primaryBtnDone: {
    backgroundColor: theme.colors.success,
  },
  btnDisabled: {
    opacity: 0.85,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryLinkBtn: {
    marginTop: theme.spacing.md,
    paddingVertical: 6,
  },
  secondaryLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  bannerCard: {
    backgroundColor: theme.colors.accentLight,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: theme.spacing.md,
  },
  bannerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 4,
  },
  bannerText: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    lineHeight: 19,
    marginBottom: theme.spacing.sm,
  },
  bannerBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  outlineBtn: {
    height: 48,
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.spacing.sm,
  },
  outlineBtnText: {
    fontSize: 15,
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
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  excessBox: {
    borderColor: '#FDE68A',
  },
  totalLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginBottom: 4,
  },
  totalValue: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.text,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayCell: {
    width: '18%',
    minWidth: 56,
    borderRadius: theme.radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
  },
  dayCellDone: {
    backgroundColor: theme.colors.successLight,
    borderColor: '#86EFAC',
  },
  dayCellToday: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  dayCellMissed: {
    backgroundColor: theme.colors.missedBg,
    borderColor: theme.colors.border,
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
    fontWeight: '700',
    color: theme.colors.text,
  },
  gridLegend: {
    marginTop: theme.spacing.md,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  actionsCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  actionRowLast: {
    borderBottomWidth: 0,
  },
  actionRowText: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.text,
  },
  chevron: {
    fontSize: 20,
    color: theme.colors.textMuted,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: theme.spacing.md,
    height: 46,
    fontSize: 15,
    color: theme.colors.text,
  },
  emptyHistory: {
    fontSize: 14,
    color: theme.colors.textMuted,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 10,
  },
  historyAmount: {
    fontSize: 15,
    fontWeight: '700',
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.danger,
  },
  reverseBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.danger,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    lineHeight: 19,
    marginBottom: theme.spacing.md,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  noticeBox: {
    backgroundColor: theme.colors.accentLight,
    borderRadius: theme.radius.sm,
    padding: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  noticeText: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    lineHeight: 17,
  },
  editReminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  pickerBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    height: 44,
    marginTop: 8,
  },
  pickerBtnText: {
    fontSize: 14,
    color: theme.colors.text,
  },
  pickerAction: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
  },
});
