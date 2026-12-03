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
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { AppButton } from '../../components/AppButton';
import { NotificationPermissionModal } from '../../components/NotificationPermissionModal';
import { PremiumCalendarModal } from '../../components/PremiumCalendarModal';
import { ReminderScheduleSection } from '../../components/ReminderScheduleSection';
import { ScreenHeader } from '../../components/ScreenHeader';
import { createGoal } from '../../db';
import {
  addDays,
  addMonthsToDate,
  computeGoalPacing,
  formatCurrency,
  formatDisplayDate,
  parseCurrencyToPesewas,
  toDateString,
  type ReminderFrequency,
} from '../../domain';
import { hapticSelection } from '../../haptics';
import { ensureNotificationPermission, rescheduleAllReminders } from '../../notifications';
import { theme } from '../../theme';

type DurationPresetKey = 'none' | '1m' | '3m' | '4m' | '6m' | '1y' | 'custom';

const DURATION_PRESETS: { key: DurationPresetKey; label: string; months?: number }[] = [
  { key: 'none', label: 'No deadline' },
  { key: '1m', label: '1 mo', months: 1 },
  { key: '3m', label: '3 mos', months: 3 },
  { key: '4m', label: '4 mos', months: 4 },
  { key: '6m', label: '6 mos', months: 6 },
  { key: '1y', label: '1 yr', months: 12 },
  { key: 'custom', label: 'Pick Date' },
];

