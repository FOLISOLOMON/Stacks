import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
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
import { ScreenHeader } from '../../components/ScreenHeader';
import { createFlexiblePlan, createIncreasingPlan } from '../../db';
import {
  buildSchedule,
  dateStringToLocalDate,
  formatCurrency,
  formatDisplayDate,
  MAX_CYCLE_DURATION_DAYS,
  parseCurrencyToPesewas,
  toDateString,
  type PlanType,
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
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Flexible fields
  const [suggestedAmountText, setSuggestedAmountText] = useState('');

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

  const reminderDateObj = useMemo(() => {
    const [h, m] = reminderTime.split(':').map(Number);
    const d = new Date();
    d.setHours(Number.isFinite(h) ? h : 9, Number.isFinite(m) ? m : 0, 0, 0);
    return d;
  }, [reminderTime]);

  async function handleToggleReminder(nextVal: boolean) {
    if (nextVal) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Notifications Disabled',
          'You can still save this plan, or enable notifications in your device settings to receive reminders.'
        );
      }
    }
    setReminderEnabled(nextVal);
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

        const { plan } = await createIncreasingPlan({
          name: trimmedName,
          startAmountPesewas: parsedStart,
          dailyIncreasePesewas: parsedIncrease,
          durationDays: parsedDuration,
          startDate: startDateStr,
          reminderEnabled,
          reminderTime: reminderEnabled ? reminderTime : null,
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

        const plan = await createFlexiblePlan({
          name: trimmedName,
          suggestedAmountPesewas: suggestedPesewas,
        });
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

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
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
                  style={styles.softInputRow}
                  onPress={() => setShowDatePicker((prev) => !prev)}
                >
                  <Ionicons name="calendar-outline" size={18} color={theme.colors.textSecondary} />
                  <Text style={styles.pickerButtonText}>{formatDisplayDate(startDateStr)}</Text>
                  <Text style={styles.pickerAction}>Change</Text>
                </Pressable>
                {showDatePicker ? (
                  <DateTimePicker
                    value={dateStringToLocalDate(startDateStr)}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={(_event, selectedDate) => {
                      if (Platform.OS === 'android') {
                        setShowDatePicker(false);
                      }
                      if (selectedDate) {
                        setStartDateStr(toDateString(selectedDate));
                      }
                    }}
                  />
                ) : null}
              </View>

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
                      onPress={() => setShowTimePicker((prev) => !prev)}
                    >
                      <Ionicons name="alarm-outline" size={15} color={theme.colors.forest} />
                      <Text style={styles.timePillText}>{reminderTime}</Text>
                    </Pressable>
                  </View>
                ) : null}

                {reminderEnabled && showTimePicker ? (
                  <DateTimePicker
                    value={reminderDateObj}
                    mode="time"
                    is24Hour
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={(_event, selectedTime) => {
                      if (Platform.OS === 'android') {
                        setShowTimePicker(false);
                      }
                      if (selectedTime) {
                        const hh = String(selectedTime.getHours()).padStart(2, '0');
                        const mm = String(selectedTime.getMinutes()).padStart(2, '0');
                        setReminderTime(`${hh}:${mm}`);
                      }
                    }}
                  />
                ) : null}
              </View>
            </>
          ) : (
            <AmountInput
              label="Suggested Contribution (Optional)"
              value={suggestedAmountText}
              onChangeText={setSuggestedAmountText}
              placeholder="e.g. 10"
              helperText="Only a guide — you can still record any amount whenever you want."
            />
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

        <Pressable
          style={[styles.submitBtn, submitting ? { opacity: 0.65 } : null]}
          onPress={handleCreate}
          disabled={submitting}
        >
          <Text style={styles.submitBtnText}>
            {submitting ? 'Creating...' : 'Create Savings Plan'}
          </Text>
        </Pressable>
      </ScrollView>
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
    fontWeight: '800',
    marginBottom: 2,
  },
  introText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12.5,
    lineHeight: 17,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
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
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 2,
  },
  typeTitleActive: {
    color: theme.colors.forest,
  },
  typeDesc: {
    fontSize: 12,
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
    fontWeight: '700',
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
    fontWeight: '600',
    color: theme.colors.text,
  },
  inputError: {
    borderColor: theme.colors.danger,
    backgroundColor: '#FFF5F5',
  },
  helperText: {
    marginTop: 5,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  errorText: {
    marginTop: 5,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.danger,
  },
  pickerButtonText: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '600',
    color: theme.colors.text,
  },
  pickerAction: {
    fontSize: 13.5,
    fontWeight: '700',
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
    fontWeight: '600',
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
    fontWeight: '800',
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
    fontWeight: '800',
    color: theme.colors.text,
  },
  previewTotal: {
    fontSize: 13.5,
    fontWeight: '800',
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
    color: theme.colors.textMuted,
  },
  previewAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.text,
  },
  submitBtn: {
    backgroundColor: theme.colors.forest,
    borderRadius: theme.radius.full,
    height: 54,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitBtnText: {
    color: theme.colors.lime,
    fontSize: 16,
    fontWeight: '800',
  },
});
