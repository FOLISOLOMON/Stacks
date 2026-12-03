import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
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
import { NotificationPermissionModal } from '../../components/NotificationPermissionModal';
import { PremiumCalendarModal } from '../../components/PremiumCalendarModal';
import { PremiumTimeModal } from '../../components/PremiumTimeModal';
import { ReminderScheduleSection } from '../../components/ReminderScheduleSection';
import { ScreenHeader } from '../../components/ScreenHeader';
import { createFlexiblePlan, createIncreasingPlan } from '../../db';
import {
  buildSchedule,
  expectedAmount,
  formatCurrency,
  formatDisplayDate,
  getPriorCycleDays,
  MAX_CYCLE_DURATION_DAYS,
  parseCurrencyToPesewas,
  toDateString,
  type PlanType,
  type ReminderFrequency,
} from '../../domain';
import { ensureNotificationPermission, rescheduleAllReminders } from '../../notifications';
import { theme } from '../../theme';

export default function NewPlanScreen() {
  const router = useRouter();
  const [planType, setPlanType] = useState<PlanType>('increasing');
  const [name, setName] = useState('');

  // Increasing fields
  const [startAmountText, setStartAmountText] = useState('1');
  const [dailyIncreaseText, setDailyIncreaseText] = useState('1');
  const [durationText, setDurationText] = useState('30');
  const [startDateStr, setStartDateStr] = useState(toDateString());
  const [selectedPriorDays, setSelectedPriorDays] = useState<number[]>([]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Flexible fields
  const [suggestedAmountText, setSuggestedAmountText] = useState('');
  const [flexInitialText, setFlexInitialText] = useState('');
  const [flexReminderEnabled, setFlexReminderEnabled] = useState(false);
  const [flexReminderFrequency, setFlexReminderFrequency] = useState<'weekly' | 'twice_weekly'>(
    'weekly'
  );
  const [flexReminderDays, setFlexReminderDays] = useState<number[]>([]);
  const [flexReminderTime, setFlexReminderTime] = useState('09:00');
  const [permModalOpen, setPermModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const parsedStart = parseCurrencyToPesewas(startAmountText);
  const parsedIncrease = parseCurrencyToPesewas(dailyIncreaseText, { allowZero: true });
  const parsedDuration = Number.parseInt(durationText.trim(), 10);
  const durationValid =
    Number.isInteger(parsedDuration) &&
    parsedDuration >= 1 &&
    parsedDuration <= MAX_CYCLE_DURATION_DAYS;

  const schedulePreview = useMemo(() => {
    if (parsedStart === null || parsedIncrease === null || !durationValid) {
      return [];
    }
    return buildSchedule(parsedStart, parsedIncrease, parsedDuration);
  }, [parsedStart, parsedIncrease, durationValid, parsedDuration]);

  const previewTotal = useMemo(
    () => schedulePreview.reduce((sum, item) => sum + item.expectedPesewas, 0),
    [schedulePreview]
  );

  const todayStr = toDateString();
  const priorInfo = useMemo(() => {
    const dur = durationValid ? parsedDuration : 30;
    return getPriorCycleDays(startDateStr, dur, todayStr);
  }, [startDateStr, durationValid, parsedDuration, todayStr]);

  const activePriorDays = useMemo(
    () => selectedPriorDays.filter((d) => priorInfo.priorDays.includes(d)),
    [selectedPriorDays, priorInfo.priorDays]
  );

  const priorSavedTotal = useMemo(() => {
    if (parsedStart === null || parsedIncrease === null) return 0;
    return activePriorDays.reduce(
      (sum, day) => sum + expectedAmount(parsedStart, parsedIncrease, day),
      0
    );
  }, [activePriorDays, parsedStart, parsedIncrease]);

  function togglePriorDay(day: number) {
    setSelectedPriorDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  async function handleToggleReminder(nextVal: boolean) {
    if (nextVal) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        setPermModalOpen(true);
      }
    }
    setReminderEnabled(nextVal);
  }

  async function handleToggleFlexReminder(nextVal: boolean) {
    if (nextVal) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        setPermModalOpen(true);
      }
    }
    setFlexReminderEnabled(nextVal);
  }

  async function handleCreate() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Missing Name', 'Please enter a name for this plan.');
      return;
    }

    setSubmitting(true);
    try {
      if (planType === 'increasing') {
        if (parsedStart === null) {
          Alert.alert(
            'Invalid Starting Amount',
            'Enter a valid starting amount greater than GH₵0.'
          );
          return;
        }
        if (parsedIncrease === null) {
          Alert.alert('Invalid Daily Increase', 'Enter 0 or a positive daily increase.');
          return;
        }
        if (!durationValid) {
          Alert.alert(
            'Invalid Duration',
            `Cycle duration must be between 1 and ${MAX_CYCLE_DURATION_DAYS} days.`
          );
          return;
        }

        if (priorInfo.cycleAlreadyElapsed) {
          Alert.alert(
            'Start Date Too Far Back',
            `That start date is already past a ${parsedDuration}-day cycle. Choose a more recent start date.`
          );
          return;
        }

        const { plan } = await createIncreasingPlan({
          name: trimmedName,
          startAmountPesewas: parsedStart,
          dailyIncreasePesewas: parsedIncrease,
          durationDays: parsedDuration,
          startDate: startDateStr,
          reminderEnabled,
          reminderTime: reminderEnabled ? reminderTime : null,
          completedPriorDays: activePriorDays,
        });
        await rescheduleAllReminders();
        router.replace(`/plans/${plan.id}`);
      } else {
        const trimmedSuggested = suggestedAmountText.trim();
        let suggestedPesewas: number | null = null;
        if (trimmedSuggested.length > 0) {
          suggestedPesewas = parseCurrencyToPesewas(trimmedSuggested);
          if (suggestedPesewas === null) {
            Alert.alert(
              'Invalid Suggested Amount',
              'Leave suggested amount blank or enter a valid amount greater than GH₵0.'
            );
            return;
          }
        }

        const trimmedInitial = flexInitialText.trim();
        let initialPesewas: number | null = null;
        if (trimmedInitial.length > 0) {
          initialPesewas = parseCurrencyToPesewas(trimmedInitial);
          if (initialPesewas === null) {
            Alert.alert(
              'Invalid Starting Amount',
              'Leave already saved amount blank or enter a valid amount greater than GH₵0.'
            );
            return;
          }
        }

        const plan = await createFlexiblePlan({
          name: trimmedName,
          suggestedAmountPesewas: suggestedPesewas,
          initialAmountPesewas: initialPesewas,
          reminderEnabled: flexReminderEnabled,
          reminderFrequency: flexReminderEnabled ? flexReminderFrequency : null,
          reminderDays: flexReminderEnabled ? flexReminderDays : null,
          reminderTime: flexReminderEnabled ? flexReminderTime : null,
        });
        await rescheduleAllReminders();
        router.replace(`/plans/${plan.id}`);
      }
    } catch (err) {
      Alert.alert('Could Not Create Plan', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="New Savings Plan" subtitle="Configure your routine" showBack />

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
        {/* Botanical Fintech Intro Banner */}
        <View style={[styles.introBanner, theme.shadows.card]}>
          <View style={styles.introIconBox}>
            <Ionicons
              name={planType === 'increasing' ? 'trending-up' : 'wallet-outline'}
              size={22}
              color={theme.colors.lime}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.introTitle}>
              {planType === 'increasing' ? 'Increasing Challenge' : 'Flexible Routine'}
            </Text>
            <Text style={styles.introText}>
              {planType === 'increasing'
                ? 'Target grows daily over 1–30 days. Missed days never create debt.'
                : 'Record any amount whenever you save, with no daily schedule.'}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Savings Method</Text>
        <View style={styles.typeRow}>
          <Pressable
            style={[
              styles.typeCard,
              theme.shadows.card,
              planType === 'increasing' ? styles.typeCardActive : null,
            ]}
            onPress={() => setPlanType('increasing')}
          >
            <Text
              style={[
                styles.typeTitle,
                planType === 'increasing' ? styles.typeTitleActive : null,
              ]}
            >
              Increasing
            </Text>
            <Text style={styles.typeDesc}>1–30 day growing target</Text>
          </Pressable>

          <Pressable
            style={[
              styles.typeCard,
              theme.shadows.card,
              planType === 'flexible' ? styles.typeCardActive : null,
            ]}
            onPress={() => setPlanType('flexible')}
          >
            <Text
              style={[
                styles.typeTitle,
                planType === 'flexible' ? styles.typeTitleActive : null,
              ]}
            >
              Flexible
            </Text>
            <Text style={styles.typeDesc}>Any amount, anytime</Text>
          </Pressable>
        </View>

        <View style={[styles.formCard, theme.shadows.card]}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Plan Name</Text>
            <View style={styles.softInputRow}>
              <Ionicons name="bookmark-outline" size={18} color={theme.colors.textSecondary} />
              <TextInput
                style={styles.softInput}
                placeholder={
                  planType === 'increasing' ? 'e.g. Main Daily Challenge' : 'e.g. Emergency Savings'
                }
                placeholderTextColor={theme.colors.textMuted}
                value={name}
                onChangeText={setName}
              />
            </View>
          </View>

          {planType === 'increasing' ? (
            <>
              <AmountInput
                label="Starting Amount (Day 1)"
                value={startAmountText}
                onChangeText={setStartAmountText}
                placeholder="1"
                errorText={
                  startAmountText.trim().length > 0 && parsedStart === null
                    ? 'Enter an amount greater than GH₵0'
                    : null
                }
              />

              <AmountInput
                label="Daily Increase"
                value={dailyIncreaseText}
                onChangeText={setDailyIncreaseText}
                placeholder="1"
                helperText="Amount added to the target each day (can be 0)."
                errorText={
                  dailyIncreaseText.trim().length > 0 && parsedIncrease === null
                    ? 'Enter 0 or a valid positive amount'
                    : null
                }
              />

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Cycle Duration (1–30 days)</Text>
                <View
                  style={[
                    styles.softInputRow,
                    durationText.trim().length > 0 && !durationValid ? styles.inputError : null,
                  ]}
                >
                  <Ionicons name="calendar-number-outline" size={18} color={theme.colors.textSecondary} />
                  <TextInput
                    style={styles.softInput}
                    keyboardType="number-pad"
                    value={durationText}
                    onChangeText={setDurationText}
                    placeholder="30"
                    placeholderTextColor={theme.colors.textMuted}
                  />
                </View>
                {durationText.trim().length > 0 && !durationValid ? (
                  <Text style={styles.errorText}>
                    Duration must be between 1 and {MAX_CYCLE_DURATION_DAYS} days.
                  </Text>
                ) : (
                  <Text style={styles.helperText}>
                    Maximum 30 days per cycle. Start date is always Day 1.
                  </Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Cycle Start Date (Day 1)</Text>
                <Pressable
                  style={[
                    styles.softInputRow,
                    priorInfo.cycleAlreadyElapsed ? styles.inputError : null,
                  ]}
                  onPress={() => setShowDatePicker(true)}
                >
                  <Ionicons name="calendar-outline" size={18} color={theme.colors.textSecondary} />
                  <Text style={styles.pickerButtonText}>{formatDisplayDate(startDateStr)}</Text>
                  <Text style={styles.pickerAction}>Change</Text>
                </Pressable>
                {priorInfo.cycleAlreadyElapsed ? (
                  <Text style={styles.errorText}>
                    That start date is already past a {durationValid ? parsedDuration : 30}-day
                    cycle. Pick a more recent date.
                  </Text>
                ) : (
                  <Text style={styles.helperText}>
                    Already started saving? Pick your original Day 1 date.
                  </Text>
                )}
                <PremiumCalendarModal
                  visible={showDatePicker}
                  value={startDateStr}
                  title="Cycle Start Date (Day 1)"
                  highlightDays={durationValid ? parsedDuration : undefined}
                  onConfirm={(selectedDateStr) => {
                    setStartDateStr(selectedDateStr);
                    const info = getPriorCycleDays(
                      selectedDateStr,
                      durationValid ? parsedDuration : 30,
                      toDateString()
                    );
                    setSelectedPriorDays(info.priorDays);
                    setShowDatePicker(false);
                  }}
                  onClose={() => setShowDatePicker(false)}
                />
              </View>

              {priorInfo.priorDays.length > 0 && parsedStart !== null && parsedIncrease !== null ? (
                <View style={styles.priorBox}>
                  <View style={styles.priorHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.priorTitle}>
                        Already Started — Prior Saved Days
                      </Text>
                      <Text style={styles.priorSub}>
                        Today is Day {priorInfo.todayDayNumber}. Tap any earlier days you already
                        saved.
                      </Text>
                    </View>
                  </View>

                  <View style={styles.priorActionsRow}>
                    <Pressable
                      style={styles.priorActionPill}
                      onPress={() => setSelectedPriorDays(priorInfo.priorDays)}
                    >
                      <Text style={styles.priorActionText}>Select All</Text>
                    </Pressable>
                    <Pressable
                      style={styles.priorActionPill}
                      onPress={() => setSelectedPriorDays([])}
                    >
                      <Text style={styles.priorActionText}>Clear</Text>
                    </Pressable>
                  </View>

                  <View style={styles.priorGrid}>
                    {priorInfo.priorDays.map((day) => {
                      const checked = activePriorDays.includes(day);
                      const amt = expectedAmount(parsedStart, parsedIncrease, day);
                      return (
                        <Pressable
                          key={day}
                          style={[styles.priorChip, checked ? styles.priorChipActive : null]}
                          onPress={() => togglePriorDay(day)}
                        >
                          <Text
                            style={[
                              styles.priorChipDay,
                              checked ? styles.priorChipDayActive : null,
                            ]}
                          >
                            D{day} {checked ? '✓' : ''}
                          </Text>
                          <Text
                            style={[
                              styles.priorChipAmt,
                              checked ? styles.priorChipAmtActive : null,
                            ]}
                          >
                            {formatCurrency(amt)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.priorTotalText}>
                    Prior saved: {activePriorDays.length} of {priorInfo.priorDays.length} days ·{' '}
                    {formatCurrency(priorSavedTotal)}
                  </Text>
                </View>
              ) : null}

              <View style={styles.reminderBox}>
                <View style={styles.reminderRow}>
                  <View style={{ flex: 1, marginRight: 12 }}>
                    <Text style={styles.label}>Daily Reminder (Optional)</Text>
                    <Text style={styles.helperText}>
                      Only reminds if today&apos;s amount hasn&apos;t been recorded yet.
                    </Text>
                  </View>
                  <Switch
                    value={reminderEnabled}
                    onValueChange={handleToggleReminder}
                    trackColor={{ false: theme.colors.border, true: theme.colors.emerald }}
                  />
                </View>

                {reminderEnabled ? (
                  <View style={styles.timeRow}>
                    <Text style={styles.timeLabel}>Reminder time</Text>
                    <Pressable
                      style={styles.timePill}
                      onPress={() => setShowTimePicker(true)}
                    >
                      <Ionicons name="alarm-outline" size={15} color={theme.colors.forest} />
                      <Text style={styles.timePillText}>{reminderTime}</Text>
                    </Pressable>
                  </View>
                ) : null}

                <PremiumTimeModal
                  visible={reminderEnabled && showTimePicker}
                  value={reminderTime}
                  onConfirm={(timeStr) => {
                    setReminderTime(timeStr);
                    setShowTimePicker(false);
                  }}
                  onClose={() => setShowTimePicker(false)}
                />
              </View>
            </>
          ) : (
            <>
              <AmountInput
                label="Suggested Contribution (Optional)"
                value={suggestedAmountText}
                onChangeText={setSuggestedAmountText}
                placeholder="e.g. 10"
                helperText="Only a guide — you can still record any amount whenever you want."
              />
              <AmountInput
                label="Already Saved Before STACKZ (Optional)"
                value={flexInitialText}
                onChangeText={setFlexInitialText}
                placeholder="e.g. 150"
                helperText="If you already started saving for this plan, enter your current total."
              />
              <ReminderScheduleSection
                mode="flexible"
                enabled={flexReminderEnabled}
                onToggle={handleToggleFlexReminder}
                frequency={flexReminderFrequency}
                onChangeFrequency={(f: ReminderFrequency) =>
                  setFlexReminderFrequency(f === 'twice_weekly' ? 'twice_weekly' : 'weekly')
                }
                selectedDays={flexReminderDays}
                onChangeDays={setFlexReminderDays}
                time={flexReminderTime}
                onChangeTime={setFlexReminderTime}
              />
            </>
          )}
        </View>

        {planType === 'increasing' && schedulePreview.length > 0 ? (
          <View style={[styles.previewBox, theme.shadows.card]}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>Schedule Preview</Text>
              <Text style={styles.previewTotal}>
                Cycle total: {formatCurrency(previewTotal)}
              </Text>
            </View>
            <View style={styles.previewGrid}>
              {schedulePreview.slice(0, 7).map((item) => (
                <View key={item.dayNumber} style={styles.previewChip}>
                  <Text style={styles.previewDay}>Day {item.dayNumber}</Text>
                  <Text style={styles.previewAmount}>
                    {formatCurrency(item.expectedPesewas)}
                  </Text>
                </View>
              ))}
              {schedulePreview.length > 7 ? (
                <View style={[styles.previewChip, { backgroundColor: theme.colors.limeSoft }]}>
                  <Text style={styles.previewDay}>Day {schedulePreview.length}</Text>
                  <Text style={[styles.previewAmount, { color: theme.colors.forest }]}>
                    {formatCurrency(
                      schedulePreview[schedulePreview.length - 1].expectedPesewas
                    )}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        <AppButton
          label={submitting ? 'Creating...' : 'Create Savings Plan'}
          variant="primary"
          size="lg"
          onPress={handleCreate}
          disabled={
            submitting || (planType === 'increasing' && priorInfo.cycleAlreadyElapsed)
          }
        />
        </ScrollView>
      </KeyboardAvoidingView>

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
  introBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: theme.colors.forest,
    borderRadius: 22,
    padding: 16,
    marginBottom: theme.spacing.lg,
  },
  introIconBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.colors.forestMid,
    justifyContent: 'center',
    alignItems: 'center',
  },
  introTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    marginBottom: 2,
  },
  introText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    lineHeight: 17,
  },
  sectionLabel: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: theme.spacing.md,
  },
  typeCard: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    borderRadius: 18,
    padding: 14,
  },
  typeCardActive: {
    borderColor: theme.colors.forest,
    backgroundColor: theme.colors.limeSoft,
  },
  typeTitle: {
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    marginBottom: 2,
  },
  typeTitleActive: {
    color: theme.colors.forest,
  },
  typeDesc: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
  },
  formCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  fieldGroup: {
    marginBottom: theme.spacing.md,
  },
  label: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  softInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    gap: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  softInput: {
    flex: 1,
    fontSize: 15.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  inputError: {
    borderColor: theme.colors.danger,
    backgroundColor: '#FFF5F5',
  },
  helperText: {
    marginTop: 5,
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
  },
  errorText: {
    marginTop: 5,
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: theme.colors.danger,
  },
  pickerButtonText: {
    flex: 1,
    fontSize: 15.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  pickerAction: {
    fontSize: 13.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.emerald,
  },
  reminderBox: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 16,
    padding: 14,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  timeLabel: {
    fontSize: 13.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.lime,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  timePillText: {
    fontSize: 14,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
  },
  previewBox: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 22,
    padding: 18,
    marginBottom: theme.spacing.lg,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  previewTitle: {
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.2,
    color: theme.colors.text,
  },
  previewTotal: {
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.emerald,
  },
  previewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  previewChip: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  previewDay: {
    fontSize: 11,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
  },
  previewAmount: {
    fontSize: 13,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  priorBox: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 16,
    padding: 14,
    marginBottom: theme.spacing.md,
  },
  priorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  priorTitle: {
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.forest,
  },
  priorSub: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  priorActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  priorActionPill: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  priorActionText: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.forest,
  },
  priorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  priorChip: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 62,
    alignItems: 'center',
  },
  priorChipActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  priorChipDay: {
    fontSize: 10.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textMuted,
  },
  priorChipDayActive: {
    color: theme.colors.lime,
  },
  priorChipAmt: {
    fontSize: 12,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  priorChipAmtActive: {
    color: '#FFFFFF',
  },
  priorTotalText: {
    marginTop: 10,
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: theme.colors.emerald,
  },
});
