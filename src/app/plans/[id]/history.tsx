import { Ionicons } from '@expo/vector-icons';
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
import { AnimatedProgressBar } from '../../../components/AnimatedProgressBar';
import { FadeInView } from '../../../components/FadeInView';
import { FooterNote } from '../../../components/FooterNote';
import { ScalePressable } from '../../../components/ScalePressable';
import { ScreenHeader } from '../../../components/ScreenHeader';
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
      <View style={styles.screen}>
        <ScreenHeader title="Cycle History" showBack />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.forest} />
        </View>
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Cycle History" showBack />
        <View style={styles.centered}>
          <Text style={styles.emptyText}>Plan not found.</Text>
        </View>
      </View>
    );
  }

  const isArchived = detail.plan.status === 'archived';
  const cycleStats = detail.cycles.map((cycle) => {
    const total = detail.contributions
      .filter((c) => c.cycle_id === cycle.id && isActiveContribution(c))
      .reduce((s, c) => s + c.amount_pesewas, 0);
    return { cycle, total };
  });
  const maxTotal = Math.max(1, ...cycleStats.map((item) => item.total));

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Cycle History" subtitle={detail.plan.name} showBack />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Image 3-inspired Horizontal Lime Comparison Chart */}
        {cycleStats.length > 0 ? (
          <FadeInView delay={0}>
            <View style={[styles.chartCard, theme.shadows.card]}>
              <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>Cycle Totals Comparison</Text>
                <Ionicons name="bar-chart-outline" size={18} color={theme.colors.textMuted} />
              </View>
              {cycleStats.map(({ cycle, total }, idx) => {
                const barPct = total > 0 ? Math.max(8, Math.round((total / maxTotal) * 100)) : 0;
                return (
                  <View key={cycle.id} style={styles.barGroup}>
                    <View style={styles.barLabelRow}>
                      <Text style={styles.barLabel}>Cycle {cycle.cycle_number}</Text>
                      <Text style={styles.barAmount}>({formatCurrency(total)})</Text>
                    </View>
                    <AnimatedProgressBar
                      progress={barPct}
                      height={12}
                      fillColor={theme.colors.lime}
                      trackColor={theme.colors.surfaceMuted}
                      delay={100 + idx * 65}
                    />
                  </View>
                );
              })}
            </View>
          </FadeInView>
        ) : null}

        <Text style={styles.sectionTitle}>Cycles ({detail.cycles.length})</Text>
        {cycleStats.map(({ cycle, total }, idx) => (
          <FadeInView key={cycle.id} delay={Math.min(idx * 45, 200)}>
            <ScalePressable
              haptic="light"
              contentStyle={[styles.cycleCard, theme.shadows.card]}
              onPress={() => router.push(`/plans/cycle/${cycle.id}`)}
            >
              <View style={styles.cycleTop}>
                <Text style={styles.cycleTitle}>Cycle {cycle.cycle_number}</Text>
                <View
                  style={[
                    styles.badge,
                    cycle.status === 'active'
                      ? { backgroundColor: theme.colors.limeSoft }
                      : { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      cycle.status === 'active'
                        ? { color: theme.colors.forest }
                        : { color: theme.colors.textSecondary },
                    ]}
                  >
                    {cycle.status.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={styles.cycleSub}>
                Started {formatDisplayDate(cycle.start_date)} · {cycle.duration_days} days (
                {formatCurrency(cycle.start_amount)} + {formatCurrency(cycle.daily_increase)}/day)
              </Text>
              <View style={styles.cycleBottom}>
                <Text style={styles.cycleTotal}>Saved: {formatCurrency(total)}</Text>
                <View style={styles.inspectRow}>
                  <Text style={styles.inspectLink}>Inspect</Text>
                  <Ionicons name="chevron-forward" size={14} color={theme.colors.emerald} />
                </View>
              </View>
            </ScalePressable>
          </FadeInView>
        ))}

        <Text style={[styles.sectionTitle, { marginTop: theme.spacing.md }]}>
          All Contribution Records
        </Text>
        <View style={[styles.recordsCard, theme.shadows.card]}>
          {detail.contributions.length === 0 ? (
            <Text style={styles.emptyText}>No contributions recorded yet.</Text>
          ) : (
            detail.contributions.map((c, idx) => {
              const isReversed = c.reversed === 1;
              const isLast = idx === detail.contributions.length - 1;
              return (
                <View
                  key={c.id}
                  style={[styles.recordRow, isLast ? { borderBottomWidth: 0 } : null]}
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
  chartCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.lg,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  chartTitle: {
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
  },
  barGroup: {
    marginBottom: 12,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  barLabel: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  barAmount: {
    fontSize: 13,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.accent,
  },
  barTrack: {
    height: 12,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: theme.colors.lime,
    borderRadius: theme.radius.full,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    letterSpacing: -0.25,
    marginBottom: theme.spacing.sm,
  },
  cycleCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 16,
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
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: theme.fonts.medium,
  },
  cycleSub: {
    fontSize: 13,
    fontFamily: theme.fonts.regular,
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
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  inspectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  inspectLink: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.emerald,
  },
  recordsCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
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
