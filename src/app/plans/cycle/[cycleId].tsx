import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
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
  const navigation = useNavigation();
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
      if (res) {
        navigation.setOptions({
          title: `${res.plan.name} · Cycle ${res.cycle.cycle_number}`,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [cycleId, navigation]);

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
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>Cycle not found.</Text>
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
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>
          Cycle {cycle.cycle_number} ({cycle.status})
        </Text>
        <Text style={styles.meta}>
          Started {formatDisplayDate(cycle.start_date)} · {cycle.duration_days} days
        </Text>
        <Text style={styles.meta}>
          Schedule snapshot: {formatCurrency(cycle.start_amount)} start +{' '}
          {formatCurrency(cycle.daily_increase)}/day
        </Text>
        <View style={styles.totalsRow}>
          <View>
            <Text style={styles.totalLabel}>Scheduled Saved</Text>
            <Text style={styles.totalValue}>{formatCurrency(scheduledTotal)}</Text>
          </View>
          <View>
            <Text style={styles.totalLabel}>Separate Excess</Text>
            <Text style={[styles.totalValue, { color: theme.colors.accent }]}>
              {formatCurrency(excessTotal)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Daily Breakdown</Text>
        {daysState.map((d) => (
          <View key={d.dayNumber} style={styles.dayRow}>
            <Text style={styles.dayLabel}>
              Day {d.dayNumber} ({formatCurrency(d.expectedPesewas)})
            </Text>
            <Text
              style={[
                styles.dayStatus,
                d.status === 'completed'
                  ? { color: theme.colors.success }
                  : d.status === 'missed'
                  ? { color: theme.colors.textMuted }
                  : { color: theme.colors.primary },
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

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Contribution Records</Text>
        {contributions.length === 0 ? (
          <Text style={styles.emptyText}>No contributions in this cycle.</Text>
        ) : (
          contributions.map((c) => {
            const isReversed = c.reversed === 1;
            return (
              <View key={c.id} style={styles.recordRow}>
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
    fontSize: 14,
    color: theme.colors.textMuted,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 4,
  },
  meta: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: 2,
  },
  totalsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xl,
    marginTop: theme.spacing.md,
    paddingTop: theme.spacing.md,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  totalLabel: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: theme.colors.text,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
  },
  dayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  dayLabel: {
    fontSize: 14,
    color: theme.colors.text,
  },
  dayStatus: {
    fontSize: 13,
    fontWeight: '700',
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 10,
  },
  recordAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.text,
  },
  reversedText: {
    textDecorationLine: 'line-through',
    color: theme.colors.textMuted,
  },
  recordMeta: {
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
});
