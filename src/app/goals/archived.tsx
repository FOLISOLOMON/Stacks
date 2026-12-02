import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FooterNote } from '../../components/FooterNote';
import { listGoals, type GoalWithProgress } from '../../db';
import { formatCurrency } from '../../domain';
import { theme } from '../../theme';

export default function ArchivedGoalsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<GoalWithProgress[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.subtitle}>
        Archived goals are read-only. All recorded contributions are preserved.
      </Text>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={styles.loader} />
      ) : items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No archived goals</Text>
          <Text style={styles.emptyText}>
            Archived goals appear here once retired from active tracking.
          </Text>
        </View>
      ) : (
        items.map(({ goal, progress }) => (
          <Pressable
            key={goal.id}
            style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
            onPress={() => router.push(`/goals/${goal.id}`)}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.goalName}>{goal.name}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Archived · {progress.percent}%</Text>
              </View>
            </View>
            <Text style={styles.meta}>
              Recorded {formatCurrency(progress.recordedPesewas)} of{' '}
              {formatCurrency(progress.targetPesewas)}
            </Text>
          </Pressable>
        ))
      )}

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
  },
  subtitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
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
  pressed: {
    opacity: 0.85,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  goalName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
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
    fontWeight: '600',
    color: theme.colors.textMuted,
  },
  meta: {
    fontSize: 14,
    color: theme.colors.textSecondary,
  },
  emptyBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
});
