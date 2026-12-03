import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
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
import { FadeInView } from '../../components/FadeInView';
import { FooterNote } from '../../components/FooterNote';
import { ScreenHeader } from '../../components/ScreenHeader';
import { listRecentActivity } from '../../db';
import { formatCurrency, type ActivityRecord } from '../../domain';
import { hapticSelection } from '../../haptics';
import { theme } from '../../theme';

type ActivityFilter = 'all' | 'plan' | 'goal' | 'reversals';

function getRowVisuals(item: ActivityRecord): {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  bg: string;
  color: string;
  tag: string;
  tagColor: string;
} {
  if (item.type === 'contribution_reversed') {
    return {
      icon: 'arrow-undo-outline',
      bg: theme.colors.dangerLight,
      color: theme.colors.danger,
      tag: 'Reversed',
      tagColor: theme.colors.danger,
    };
  }
  if (item.type === 'excess_recorded') {
    return {
      icon: 'sparkles-outline',
      bg: theme.colors.accentLight,
      color: theme.colors.accent,
      tag: 'Excess',
      tagColor: theme.colors.accent,
    };
  }
  if (item.type === 'contribution_recorded') {
    return {
      icon: 'checkmark-circle-outline',
      bg: theme.colors.limeSoft,
      color: theme.colors.forest,
      tag: 'Recorded',
      tagColor: theme.colors.success,
    };
  }
  if (item.ref_type === 'goal') {
    return {
      icon: 'flag-outline',
      bg: theme.colors.surfaceMuted,
      color: theme.colors.emerald,
      tag: 'Goal',
      tagColor: theme.colors.textSecondary,
    };
  }
  return {
    icon: 'layers-outline',
    bg: theme.colors.surfaceMuted,
    color: theme.colors.forest,
    tag: 'Plan',
    tagColor: theme.colors.textSecondary,
  };
}

export default function ActivityTabScreen() {
  const router = useRouter();
  const [items, setItems] = useState<ActivityRecord[]>([]);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await listRecentActivity(150);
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

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'reversals') {
      return items.filter((i) => i.type === 'contribution_reversed');
    }
    return items.filter((i) => i.ref_type === filter);
  }, [items, filter]);

  function handlePress(item: ActivityRecord) {
    if (item.ref_type === 'plan') {
      router.push(`/plans/${item.ref_id}`);
    } else if (item.ref_type === 'goal') {
      router.push(`/goals/${item.ref_id}`);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Recent Activity"
        subtitle="Audit log of your savings and reversals"
      />

      <View style={styles.filterRow}>
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'plan', label: 'Plans' },
            { key: 'goal', label: 'Goals' },
            { key: 'reversals', label: 'Reversals' },
          ] as { key: ActivityFilter; label: string }[]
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
          <FadeInView delay={40}>
            <View style={[styles.emptyBox, theme.shadows.card]}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="receipt-outline" size={26} color={theme.colors.forest} />
              </View>
              <Text style={styles.emptyTitle}>No activity yet</Text>
              <Text style={styles.emptyText}>
                Actions across your savings plans and goals will appear here.
              </Text>
            </View>
          </FadeInView>
        ) : (
          <FadeInView delay={40}>
            <View style={[styles.listCard, theme.shadows.card]}>
              {filtered.map((item, idx) => {
                const vis = getRowVisuals(item);
                const isLast = idx === filtered.length - 1;
                return (
                  <Pressable
                    key={item.id}
                    style={({ pressed }) => [
                      styles.row,
                      !isLast ? styles.rowBorder : null,
                      pressed ? { backgroundColor: theme.colors.surfaceMuted } : null,
                    ]}
                    onPress={() => handlePress(item)}
                  >
                    <View style={[styles.iconCircle, { backgroundColor: vis.bg }]}>
                      <Ionicons name={vis.icon} size={20} color={vis.color} />
                    </View>
                    <View style={styles.rowBody}>
                      <Text style={styles.refName} numberOfLines={1}>
                        {item.ref_name}
                      </Text>
                      <Text style={styles.message}>{item.message}</Text>
                      <Text style={styles.time}>
                        {new Date(item.at).toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.rowRight}>
                      <Text style={[styles.tagText, { color: vis.tagColor }]}>
                        {vis.tag}
                      </Text>
                      {item.amount_pesewas !== null ? (
                        <Text style={styles.amountText}>
                          {formatCurrency(Math.abs(item.amount_pesewas))}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </FadeInView>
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
  listCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowBody: {
    flex: 1,
  },
  refName: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  message: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    lineHeight: 17,
    marginTop: 2,
  },
  time: {
    fontSize: 11,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 3,
  },
  rowRight: {
    alignItems: 'flex-end',
  },
  tagText: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
  },
  amountText: {
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
    marginTop: 2,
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
