import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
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
import { FooterNote } from '../../components/FooterNote';
import { ScreenHeader } from '../../components/ScreenHeader';
import { listGoals, restoreGoal, type GoalWithProgress } from '../../db';
import { formatCurrency } from '../../domain';
import { theme } from '../../theme';

export default function ArchivedGoalsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<GoalWithProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await listGoals('archived');
      setItems(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function handleRestore(item: GoalWithProgress) {
    Alert.alert(
      'Restore Goal',
      `Restore "${item.goal.name}" back to your active Goals?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            setRestoringId(item.goal.id);
            try {
              await restoreGoal(item.goal.id);
              await load();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not restore goal.');
            } finally {
              setRestoringId(null);
            }
          },
        },
      ]
    );
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Archived Goals"
        subtitle="Historical goal records — restore anytime"
        showBack
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator size="large" color={theme.colors.forest} style={styles.loader} />
        ) : items.length === 0 ? (
          <View style={[styles.emptyBox, theme.shadows.card]}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="archive-outline" size={26} color={theme.colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No archived goals</Text>
            <Text style={styles.emptyText}>
              Archived goals appear here once retired from active tracking.
            </Text>
          </View>
        ) : (
          items.map((item) => {
            const { goal, progress } = item;
            const isBusy = restoringId === goal.id;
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
                  <Text style={styles.goalName}>{goal.name}</Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Archived · {progress.percent}%</Text>
                  </View>
                </View>

                <View style={styles.cardBottom}>
                  <Text style={styles.meta}>
                    {formatCurrency(progress.recordedPesewas)} /{' '}
                    {formatCurrency(progress.targetPesewas)}
                  </Text>
                  <Pressable
                    style={({ pressed }) => [
                      styles.restoreBtn,
                      pressed ? styles.pressed : null,
                      isBusy ? { opacity: 0.6 } : null,
                    ]}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleRestore(item);
                    }}
                    disabled={isBusy}
                  >
                    <Ionicons name="refresh-outline" size={14} color={theme.colors.forest} />
                    <Text style={styles.restoreBtnText}>
                      {isBusy ? 'Restoring...' : 'Restore'}
                    </Text>
                  </Pressable>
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
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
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
    marginBottom: 12,
  },
  pressed: {
    opacity: 0.85,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  goalName: {
    flex: 1,
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
  },
  badge: {
    backgroundColor: theme.colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textMuted,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  meta: {
    fontSize: 14,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.textSecondary,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.limeSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
  },
  restoreBtnText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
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
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
});
