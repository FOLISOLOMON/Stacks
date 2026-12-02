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
import { listGoals, type GoalWithProgress } from '../../db';
import { formatCurrency } from '../../domain';
import { theme } from '../../theme';

export default function GoalsListScreen() {
  const router = useRouter();
  const [items, setItems] = useState<GoalWithProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await listGoals('active');
      setItems(data);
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
            Goals are independent from your savings plans.
          </Text>
          <Link href="/goals/archived" asChild>
            <Pressable style={styles.archivedLink}>
              <Text style={styles.archivedLinkText}>Archived</Text>
            </Pressable>
          </Link>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={theme.colors.primary} style={styles.loader} />
        ) : items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No active goals</Text>
            <Text style={styles.emptyText}>
              Create a Goal to track progress toward a laptop, phone, emergency fund, or any target.
            </Text>
            <Pressable style={styles.emptyButton} onPress={() => router.push('/goals/new')}>
              <Text style={styles.emptyButtonText}>Create a Goal</Text>
            </Pressable>
          </View>
        ) : (
          items.map(({ goal, progress }) => {
            const barWidth = `${Math.min(100, progress.percent)}%` as const;
            return (
              <Pressable
                key={goal.id}
                style={({ pressed }) => [styles.card, pressed ? styles.cardPressed : null]}
                onPress={() => router.push(`/goals/${goal.id}`)}
              >
                <View style={styles.cardHeader}>
                  <Text style={styles.goalName}>{goal.name}</Text>
                  <View
                    style={[
                      styles.badge,
                      progress.achieved ? styles.badgeAchieved : styles.badgeActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        progress.achieved ? styles.badgeTextAchieved : styles.badgeTextActive,
                      ]}
                    >
                      {progress.achieved ? `Achieved (${progress.percent}%)` : `${progress.percent}%`}
                    </Text>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: barWidth,
                        backgroundColor: progress.achieved
                          ? theme.colors.success
                          : theme.colors.primary,
                      },
                    ]}
                  />
                </View>

                <View style={styles.metricsRow}>
                  <Text style={styles.metricText}>
                    Recorded: <Text style={styles.metricBold}>{formatCurrency(progress.recordedPesewas)}</Text>
                  </Text>
                  <Text style={styles.metricText}>
                    Target: <Text style={styles.metricBold}>{formatCurrency(progress.targetPesewas)}</Text>
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}

        <FooterNote />
      </ScrollView>

      <Pressable
        style={({ pressed }) => [styles.fab, pressed ? styles.fabPressed : null]}
        onPress={() => router.push('/goals/new')}
      >
        <Text style={styles.fabText}>+ New Goal</Text>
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
    alignItems: 'center',
    gap: 8,
    marginBottom: theme.spacing.md,
  },
  goalName: {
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
  badgeActive: {
    backgroundColor: theme.colors.primaryLight,
  },
  badgeAchieved: {
    backgroundColor: theme.colors.successLight,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  badgeTextActive: {
    color: theme.colors.primaryDark,
  },
  badgeTextAchieved: {
    color: theme.colors.success,
  },
  progressTrack: {
    height: 10,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: theme.spacing.md,
  },
  progressFill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricText: {
    fontSize: 13,
    color: theme.colors.textSecondary,
  },
  metricBold: {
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
