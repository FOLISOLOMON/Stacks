import { Ionicons } from '@expo/vector-icons';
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
import { ScreenHeader } from '../../components/ScreenHeader';
import { listPlanSummaries, type PlanSummary } from '../../db';
import { formatCurrency } from '../../domain';
import { theme } from '../../theme';

export default function ArchivedPlansScreen() {
  const router = useRouter();
  const [summaries, setSummaries] = useState<PlanSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await listPlanSummaries(true);
      setSummaries(data);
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
    <View style={styles.screen}>
      <ScreenHeader
        title="Archived Plans"
        subtitle="Read-only historical records preserved"
        showBack
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator size="large" color={theme.colors.forest} style={styles.loader} />
        ) : summaries.length === 0 ? (
          <View style={[styles.emptyBox, theme.shadows.card]}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="archive-outline" size={26} color={theme.colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No archived plans</Text>
            <Text style={styles.emptyText}>
              When you archive a savings plan, it appears here for future reference.
            </Text>
          </View>
        ) : (
          summaries.map((item) => (
            <Pressable
              key={item.plan.id}
              style={({ pressed }) => [
                styles.card,
                theme.shadows.card,
                pressed ? styles.pressed : null,
              ]}
              onPress={() => router.push(`/plans/${item.plan.id}`)}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.planName}>{item.plan.name}</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {item.plan.type === 'increasing' ? 'Increasing · Archived' : 'Flexible · Archived'}
                  </Text>
                </View>
              </View>
              <Text style={styles.totalText}>
                Total saved: {formatCurrency(item.lifetimeTotalPesewas)}
              </Text>
            </Pressable>
          ))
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
    borderRadius: 20,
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
    marginBottom: 8,
  },
  planName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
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
    fontWeight: '700',
    color: theme.colors.textMuted,
  },
  totalText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textSecondary,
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
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13.5,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
});
