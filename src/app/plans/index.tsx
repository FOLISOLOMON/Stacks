import { Link, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FooterNote } from '../../components/FooterNote';
import { listPlanSummaries, type PlanSummary } from '../../db';
import { formatCurrency, formatDisplayDate } from '../../domain';
import { theme } from '../../theme';

function getIncreasingStatusLabel(item: PlanSummary): {
  text: string;
  bg: string;
  color: string;
} {
  const { plan, latestCycle, currentDayNumber, todayCompleted } = item;
  if (!latestCycle || latestCycle.status === 'completed') {
    return {
      text: 'Cycle complete — start next',
      bg: theme.colors.accentLight,
      color: theme.colors.accent,
    };
  }
  if (plan.status === 'paused' || latestCycle.status === 'paused') {
    const dayLabel =
      latestCycle.paused_at_day !== null
        ? `Paused · Day ${latestCycle.paused_at_day} of ${latestCycle.duration_days}`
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
      text: `Day ${currentDayNumber} of ${latestCycle.duration_days} · Recorded ✓`,
      bg: theme.colors.successLight,
      color: theme.colors.success,
    };
  }
  return {
    text: `Day ${currentDayNumber} of ${latestCycle.duration_days} · Today pending`,
    bg: theme.colors.primaryLight,
    color: theme.colors.primaryDark,
  };
}

export default function PlansListScreen() {
  const router = useRouter();
  const [summaries, setSummaries] = useState<PlanSummary[]>([]);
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

  const increasingPlans = summaries.filter((s) => s.plan.type === 'increasing');
  const flexiblePlans = summaries.filter((s) => s.plan.type === 'flexible');

  return (
    <View style={styles.screen}>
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
      >
        <View style={styles.topRow}>
          <Text style={styles.subtitle}>
            Each plan tracks its own records separately.
          </Text>
          <Link href="/plans/archived" asChild>
            <Pressable style={styles.archivedLink}>
              <Text style={styles.archivedLinkText}>Archived</Text>
            </Pressable>
          </Link>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={theme.colors.primary} style={styles.loader} />
        ) : summaries.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No active savings plans</Text>
            <Text style={styles.emptyText}>
              Create an Increasing Savings challenge or a Flexible Savings plan to start recording your savings.
            </Text>
            <Pressable
              style={styles.emptyButton}
              onPress={() => router.push('/plans/new')}
            >
              <Text style={styles.emptyButtonText}>Create a Plan</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {increasingPlans.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Increasing Savings</Text>
                {increasingPlans.map((item) => {
                  const badge = getIncreasingStatusLabel(item);
                  return (
                    <Pressable
                      key={item.plan.id}
                      style={({ pressed }) => [
                        styles.card,
                        pressed ? styles.cardPressed : null,
                      ]}
                      onPress={() => router.push(`/plans/${item.plan.id}`)}
                    >
                      <View style={styles.cardHeader}>
                        <Text style={styles.planName}>{item.plan.name}</Text>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.color }]}>
                            {badge.text}
                          </Text>
                        </View>
                      </View>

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
                            <Text style={styles.metricLabel}>Today</Text>
                            <Text style={[styles.metricValue, { color: theme.colors.primary }]}>
                              {formatCurrency(item.todayExpectedPesewas)}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {flexiblePlans.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Flexible Savings</Text>
                {flexiblePlans.map((item) => (
                  <Pressable
                    key={item.plan.id}
                    style={({ pressed }) => [
                      styles.card,
                      pressed ? styles.cardPressed : null,
                    ]}
                    onPress={() => router.push(`/plans/${item.plan.id}`)}
                  >
                    <View style={styles.cardHeader}>
                      <Text style={styles.planName}>{item.plan.name}</Text>
                      <View
                        style={[styles.badge, { backgroundColor: theme.colors.surfaceMuted }]}
                      >
                        <Text style={[styles.badgeText, { color: theme.colors.textSecondary }]}>
                          Flexible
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
                          <Text style={styles.metricLabel}>Suggested</Text>
                          <Text style={styles.metricValue}>
                            {formatCurrency(item.plan.suggested_amount)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}

        <FooterNote />
      </ScrollView>

      <Pressable
        style={({ pressed }) => [styles.fab, pressed ? styles.fabPressed : null]}
        onPress={() => router.push('/plans/new')}
      >
        <Text style={styles.fabText}>+ New Plan</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  content: {
    padding: theme.spacing.lg,
    paddingBottom: 96,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  subtitle: {
    flex: 1,
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginRight: 12,
  },
  archivedLink: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  archivedLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  loader: {
    marginTop: 48,
  },
  section: {
    marginBottom: theme.spacing.lg,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: theme.spacing.sm,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  cardPressed: {
    opacity: 0.85,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: theme.spacing.md,
  },
  planName: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.text,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xl,
  },
  metric: {},
  metricLabel: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.text,
  },
  emptyBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    marginTop: theme.spacing.lg,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: theme.spacing.lg,
  },
  emptyButton: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    right: theme.spacing.lg,
    bottom: theme.spacing.xl,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: theme.radius.full,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  fabPressed: {
    opacity: 0.9,
  },
  fabText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
