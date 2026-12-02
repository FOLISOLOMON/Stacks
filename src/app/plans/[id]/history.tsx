import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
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
import { getIncreasingPlanDetail, reverseContribution, type IncreasingPlanDetail } from '../../../db';
import {
  formatCurrency,
  formatDisplayDate,
  isActiveContribution,
  type Contribution,
} from '../../../domain';
import { rescheduleAllReminders } from '../../../notifications';
import { theme } from '../../../theme';

export default function PlanHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<IncreasingPlanDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getIncreasingPlanDetail(id);
      setDetail(data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function handleReverse(c: Contribution) {
    Alert.alert(
      'Reverse Contribution',
      `Reverse ${formatCurrency(c.amount_pesewas)}? The original transaction stays in history as reversed.`,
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

  if (!detail) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>Plan not found.</Text>
      </View>
    );
  }

  const isArchived = detail.plan.status === 'archived';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>Cycles ({detail.cycles.length})</Text>
      {detail.cycles.map((cycle) => {
        const cycleContribs = detail.contributions.filter(
          (c) => c.cycle_id === cycle.id && isActiveContribution(c)
        );
        const cycleTotal = cycleContribs.reduce((s, c) => s + c.amount_pesewas, 0);

        return (
          <Pressable
            key={cycle.id}
            style={({ pressed }) => [styles.cycleCard, pressed ? styles.pressed : null]}
            onPress={() => router.push(`/plans/cycle/${cycle.id}`)}
          >
            <View style={styles.cycleTop}>
              <Text style={styles.cycleTitle}>Cycle {cycle.cycle_number}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{cycle.status.toUpperCase()}</Text>
              </View>
            </View>
            <Text style={styles.cycleSub}>
              Started {formatDisplayDate(cycle.start_date)} · {cycle.duration_days} days (
              {formatCurrency(cycle.start_amount)} + {formatCurrency(cycle.daily_increase)}/day)
            </Text>
            <View style={styles.cycleBottom}>
              <Text style={styles.cycleTotal}>Saved: {formatCurrency(cycleTotal)}</Text>
              <Text style={styles.inspectLink}>Inspect Cycle ›</Text>
            </View>
          </Pressable>
        );
      })}

      <Text style={[styles.sectionTitle, { marginTop: theme.spacing.md }]}>
        All Contribution Records
      </Text>
      <View style={styles.recordsCard}>
        {detail.contributions.length === 0 ? (
          <Text style={styles.emptyText}>No contributions recorded yet.</Text>
        ) : (
          detail.contributions.map((c) => {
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
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: theme.spacing.sm,
  },
  cycleCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  pressed: {
    opacity: 0.85,
  },
  cycleTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cycleTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.text,
  },
  badge: {
    backgroundColor: theme.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textSecondary,
  },
  cycleSub: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: 10,
  },
  cycleBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cycleTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  inspectLink: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  recordsCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  emptyText: {
    fontSize: 14,
    color: theme.colors.textMuted,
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
