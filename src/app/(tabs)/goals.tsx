import { Ionicons } from '@expo/vector-icons';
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
import { ScreenHeader } from '../../components/ScreenHeader';
import { listGoals, type GoalWithProgress } from '../../db';
import { formatCurrency } from '../../domain';
import { theme } from '../../theme';

export default function GoalsTabScreen() {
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
      <ScreenHeader
        title="Goals"
        subtitle="Independent targets tracked separately"
        rightSlot={
          <>
            <Link href="/goals/archived" asChild>
              <Pressable style={styles.archivedPill}>
                <Text style={styles.archivedPillText}>Archived</Text>
              </Pressable>
            </Link>
            <Pressable
              style={({ pressed }) => [styles.addCircleBtn, pressed ? styles.pressed : null]}
              onPress={() => router.push('/goals/new')}
            >
              <Ionicons name="add" size={22} color={theme.colors.lime} />
            </Pressable>
          </>
        }
      />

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
        ) : items.length === 0 ? (
          <View style={[styles.emptyBox, theme.shadows.card]}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="flag-outline" size={26} color={theme.colors.forest} />
            </View>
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
                style={({ pressed }) => [
                  styles.card,
                  theme.shadows.card,
                  pressed ? styles.pressed : null,
                ]}
                onPress={() => router.push(`/goals/${goal.id}`)}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.titleRow}>
                    <View
                      style={[
                        styles.iconCircle,
                        {
                          backgroundColor: progress.achieved
                            ? theme.colors.successLight
                            : theme.colors.limeSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name={progress.achieved ? 'checkmark-done' : 'flag'}
                        size={18}
                        color={progress.achieved ? theme.colors.success : theme.colors.forest}
                      />
                    </View>
                    <Text style={styles.goalName} numberOfLines={1}>
                      {goal.name}
                    </Text>
                  </View>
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
                      {progress.achieved
                        ? `Achieved · ${progress.percent}%`
                        : `${progress.percent}%`}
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
                          : theme.colors.lime,
                      },
                    ]}
                  />
                </View>

                <View style={styles.metricsRow}>
                  <View>
                    <Text style={styles.metricLabel}>Recorded</Text>
                    <Text style={styles.metricValue}>
                      {formatCurrency(progress.recordedPesewas)}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.metricLabel}>Remaining</Text>
                    <Text style={styles.metricValue}>
                      {formatCurrency(progress.remainingPesewas)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.metricLabel}>Target</Text>
                    <Text style={styles.metricValue}>
                      {formatCurrency(progress.targetPesewas)}
                    </Text>
                  </View>
                </View>
              </Pressable>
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
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  archivedPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: theme.colors.textSecondary,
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
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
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
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  goalName: {
    flex: 1,
    fontSize: 16.5,
    fontWeight: '800',
    color: theme.colors.text,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  badgeActive: {
    backgroundColor: theme.colors.limeSoft,
  },
  badgeAchieved: {
    backgroundColor: theme.colors.successLight,
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  badgeTextActive: {
    color: theme.colors.forest,
  },
  badgeTextAchieved: {
    color: theme.colors.success,
  },
  progressTrack: {
    height: 11,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricLabel: {
    fontSize: 11.5,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 14.5,
    fontWeight: '800',
    color: theme.colors.text,
  },
  emptyBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: 24,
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
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13.5,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: theme.spacing.lg,
  },
  emptyButton: {
    backgroundColor: theme.colors.forest,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: theme.radius.full,
  },
  emptyButtonText: {
    color: theme.colors.lime,
    fontSize: 14.5,
    fontWeight: '800',
  },
});