export default function NewGoalScreen() {
  const router = useRouter();
  const todayStr = toDateString();

  const [name, setName] = useState('');
  const [targetText, setTargetText] = useState('');
  const [initialText, setInitialText] = useState('');

  // Optional duration
  const [durationPreset, setDurationPreset] = useState<DurationPresetKey>('none');
  const [customTargetDate, setCustomTargetDate] = useState(() => addMonthsToDate(todayStr, 4));
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Optional reminder
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderFrequency, setReminderFrequency] = useState<ReminderFrequency>('weekly');
  const [reminderDays, setReminderDays] = useState<number[]>([]);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [permModalOpen, setPermModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const resolvedTargetDate = useMemo(() => {
    if (durationPreset === 'none') return null;
    if (durationPreset === 'custom') return customTargetDate;
    const preset = DURATION_PRESETS.find((p) => p.key === durationPreset);
    return preset?.months ? addMonthsToDate(todayStr, preset.months) : null;
  }, [durationPreset, customTargetDate, todayStr]);

  const pacingPreview = useMemo(() => {
    const targetP = parseCurrencyToPesewas(targetText);
    if (!resolvedTargetDate || targetP === null) return null;
    const initP = initialText.trim() ? parseCurrencyToPesewas(initialText) ?? 0 : 0;
    const remaining = Math.max(0, targetP - initP);
    return computeGoalPacing(resolvedTargetDate, remaining, remaining === 0, todayStr);
  }, [resolvedTargetDate, targetText, initialText, todayStr]);

  async function handleToggleReminder(nextVal: boolean) {
    if (nextVal) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        setPermModalOpen(true);
      }
    }
    setReminderEnabled(nextVal);
  }

  async function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Missing Name', 'Please enter a name for this goal.');
      return;
    }

    const targetPesewas = parseCurrencyToPesewas(targetText);
    if (targetPesewas === null) {
      Alert.alert('Invalid Target', 'Enter a target amount greater than GH₵0.');
      return;
    }

    const trimmedInitial = initialText.trim();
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

    setSubmitting(true);
    try {
      const goal = await createGoal({
        name: trimmed,
        targetPesewas,
        initialAmountPesewas: initialPesewas,
        targetDate: resolvedTargetDate,
        reminderEnabled,
        reminderFrequency: reminderEnabled ? reminderFrequency : null,
        reminderDays: reminderEnabled ? reminderDays : null,
        reminderTime: reminderEnabled ? reminderTime : null,
      });
      await rescheduleAllReminders();
      router.replace(`/goals/${goal.id}`);
    } catch (err) {
      Alert.alert('Could Not Create Goal', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="New Goal" subtitle="Set an independent target" showBack />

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
        <View style={[styles.introBanner, theme.shadows.card]}>
          <View style={styles.introIconBox}>
            <Ionicons name="flag" size={22} color={theme.colors.lime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.introTitle}>Independent Target</Text>
            <Text style={styles.introText}>
              Goals stay completely separate from your Increasing and Flexible savings plans.
            </Text>
          </View>
        </View>

        <View style={[styles.formCard, theme.shadows.card]}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Goal Name</Text>
            <View style={styles.softInputRow}>
              <Ionicons name="bookmark-outline" size={18} color={theme.colors.textSecondary} />
              <TextInput
                style={styles.softInput}
                placeholder="e.g. Buy a Laptop"
                placeholderTextColor={theme.colors.textMuted}
                value={name}
                onChangeText={setName}
              />
            </View>
          </View>

          <AmountInput
            label="Target Amount"
            value={targetText}
            onChangeText={setTargetText}
            placeholder="8000"
            helperText="Record contributions manually whenever you set money aside for this goal."
          />

          <AmountInput
            label="Already Saved Before STACKZ (Optional)"
            value={initialText}
            onChangeText={setInitialText}
            placeholder="e.g. 1500"
            helperText="If you have already saved towards this goal, enter it to start with accurate progress."
          />

          {/* Target Timeline */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Target Timeline (Optional)</Text>
            <View style={styles.presetRow}>
              {DURATION_PRESETS.map((preset) => {
                const active = durationPreset === preset.key;
                return (
                  <Pressable
                    key={preset.key}
                    style={[styles.presetChip, active ? styles.presetChipActive : null]}
                    onPress={() => {
                      hapticSelection();
                      setDurationPreset(preset.key);
                      if (preset.key === 'custom') {
                        setShowDatePicker(true);
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        active ? styles.presetChipTextActive : null,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {resolvedTargetDate ? (
              <View style={styles.timelineSummaryBox}>
                <View style={styles.timelineRow}>
                  <Ionicons name="calendar-outline" size={16} color={theme.colors.forest} />
                  <Text style={styles.timelineDateText}>
                    Target date: {formatDisplayDate(resolvedTargetDate)}
                  </Text>
                  {durationPreset === 'custom' ? (
                    <Pressable onPress={() => setShowDatePicker(true)} hitSlop={8}>
                      <Text style={styles.changeDateText}>Change</Text>
                    </Pressable>
                  ) : null}
                </View>
                {pacingPreview &&
                pacingPreview.suggestedWeeklyPesewas !== null &&
                pacingPreview.suggestedWeeklyPesewas > 0 ? (
                  <Text style={styles.paceHintText}>
                    Suggested pace: ~{formatCurrency(pacingPreview.suggestedWeeklyPesewas)}/week
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          <PremiumCalendarModal
            visible={showDatePicker}
            value={customTargetDate}
            title="Goal Target Date"
            minDate={addDays(todayStr, 1)}
            onConfirm={(dateStr) => {
              setCustomTargetDate(dateStr);
              setDurationPreset('custom');
              setShowDatePicker(false);
            }}
            onClose={() => setShowDatePicker(false)}
          />

          <ReminderScheduleSection
            mode="goal"
            enabled={reminderEnabled}
            onToggle={handleToggleReminder}
            frequency={reminderFrequency}
            onChangeFrequency={setReminderFrequency}
            selectedDays={reminderDays}
            onChangeDays={setReminderDays}
            time={reminderTime}
            onChangeTime={setReminderTime}
          />
        </View>

        <AppButton
          label={submitting ? 'Creating...' : 'Create Goal'}
          variant="primary"
          size="lg"
          onPress={handleCreate}
          disabled={submitting}
        />
        </ScrollView>
      </KeyboardAvoidingView>

      <NotificationPermissionModal
        visible={permModalOpen}
        onClose={() => setPermModalOpen(false)}
        contextLabel="goal"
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
  formCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.lg,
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
  },
  softInput: {
    flex: 1,
    fontSize: 15.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  presetChipActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  presetChipText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  presetChipTextActive: {
    color: theme.colors.lime,
  },
  timelineSummaryBox: {
    backgroundColor: theme.colors.limeSoft,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timelineDateText: {
    flex: 1,
    fontSize: 13,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.forest,
  },
  changeDateText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.emerald,
  },
  paceHintText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forestMid,
    marginTop: 4,
    marginLeft: 24,
  },
});
