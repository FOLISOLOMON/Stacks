import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { FooterNote } from '../../components/FooterNote';
import { ScalePressable } from '../../components/ScalePressable';
import { ScreenHeader } from '../../components/ScreenHeader';
import { listPlanSummaries, type PlanSummary } from '../../db';
import { formatCurrency, formatDisplayDate } from '../../domain';
import { hapticSelection } from '../../haptics';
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

  const filtered = useMemo(() => {
    if (filter === 'all') return summaries;
    return summaries.filter((s) => s.plan.type === filter);
  }, [summaries, filter]);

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
        {(['all', 'increasing', 'flexible'] as FilterTab[]).map((tab) => {
          const active = filter === tab;
          return (
            <Pressable
              key={tab}
              style={[styles.filterPill, active ? styles.filterPillActive : null]}
              onPress={() => {
                hapticSelection();
                setFilter(tab);
              }}
            >
              <Text style={[styles.filterText, active ? styles.filterTextActive : null]}>
                {tab === 'all' ? 'All Plans' : tab === 'increasing' ? 'Increasing' : 'Flexible'}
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

              return (
                <FadeInView key={item.plan.id} delay={stagger}>
                  <ScalePressable
                    haptic="light"
                    contentStyle={[styles.card, theme.shadows.card]}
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
