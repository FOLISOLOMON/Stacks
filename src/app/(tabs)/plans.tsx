import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AnimatedProgressBar } from '../../components/AnimatedProgressBar';
import { AppButton } from '../../components/AppButton';
import { FadeInView } from '../../components/FadeInView';
import { ScalePressable } from '../../components/ScalePressable';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SuccessToast } from '../../components/SuccessToast';
import { listPlanSummaries, recordToday, type PlanSummary } from '../../db';
import { formatCurrency, formatDisplayDate } from '../../domain';
import { hapticSelection, hapticSuccess } from '../../haptics';
import { rescheduleAllReminders } from '../../notifications';
import { theme } from '../../theme';

type FilterTab = 'all' | 'increasing' | 'flexible';

function getIncreasingBadge(item: PlanSummary): {
  text: string;
  bg: string;
  color: string;
} {
  const { plan, latestCycle, currentDayNumber, todayCompleted } = item;
  if (!latestCycle || latestCycle.status === 'completed') {
    return {
      text: 'Cycle complete',
      bg: theme.colors.accentLight,
      color: theme.colors.accent,
    };
  }
  if (plan.status === 'paused' || latestCycle.status === 'paused') {
    const dayLabel =
      latestCycle.paused_at_day !== null
        ? `Paused · Day ${latestCycle.paused_at_day}/${latestCycle.duration_days}`
        : 'Paused';
    return {
      text: dayLabel,
      bg: theme.colors.accentLight,
      color: theme.colors.accent,
    };
  }
  if (latestCycle.status === 'scheduled' || currentDayNumber === null) {
    return {
      text: `Starts ${formatDisplayDate(latestCycle.start_date)}`,
      bg: theme.colors.surfaceMuted,
      color: theme.colors.textSecondary,
    };
  }
  if (todayCompleted) {
    return {
      text: `Day ${currentDayNumber}/${latestCycle.duration_days} · Done ✓`,
      bg: theme.colors.successLight,
      color: theme.colors.success,
    };
  }
  return {
    text: `Day ${currentDayNumber}/${latestCycle.duration_days} · Pending`,
    bg: theme.colors.limeSoft,
    color: theme.colors.forest,
  };
}

