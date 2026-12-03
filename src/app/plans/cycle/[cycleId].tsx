import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FooterNote } from '../../../components/FooterNote';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { getCycleDetail, reverseContribution } from '../../../db';
import {
  formatCurrency,
  formatDisplayDate,
  isActiveContribution,
  type Contribution,
  type Cycle,
  type CycleDayState,
  type Plan,
} from '../../../domain';
import { rescheduleAllReminders } from '../../../notifications';
import { theme } from '../../../theme';

export default function CycleDetailScreen() {
  const { cycleId } = useLocalSearchParams<{ cycleId: string }>();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    plan: Plan;
    cycle: Cycle;
    daysState: CycleDayState[];
    contributions: Contribution[];
  } | null>(null);

  const load = useCallback(async () => {
    if (!cycleId) return;
    try {
      const res = await getCycleDetail(cycleId);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [cycleId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function handleReverse(c: Contribution) {
    Alert.alert(
      'Reverse Contribution',
      `Reverse ${formatCurrency(c.amount_pesewas)}? The original record will remain visible as reversed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reverse',
          style: 'destructive',
          onPress: async () => {
            try {
              await reverseContribution(c.id);
              await rescheduleAllReminders();
              await load();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not reverse record.');
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Cycle Details" showBack />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.forest} />
        </View>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Cycle Details" showBack />
        <View style={styles.centered}>
          <Text style={styles.emptyText}>Cycle not found.</Text>
        </View>
      </View>
    );
  }

  const { plan, cycle, daysState, contributions } = data;
  const isArchived = plan.status === 'archived';
  const activeContribs = contributions.filter(isActiveContribution);
  const scheduledTotal = activeContribs
    .filter((c) => c.kind === 'scheduled')
    .reduce((s, c) => s + c.amount_pesewas, 0);
  const excessTotal = activeContribs
    .filter((c) => c.kind === 'excess')
    .reduce((s, c) => s + c.amount_pesewas, 0);

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={`Cycle ${cycle.cycle_number}`}
        subtitle={plan.name}
        showBack
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, theme.shadows.floating]}>
          <Text style={styles.heroOverline}>
            Started {formatDisplayDate(cycle.start_date)} · {cycle.duration_days} days
          </Text>
          <Text style={styles.heroMeta}>
            Snapshot: {formatCurrency(cycle.start_amount)} + {formatCurrency(cycle.daily_increase)}
            /day ({cycle.status})
          </Text>

          <View style={styles.totalsRow}>
            <View>
              <Text style={styles.totalLabel}>Scheduled Saved</Text>
              <Text style={styles.totalValue}>{formatCurrency(scheduledTotal)}</Text>
            </View>
            <View>
              <Text style={styles.totalLabel}>Separate Excess</Text>
              <Text style={[styles.totalValue, { color: theme.colors.lime }]}>
                {formatCurrency(excessTotal)}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, theme.shadows.card]}>
          <Text style={styles.sectionTitle}>Daily Breakdown</Text>
          {daysState.map((d, idx) => (
            <View
              key={d.dayNumber}
              style={[
                styles.dayRow,
                idx === daysState.length - 1 ? { borderBottomWidth: 0 } : null,
              ]}
            >
              <Text style={styles.dayLabel}>
                Day {d.dayNumber} · {formatCurrency(d.expectedPesewas)}
              </Text>
              <Text
                style={[
                  styles.dayStatus,
                  d.status === 'completed'
                    ? { color: theme.colors.success }
                    : d.status === 'missed'
                    ? { color: theme.colors.textMuted }
                    : { color: theme.colors.emerald },
                ]}
              >
                {d.status === 'completed'
                  ? 'Completed ✓'
                  : d.status === 'missed'
                  ? 'Missed'
                  : d.status === 'today_pending'
                  ? 'Today Pending'
                  : 'Upcoming'}
              </Text>
            </View>
          ))}
        </View>

        <View style={[styles.card, theme.shadows.card]}>
          <Text style={styles.sectionTitle}>Contribution Records</Text>
          {contributions.length === 0 ? (
            <Text style={styles.emptyText}>No contributions in this cycle.</Text>
          ) : (
            contributions.map((c, idx) => {
              const isReversed = c.reversed === 1;
              return (
                <View
                  key={c.id}
                  style={[
                    styles.recordRow,
                    idx === contributions.length - 1 ? { borderBottomWidth: 0 } : null,
                  ]}
                >
                  <View
                    style={[
                      styles.recordIcon,
                      {
                        backgroundColor: isReversed
                          ? theme.colors.dangerLight
                          : c.kind === 'excess'
                          ? theme.colors.accentLight
                          : theme.colors.limeSoft,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        isReversed
                          ? 'arrow-undo-outline'
                          : c.kind === 'excess'
                          ? 'sparkles-outline'
                          : 'checkmark-circle-outline'
                      }
                      size={18}
                      color={
                        isReversed
                          ? theme.colors.danger
                          : c.kind === 'excess'
                          ? theme.colors.accent
                          : theme.colors.forest
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.recordAmount, isReversed ? styles.reversedText : null]}>
                      {formatCurrency(c.amount_pesewas)} ·{' '}
                      {c.kind === 'excess' ? 'Separate Excess' : `Day ${c.day_number ?? '-'}`}
                      {isReversed ? ' (Reversed)' : ''}
                    </Text>
                    <Text style={styles.recordMeta}>
                      {new Date(c.recorded_at).toLocaleString()}
                    </Text>
                  </View>
                  {!isReversed && !isArchived ? (
                    <Pressable style={styles.reverseBtn} onPress={() => handleReverse(c)}>
                      <Text style={styles.reverseBtnText}>Reverse</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        <FooterNote />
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
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 26,
    padding: 20,
    marginBottom: theme.spacing.md,
  },
  heroOverline: {
    fontSize: 13.5,
    fontFamily: theme.fonts.medium,
    color: '#FFFFFF',
    marginBottom: 4,
  },
  heroMeta: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: 'rgba(255,255,255,0.7)',
  },
  totalsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xxl,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  totalLabel: {
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: 'rgba(255,255,255,0.68)',
    marginBottom: 2,
  },
  totalValue: {
    fontSize: 22,
    fontFamily: theme.fonts.bold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
    marginBottom: 10,
  },
  dayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  dayLabel: {
    fontSize: 14,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  dayStatus: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 10,
  },
  recordIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordAmount: {
    fontSize: 14,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  reversedText: {
    textDecorationLine: 'line-through',
    color: theme.colors.textMuted,
  },
  recordMeta: {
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
});
