import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { WEEKDAY_NAMES_SHORT, type ReminderFrequency } from '../domain';
import { hapticSelection } from '../haptics';
import { theme } from '../theme';
import { PremiumTimeModal } from './PremiumTimeModal';

interface ReminderScheduleSectionProps {
  mode: 'goal' | 'flexible';
  enabled: boolean;
  onToggle: (nextValue: boolean) => void;
  frequency: ReminderFrequency;
  onChangeFrequency: (freq: ReminderFrequency) => void;
  selectedDays: number[];
  onChangeDays: (days: number[]) => void;
  time: string;
  onChangeTime: (timeStr: string) => void;
  fallbackWeekday?: number;
}

const GOAL_FREQUENCIES: { key: ReminderFrequency; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'twice_weekly', label: '2× / wk' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'biweekly', label: 'Every 2 wks' },
  { key: 'monthly', label: 'Monthly' },
];

const FLEXIBLE_FREQUENCIES: { key: ReminderFrequency; label: string }[] = [
  { key: 'weekly', label: 'Once a week' },
  { key: 'twice_weekly', label: 'Twice a week' },
];

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function ReminderScheduleSection({
  mode,
  enabled,
  onToggle,
  frequency,
  onChangeFrequency,
  selectedDays,
  onChangeDays,
  time,
  onChangeTime,
  fallbackWeekday,
}: ReminderScheduleSectionProps) {
  const [timePickerOpen, setTimePickerOpen] = useState(false);

  const freqOptions = mode === 'goal' ? GOAL_FREQUENCIES : FLEXIBLE_FREQUENCIES;
  const showsWeekdayPicker =
    frequency === 'weekly' || frequency === 'biweekly' || frequency === 'twice_weekly';
  const defaultDow =
    fallbackWeekday !== undefined && fallbackWeekday >= 0 && fallbackWeekday <= 6
      ? fallbackWeekday
      : new Date().getDay();
  const defaultSecondDow = (defaultDow + 3) % 7;

  function handleSelectFrequency(nextFreq: ReminderFrequency) {
    hapticSelection();
    onChangeFrequency(nextFreq);
    if (nextFreq === 'weekly' || nextFreq === 'biweekly') {
      if (selectedDays.length > 1) {
        onChangeDays([selectedDays[0]]);
      }
    }
  }

  function handleToggleWeekday(dow: number) {
    hapticSelection();
    const exists = selectedDays.includes(dow);
    if (frequency === 'twice_weekly') {
      if (exists) {
        onChangeDays(selectedDays.filter((d) => d !== dow));
      } else if (selectedDays.length >= 2) {
        onChangeDays([selectedDays[1], dow].sort((a, b) => a - b));
      } else {
        onChangeDays([...selectedDays, dow].sort((a, b) => a - b));
      }
      return;
    }

    // single-day modes ('weekly' / 'biweekly'): tapping the selected day unselects to allow default
    onChangeDays(exists ? [] : [dow]);
  }

  function renderDayHint(): string {
    if (selectedDays.length === 0) {
      if (frequency === 'twice_weekly') {
        return `No days chosen — defaults to ${WEEKDAY_NAMES_SHORT[defaultDow]} & ${WEEKDAY_NAMES_SHORT[defaultSecondDow]}`;
      }
      return `No day chosen — defaults to ${WEEKDAY_NAMES_SHORT[defaultDow]}`;
    }
    const labels = selectedDays.map((d) => WEEKDAY_NAMES_SHORT[d]);
    if (frequency === 'twice_weekly' && labels.length === 1) {
      return `Pick 1 more day, or saves as ${labels[0]}`;
    }
    return `Reminds on ${labels.join(' & ')}`;
  }

  return (
    <View style={styles.container}>
      <View style={styles.toggleRow}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={styles.title}>
            {mode === 'goal' ? 'Goal Reminder (Optional)' : 'Check-in Reminder (Optional)'}
          </Text>
          <Text style={styles.subtitle}>
            {mode === 'goal'
              ? 'Stops automatically once your goal is 100% achieved.'
              : 'Gentle nudge asking if you have money to set aside today.'}
          </Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={onToggle}
          trackColor={{ false: theme.colors.border, true: theme.colors.emerald }}
        />
      </View>

      {enabled ? (
        <View style={styles.body}>
          <Text style={styles.subLabel}>How often</Text>
          <View style={styles.freqRow}>
            {freqOptions.map((opt) => {
              const active = frequency === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.freqChip, active ? styles.freqChipActive : null]}
                  onPress={() => handleSelectFrequency(opt.key)}
                >
                  <Text style={[styles.freqChipText, active ? styles.freqChipTextActive : null]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {showsWeekdayPicker ? (
            <View style={styles.weekdaySection}>
              <Text style={styles.subLabel}>
                {frequency === 'twice_weekly' ? 'Pick up to 2 days' : 'Pick a day'}
              </Text>
              <View style={styles.weekdayRow}>
                {WEEKDAY_INITIALS.map((initial, dow) => {
                  const selected = selectedDays.includes(dow);
                  return (
                    <Pressable
                      key={WEEKDAY_NAMES_SHORT[dow]}
                      accessibilityLabel={WEEKDAY_NAMES_SHORT[dow]}
                      style={[styles.weekdayBtn, selected ? styles.weekdayBtnActive : null]}
                      onPress={() => handleToggleWeekday(dow)}
                    >
                      <Text
                        style={[
                          styles.weekdayText,
                          selected ? styles.weekdayTextActive : null,
                        ]}
                      >
                        {initial}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.hintText}>{renderDayHint()}</Text>
            </View>
          ) : null}

          <View style={styles.timeRow}>
            <Text style={styles.timeLabel}>Reminder time</Text>
            <Pressable style={styles.timePill} onPress={() => setTimePickerOpen(true)}>
              <Ionicons name="alarm-outline" size={15} color={theme.colors.forest} />
              <Text style={styles.timePillText}>{time}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <PremiumTimeModal
        visible={enabled && timePickerOpen}
        value={time}
        onConfirm={(nextTime) => {
          onChangeTime(nextTime);
          setTimePickerOpen(false);
        }}
        onClose={() => setTimePickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 16,
    padding: 14,
    marginTop: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    lineHeight: 17,
    marginTop: 2,
  },
  body: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  subLabel: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  freqRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  freqChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  freqChipActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  freqChipText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  freqChipTextActive: {
    color: theme.colors.lime,
  },
  weekdaySection: {
    marginTop: 14,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  weekdayBtn: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekdayBtnActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  weekdayText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.textSecondary,
  },
  weekdayTextActive: {
    color: theme.colors.lime,
  },
  hintText: {
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 7,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  timeLabel: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.full,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  timePillText: {
    fontSize: 13,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
  },
});