export default function PlansTabScreen() {
  const router = useRouter();
  const [summaries, setSummaries] = useState<PlanSummary[]>([]);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await listPlanSummaries(false);
      setSummaries(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const { increasingCount, flexibleCount } = useMemo(() => {
    let inc = 0;
    let flex = 0;
    for (const s of summaries) {
      if (s.plan.type === 'increasing') inc += 1;
      else flex += 1;
    }
    return { increasingCount: inc, flexibleCount: flex };
  }, [summaries]);

  const filtered = useMemo(() => {
    if (filter === 'all') return summaries;
    return summaries.filter((s) => s.plan.type === filter);
  }, [summaries, filter]);

  async function handleQuickSave(item: PlanSummary) {
    if (savingPlanId) return;
    setSavingPlanId(item.plan.id);
    try {
      const res = await recordToday(item.plan.id);
      if (res.status === 'recorded') {
        await rescheduleAllReminders();
        await load();
        hapticSuccess();
        setToastMsg(`+${formatCurrency(res.scheduledPesewas)} recorded for ${item.plan.name}!`);
        setToastKey((k) => k + 1);
        return;
      }
      if (res.status === 'already_recorded') {
        Alert.alert('Already Recorded', `Day ${res.dayNumber} is already recorded today.`);
      } else {
        Alert.alert('Cannot Record', res.reason);
      }
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not record contribution.');
    } finally {
      setSavingPlanId(null);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Savings Plans"
        subtitle="Each plan keeps its own independent totals"
        rightSlot={
          <>
            <Link href="/plans/archived" asChild>
              <Pressable style={styles.archivedPill}>
                <Text style={styles.archivedPillText}>Archived</Text>
              </Pressable>
            </Link>
            <Pressable
              style={({ pressed }) => [styles.addCircleBtn, pressed ? styles.pressed : null]}
              onPress={() => router.push('/plans/new')}
            >
              <Ionicons name="add" size={22} color={theme.colors.lime} />
            </Pressable>
          </>
        }
      />

      {/* Segmented Filter Pills */}
      <View style={styles.filterRow}>
        {(
          [
            { key: 'all', label: `All (${summaries.length})` },
            { key: 'increasing', label: `Increasing (${increasingCount})` },
            { key: 'flexible', label: `Flexible (${flexibleCount})` },
          ] as { key: FilterTab; label: string }[]
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.filterPill, active ? styles.filterPillActive : null]}
              onPress={() => {
                hapticSelection();
                setFilter(tab.key);
              }}
            >
              <Text style={[styles.filterText, active ? styles.filterTextActive : null]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator size="large" color={theme.colors.forest} style={styles.loader} />
        ) : filtered.length === 0 ? (
          <View style={[styles.emptyBox, theme.shadows.card]}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="layers-outline" size={26} color={theme.colors.forest} />
            </View>
            <Text style={styles.emptyTitle}>No active savings plans</Text>
            <Text style={styles.emptyText}>
              Create an Increasing Savings challenge or a Flexible Savings plan to begin recording.
            </Text>
            <AppButton
              label="Create Savings Plan"
              variant="primary"
              size="md"
              onPress={() => router.push('/plans/new')}
            />
          </View>
        ) : (
          filtered.map((item, idx) => {
            const stagger = Math.min(idx * 45, 225);
            if (item.plan.type === 'increasing') {
              const badge = getIncreasingBadge(item);
              const dur = item.latestCycle?.duration_days ?? 30;
              const dayProg =
                item.latestCycle?.status === 'completed'
                  ? dur
                  : item.currentDayNumber !== null
                  ? Math.min(dur, Math.max(0, item.currentDayNumber))
                  : 0;
              const pct = Math.min(100, Math.round((dayProg / dur) * 100));

              const canQuickSave =
                item.plan.status === 'active' &&
                item.latestCycle?.status === 'active' &&
                item.currentDayNumber !== null &&
                item.todayExpectedPesewas !== null &&
                !item.todayCompleted;
              const isSavingThis = savingPlanId === item.plan.id;

              return (
                <FadeInView key={item.plan.id} delay={stagger}>
                  <View style={[styles.card, theme.shadows.card]}>
                    <ScalePressable
                      haptic="light"
                      onPress={() => router.push(`/plans/${item.plan.id}`)}
                    >
                      <View style={styles.cardHeader}>
                        <View style={styles.cardTitleGroup}>
                          <View style={styles.planIconCircle}>
                            <Ionicons name="trending-up" size={18} color={theme.colors.forest} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.planName} numberOfLines={1}>
                              {item.plan.name}
                            </Text>
                            <Text style={styles.planTypeSub}>Increasing Savings</Text>
                          </View>
                        </View>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.color }]}>
                            {badge.text}
                          </Text>
                        </View>
                      </View>

                      <AnimatedProgressBar
                        progress={pct}
                        height={8}
                        fillColor={theme.colors.lime}
                        trackColor={theme.colors.surfaceMuted}
                        delay={80 + stagger}
                        style={{ marginBottom: 14 }}
                      />

                      <View style={styles.metricsRow}>
                        <View style={styles.metric}>
                          <Text style={styles.metricLabel}>Cycle Total</Text>
                          <Text style={styles.metricValue}>
                            {formatCurrency(item.cycleTotalPesewas)}
                          </Text>
                        </View>
                        <View style={styles.metric}>
                          <Text style={styles.metricLabel}>Lifetime</Text>
                          <Text style={styles.metricValue}>
                            {formatCurrency(item.lifetimeTotalPesewas)}
                          </Text>
                        </View>
                        {item.todayExpectedPesewas !== null &&
                        item.plan.status === 'active' &&
                        item.latestCycle?.status === 'active' ? (
                          <View style={styles.metric}>
                            <Text style={styles.metricLabel}>Today Target</Text>
                            <Text style={[styles.metricValue, { color: theme.colors.emerald }]}>
                              {formatCurrency(item.todayExpectedPesewas)}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </ScalePressable>

                    {canQuickSave && item.todayExpectedPesewas !== null ? (
                      <View style={styles.quickActionFooter}>
                        <Text style={styles.quickActionLabel}>
                          Day {item.currentDayNumber} due today
                        </Text>
                        <ScalePressable
                          haptic="light"
                          disabled={savingPlanId !== null}
                          onPress={() => handleQuickSave(item)}
                          contentStyle={[
                            styles.quickSavePill,
                            isSavingThis ? { opacity: 0.7 } : null,
                          ]}
                        >
                          <Ionicons
                            name="checkmark-circle"
                            size={15}
                            color={theme.colors.forest}
                          />
                          <Text style={styles.quickSavePillText}>
                            {isSavingThis
                              ? 'Saving...'
                              : `Save ${formatCurrency(item.todayExpectedPesewas)}`}
                          </Text>
                        </ScalePressable>
                      </View>
                    ) : null}
                  </View>
                </FadeInView>
              );
            }

            return (
              <FadeInView key={item.plan.id} delay={stagger}>
                <ScalePressable
                  haptic="light"
                  contentStyle={[styles.card, theme.shadows.card]}
                  onPress={() => router.push(`/plans/${item.plan.id}`)}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleGroup}>
                      <View
                        style={[
                          styles.planIconCircle,
                          { backgroundColor: theme.colors.surfaceMuted },
                        ]}
                      >
                        <Ionicons name="wallet-outline" size={18} color={theme.colors.emerald} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.planName} numberOfLines={1}>
                          {item.plan.name}
                        </Text>
                        <Text style={styles.planTypeSub}>Flexible Savings</Text>
                      </View>
                    </View>
                    <View style={[styles.badge, { backgroundColor: theme.colors.surfaceMuted }]}>
                      <Text style={[styles.badgeText, { color: theme.colors.textSecondary }]}>
                        Unrestricted
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.metric}>
                      <Text style={styles.metricLabel}>Accumulated Total</Text>
                      <Text style={styles.metricValue}>
                        {formatCurrency(item.lifetimeTotalPesewas)}
                      </Text>
                    </View>
                    {item.plan.suggested_amount !== null ? (
                      <View style={styles.metric}>
                        <Text style={styles.metricLabel}>Suggested Guide</Text>
                        <Text style={styles.metricValue}>
                          {formatCurrency(item.plan.suggested_amount)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </ScalePressable>
              </FadeInView>
            );
          })
        )}
      </ScrollView>

      <SuccessToast message={toastMsg} triggerKey={toastKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  archivedPill: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: theme.radius.full,
    backgroundColor: '#EEF2EF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  archivedPillText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.forest,
  },
  addCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: theme.spacing.lg,
    gap: 8,
    marginBottom: theme.spacing.md,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  filterPillActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  filterText: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: theme.colors.textSecondary,
  },
  filterTextActive: {
    color: theme.colors.lime,
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: 116,
  },
  loader: {
    marginTop: 48,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 14,
  },
  cardTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  planIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.limeSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  planName: {
    fontSize: 16.5,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
  },
  planTypeSub: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: theme.fonts.medium,
  },
  progressTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.lime,
    borderRadius: theme.radius.full,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xl,
  },
  metric: {},
  metricLabel: {
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  quickActionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    gap: 10,
  },
  quickActionLabel: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: theme.colors.textSecondary,
  },
  quickSavePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.lime,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
  },
  quickSavePillText: {
    fontSize: 13,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
  },
  emptyBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.limeSoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.3,
    color: theme.colors.text,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: theme.spacing.lg,
  },
});
