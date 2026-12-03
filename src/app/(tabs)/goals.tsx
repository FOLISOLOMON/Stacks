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
import { AnimatedProgressBar } from '../../components/AnimatedProgressBar';
import { AppButton } from '../../components/AppButton';
import { FadeInView } from '../../components/FadeInView';
import { FooterNote } from '../../components/FooterNote';
import { ScalePressable } from '../../components/ScalePressable';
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
            <AppButton
              label="Create a Goal"
              variant="primary"
              size="md"
              onPress={() => router.push('/goals/new')}
            />
          </View>
        ) : (
          items.map(({ goal, progress }, idx) => {
            const stagger = Math.min(idx * 45, 225);
            return (
              <FadeInView key={goal.id} delay={stagger}>
                <ScalePressable
                  haptic="light"
                  contentStyle={[styles.card, theme.shadows.card]}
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

                  <AnimatedProgressBar
                    progress={progress.percent}
                    height={8}
                    fillColor={progress.achieved ? theme.colors.success : theme.colors.lime}
                    trackColor={theme.colors.surfaceMuted}
                    delay={80 + stagger}
                    style={{ marginBottom: 14 }}
                  />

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
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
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
    fontFamily: theme.fonts.medium,
  },
  badgeTextActive: {
    color: theme.colors.forest,
  },
  badgeTextAchieved: {
    color: theme.colors.success,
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
    borderRadius: theme.radius.full,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricLabel: {
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 14.5,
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
