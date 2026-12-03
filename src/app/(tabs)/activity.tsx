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
  TextInput,
  View,
} from 'react-native';
import { FadeInView } from '../../components/FadeInView';
import { ScreenHeader } from '../../components/ScreenHeader';
import { listRecentActivity } from '../../db';
import {
  addDays,
  formatCurrency,
  formatDisplayDate,
  toDateString,
  type ActivityRecord,
} from '../../domain';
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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
    let base = items;
    if (filter === 'reversals') {
      base = base.filter((i) => i.type === 'contribution_reversed');
    } else if (filter !== 'all') {
      base = base.filter((i) => i.ref_type === filter);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (i) => i.ref_name.toLowerCase().includes(q) || i.message.toLowerCase().includes(q)
    );
  }, [items, filter, searchQuery]);

  const groupedSections = useMemo(() => {
    const todayStr = toDateString();
    const yesterdayStr = addDays(todayStr, -1);
    const groups = new Map<string, ActivityRecord[]>();

    for (const item of filtered) {
      const d = new Date(item.at);
      const dateStr = Number.isNaN(d.getTime()) ? todayStr : toDateString(d);
      const existing = groups.get(dateStr);
      if (existing) {
        existing.push(item);
      } else {
        groups.set(dateStr, [item]);
      }
    }

    return Array.from(groups.entries()).map(([dateStr, rows]) => ({
      dateStr,
      label:
        dateStr === todayStr
          ? 'Today'
          : dateStr === yesterdayStr
          ? 'Yesterday'
          : formatDisplayDate(dateStr),
      rows,
    }));
  }, [filtered]);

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
        rightSlot={
          <Pressable
            style={({ pressed }) => [styles.searchCircleBtn, pressed ? { opacity: 0.8 } : null]}
            onPress={() => {
              hapticSelection();
              setSearchOpen((prev) => {
                if (prev) setSearchQuery('');
                return !prev;
              });
            }}
          >
            <Ionicons
              name={searchOpen ? 'close' : 'search-outline'}
              size={20}
              color={theme.colors.forest}
            />
          </Pressable>
        }
      />

      {searchOpen ? (
        <FadeInView delay={0}>
          <View style={styles.searchBarWrap}>
            <Ionicons name="search-outline" size={17} color={theme.colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search plans, goals, or notes..."
              placeholderTextColor={theme.colors.textMuted}
              autoFocus
              returnKeyType="search"
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </FadeInView>
      ) : null}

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
                <Ionicons
                  name={searchQuery.trim().length > 0 ? 'search-outline' : 'receipt-outline'}
                  size={26}
                  color={theme.colors.forest}
                />
              </View>
              <Text style={styles.emptyTitle}>
                {searchQuery.trim().length > 0 ? 'No matching activity' : 'No activity yet'}
              </Text>
              <Text style={styles.emptyText}>
                {searchQuery.trim().length > 0
                  ? 'Try a different plan name, goal name, or keyword.'
                  : 'Actions across your savings plans and goals will appear here.'}
              </Text>
            </View>
          </FadeInView>
        ) : (
          groupedSections.map((section, sIdx) => (
            <FadeInView key={section.dateStr} delay={Math.min(sIdx * 40, 160)}>
              <Text style={styles.dateSectionHeader}>{section.label}</Text>
              <View style={[styles.listCard, theme.shadows.card]}>
                {section.rows.map((item, idx) => {
                  const vis = getRowVisuals(item);
                  const isLast = idx === section.rows.length - 1;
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
                          {new Date(item.at).toLocaleTimeString([], {
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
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
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  searchCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF2EF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.text,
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
  dateSectionHeader: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.textSecondary,
    letterSpacing: 0.2,
    marginBottom: 8,
    marginTop: 4,
    paddingHorizontal: 2,
  },
  listCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
    marginBottom: 14,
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
