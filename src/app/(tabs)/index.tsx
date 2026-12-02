import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FooterNote } from '../../components/FooterNote';
import {
  listGoals,
  listPlanSummaries,
  listRecentActivity,
  type GoalWithProgress,
  type PlanSummary,
} from '../../db';
import { formatCurrency, formatDisplayDate, toDateString, type ActivityRecord } from '../../domain';
import { theme } from '../../theme';

function getActivityMeta(item: ActivityRecord): {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconBg: string;
  iconColor: string;
  tag: string;
  tagColor: string;
} {
  if (item.type === 'contribution_reversed') {
    return {
      icon: 'arrow-undo-outline',
      iconBg: theme.colors.dangerLight,
      iconColor: theme.colors.danger,
      tag: 'Reversed',
      tagColor: theme.colors.danger,
    };
  }
  if (item.type === 'excess_recorded') {
    return {
      icon: 'sparkles-outline',
      iconBg: theme.colors.accentLight,
      iconColor: theme.colors.accent,
      tag: 'Excess',
      tagColor: theme.colors.accent,
    };
  }
  if (item.type === 'contribution_recorded') {
    return {
      icon: 'checkmark-circle-outline',
      iconBg: theme.colors.limeSoft,
      iconColor: theme.colors.forest,
      tag: 'Recorded',
      tagColor: theme.colors.success,
    };
  }
  if (item.ref_type === 'goal') {
    return {
      icon: 'flag-outline',
      iconBg: theme.colors.surfaceMuted,
      iconColor: theme.colors.emerald,
      tag: 'Goal',
      tagColor: theme.colors.textSecondary,
    };
  }
  return {
    icon: 'layers-outline',
    iconBg: theme.colors.surfaceMuted,
    iconColor: theme.colors.forest,
    tag: 'Plan',
    tagColor: theme.colors.textSecondary,
  };
}

export default function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [goals, setGoals] = useState<GoalWithProgress[]>([]);
  const [activity, setActivity] = useState<ActivityRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [planData, goalData, activityData] = await Promise.all([
        listPlanSummaries(false),
        listGoals('active'),
        listRecentActivity(20),
      ]);
      setPlans(planData);
      setGoals(goalData);
      setActivity(activityData);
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

  const increasingPlans = useMemo(
    () => plans.filter((p) => p.plan.type === 'increasing'),
    [plans]
  );
  const flexiblePlans = useMemo(
    () => plans.filter((p) => p.plan.type === 'flexible'),
    [plans]
  );
  const pendingTodayPlans = useMemo(
    () =>
      increasingPlans.filter(
        (p) =>
          p.plan.status === 'active' &&
          p.latestCycle?.status === 'active' &&
          p.todayExpectedPesewas !== null &&
          !p.todayCompleted
      ),
    [increasingPlans]
  );
  const activeDailyPlans = useMemo(
    () =>
      increasingPlans.filter(
        (p) =>
          p.plan.status === 'active' &&
          p.latestCycle?.status === 'active' &&
          p.todayExpectedPesewas !== null
      ),
    [increasingPlans]
  );
  const achievedGoalsCount = useMemo(
    () => goals.filter((g) => g.progress.achieved).length,
    [goals]
  );

  const query = searchQuery.trim().toLowerCase();
  const filteredPlans = useMemo(
    () =>
      query
        ? plans.filter((p) => p.plan.name.toLowerCase().includes(query))
        : [],
    [plans, query]
  );
  const filteredGoals = useMemo(
    () =>
      query
        ? goals.filter((g) => g.goal.name.toLowerCase().includes(query))
        : [],
    [goals, query]
  );
  const visibleActivity = useMemo(() => {
    if (!query) return activity.slice(0, 5);
    return activity
      .filter(
        (a) =>
          a.ref_name.toLowerCase().includes(query) ||
          a.message.toLowerCase().includes(query)
      )
      .slice(0, 8);
  }, [activity, query]);

  const todayFormatted = formatDisplayDate(toDateString());

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, 16) + 10 },
        ]}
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
        {/* Top Greeting Header */}
        <View style={styles.topHeader}>
          <View style={styles.greetingCol}>
            <Text style={styles.helloSmall}>Hello,</Text>
            <Text style={styles.helloLarge}>STACKZ Saver</Text>
            <Text style={styles.subGreeting}>
              Manage your savings routines with care.
            </Text>
          </View>
          <View style={styles.headerActions}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>SZ</Text>
              <View style={styles.avatarDot} />
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.menuCircleBtn,
                pressed ? styles.pressed : null,
              ]}
              onPress={() => setQuickMenuOpen(true)}
            >
              <Ionicons name="add" size={22} color={theme.colors.forest} />
            </Pressable>
          </View>
        </View>

        {/* Pill Search Bar */}
        <View style={[styles.searchBar, theme.shadows.card]}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search plans, goals, activity..."
            placeholderTextColor={theme.colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={19} color={theme.colors.textMuted} />
            </Pressable>
          ) : (
            <Ionicons name="search-outline" size={20} color={theme.colors.textSecondary} />
          )}
        </View>

        {query.length > 0 ? (
          <View style={styles.searchResultsSection}>
            <Text style={styles.sectionTitle}>Search Results</Text>
            {filteredPlans.length === 0 &&
            filteredGoals.length === 0 &&
            visibleActivity.length === 0 ? (
              <View style={[styles.emptyCard, theme.shadows.card]}>
                <Text style={styles.emptyCardText}>
                  No plans, goals, or records match &ldquo;{searchQuery}&rdquo;.
                </Text>
              </View>
            ) : (
              <>
                {filteredPlans.map((p) => (
                  <Pressable
                    key={p.plan.id}
                    style={[styles.searchRow, theme.shadows.card]}
                    onPress={() => router.push(`/plans/${p.plan.id}`)}
                  >
                    <View style={styles.searchIconBox}>
                      <Ionicons name="layers-outline" size={18} color={theme.colors.forest} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.searchRowTitle}>{p.plan.name}</Text>
                      <Text style={styles.searchRowSub}>
                        {p.plan.type === 'increasing' ? 'Increasing Plan' : 'Flexible Plan'} ·{' '}
                        {formatCurrency(p.lifetimeTotalPesewas)}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
                  </Pressable>
                ))}
                {filteredGoals.map((g) => (
                  <Pressable
                    key={g.goal.id}
                    style={[styles.searchRow, theme.shadows.card]}
                    onPress={() => router.push(`/goals/${g.goal.id}`)}
                  >
                    <View style={styles.searchIconBox}>
                      <Ionicons name="flag-outline" size={18} color={theme.colors.emerald} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.searchRowTitle}>{g.goal.name}</Text>
                      <Text style={styles.searchRowSub}>
                        Goal · {g.progress.percent}% ({formatCurrency(g.progress.recordedPesewas)})
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
                  </Pressable>
                ))}
              </>
            )}
          </View>
        ) : (
          <>
            {/* Deep Forest Green Hero Focus Card */}
            <View style={[styles.heroCard, theme.shadows.floating]}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroBadge}>
                  <View style={styles.heroLiveDot} />
                  <Text style={styles.heroBadgeText}>Today&apos;s Focus</Text>
                </View>
                <Text style={styles.heroDate}>{todayFormatted}</Text>
              </View>

              {loading ? (
                <ActivityIndicator
                  color={theme.colors.lime}
                  style={{ marginVertical: theme.spacing.lg, alignSelf: 'flex-start' }}
                />
              ) : pendingTodayPlans.length > 0 ? (
                <>
                  <Text style={styles.heroHeadline}>
                    <Text style={styles.heroHighlight}>
                      {pendingTodayPlans.length}{' '}
                      {pendingTodayPlans.length === 1 ? 'daily target' : 'daily targets'}
                    </Text>{' '}
                    ready to record today
                  </Text>
                  <View style={styles.heroQuickList}>
                    {pendingTodayPlans.slice(0, 2).map((item) => (
                      <Pressable
                        key={item.plan.id}
                        style={({ pressed }) => [
                          styles.heroQuickRow,
                          pressed ? { opacity: 0.85 } : null,
                        ]}
                        onPress={() => router.push(`/plans/${item.plan.id}`)}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.heroQuickName} numberOfLines={1}>
                            {item.plan.name}
                          </Text>
                          <Text style={styles.heroQuickMeta}>
                            Day {item.currentDayNumber} of {item.latestCycle?.duration_days}
                          </Text>
                        </View>
                        <View style={styles.heroQuickAmountPill}>
                          <Text style={styles.heroQuickAmountText}>
                            {formatCurrency(item.todayExpectedPesewas ?? 0)}
                          </Text>
                          <Ionicons name="chevron-forward" size={14} color={theme.colors.forest} />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : activeDailyPlans.length > 0 ? (
                <Text style={styles.heroHeadline}>
                  All daily targets{' '}
                  <Text style={styles.heroHighlight}>completed today ✓</Text>
                </Text>
              ) : (
                <Text style={styles.heroHeadline}>
                  Build consistent{' '}
                  <Text style={styles.heroHighlight}>saving habits</Text>
                </Text>
              )}

              <Pressable
                style={styles.heroFooterLink}
                onPress={() => router.push('/plans')}
              >
                <Text style={styles.heroFooterText}>View Savings Plans</Text>
                <Ionicons name="chevron-forward" size={15} color="rgba(255,255,255,0.75)" />
              </Pressable>
            </View>

            {/* Side-by-Side Bento KPI Cards (Independent counts, NO combined balance) */}
            <View style={styles.bentoRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.bentoCard,
                  theme.shadows.card,
                  pressed ? styles.pressed : null,
                ]}
                onPress={() => router.push('/plans')}
              >
                <View style={styles.bentoHeader}>
                  <Text style={styles.bentoLabel}>Active Plans</Text>
                  <Ionicons
                    name="ellipsis-horizontal"
                    size={18}
                    color={theme.colors.textMuted}
                  />
                </View>
                <Text style={styles.bentoValue}>{plans.length}</Text>
                <View style={styles.bentoTrendRow}>
                  <Ionicons name="trending-up" size={14} color={theme.colors.success} />
                  <Text style={styles.bentoTrendText} numberOfLines={1}>
                    {increasingPlans.length} Inc · {flexiblePlans.length} Flex
                  </Text>
                </View>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.bentoCard,
                  theme.shadows.card,
                  pressed ? styles.pressed : null,
                ]}
                onPress={() => router.push('/goals')}
              >
                <View style={styles.bentoHeader}>
                  <Text style={styles.bentoLabel}>Active Goals</Text>
                  <Ionicons
                    name="ellipsis-horizontal"
                    size={18}
                    color={theme.colors.textMuted}
                  />
                </View>
                <Text style={styles.bentoValue}>{goals.length}</Text>
                <View style={styles.bentoTrendRow}>
                  <Ionicons name="flag" size={13} color={theme.colors.emerald} />
                  <Text style={styles.bentoTrendText} numberOfLines={1}>
                    {achievedGoalsCount} achieved · {goals.length - achievedGoalsCount} active
                  </Text>
                </View>
              </Pressable>
            </View>
          </>
        )}

        {/* Recent Activity Section */}
        <View style={styles.activityHeader}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <Pressable
            style={styles.seeAllBtn}
            onPress={() => router.push('/activity')}
            hitSlop={8}
          >
            <Text style={styles.seeAllText}>See all</Text>
            <Ionicons name="chevron-forward" size={15} color={theme.colors.emerald} />
          </Pressable>
        </View>

        {loading ? null : visibleActivity.length === 0 ? (
          <View style={[styles.emptyCard, theme.shadows.card]}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="receipt-outline" size={24} color={theme.colors.emerald} />
            </View>
            <Text style={styles.emptyCardTitle}>No savings recorded yet</Text>
            <Text style={styles.emptyCardText}>
              Tap + above to create your first Increasing or Flexible savings plan, or set a Goal.
            </Text>
          </View>
        ) : (
          <View style={[styles.txCard, theme.shadows.card]}>
            {visibleActivity.map((item, idx) => {
              const meta = getActivityMeta(item);
              const isLast = idx === visibleActivity.length - 1;
              return (
                <Pressable
                  key={item.id}
                  style={({ pressed }) => [
                    styles.txRow,
                    !isLast ? styles.txRowBorder : null,
                    pressed ? { backgroundColor: theme.colors.surfaceMuted } : null,
                  ]}
                  onPress={() => {
                    if (item.ref_type === 'plan') {
                      router.push(`/plans/${item.ref_id}`);
                    } else if (item.ref_type === 'goal') {
                      router.push(`/goals/${item.ref_id}`);
                    }
                  }}
                >
                  <View style={[styles.txIconCircle, { backgroundColor: meta.iconBg }]}>
                    <Ionicons name={meta.icon} size={20} color={meta.iconColor} />
                  </View>
                  <View style={styles.txBody}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                      {item.ref_name}
                    </Text>
                    <Text style={styles.txSub} numberOfLines={1}>
                      {item.message}
                    </Text>
                  </View>
                  <View style={styles.txRight}>
                    <Text style={[styles.txTag, { color: meta.tagColor }]}>{meta.tag}</Text>
                    {item.amount_pesewas !== null ? (
                      <Text style={styles.txAmount}>
                        {formatCurrency(Math.abs(item.amount_pesewas))}
                      </Text>
                    ) : (
                      <Text style={styles.txDate}>
                        {new Date(item.at).toLocaleDateString()}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <FooterNote />
      </ScrollView>

      {/* Quick Create Modal */}
      <Modal
        visible={quickMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickMenuOpen(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setQuickMenuOpen(false)}
        >
          <View style={styles.quickSheet}>
            <Text style={styles.quickSheetTitle}>Start Something New</Text>
            <Text style={styles.quickSheetSub}>
              Each plan and goal stays completely independent.
            </Text>

            <Pressable
              style={styles.quickOption}
              onPress={() => {
                setQuickMenuOpen(false);
                router.push('/plans/new');
              }}
            >
              <View style={[styles.quickOptionIcon, { backgroundColor: theme.colors.limeSoft }]}>
                <Ionicons name="layers" size={20} color={theme.colors.forest} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickOptionTitle}>New Savings Plan</Text>
                <Text style={styles.quickOptionDesc}>
                  Increasing daily challenge or Flexible routine
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>

            <Pressable
              style={styles.quickOption}
              onPress={() => {
                setQuickMenuOpen(false);
                router.push('/goals/new');
              }}
            >
              <View style={[styles.quickOptionIcon, { backgroundColor: theme.colors.successLight }]}>
                <Ionicons name="flag" size={20} color={theme.colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickOptionTitle}>New Financial Goal</Text>
                <Text style={styles.quickOptionDesc}>
                  Track progress toward a target amount
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        </Pressable>
      </Modal>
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
    paddingBottom: 116,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing.lg,
  },
  greetingCol: {
    flex: 1,
    marginRight: 12,
  },
  helloSmall: {
    fontSize: 22,
    fontWeight: '600',
    color: theme.colors.text,
    lineHeight: 26,
  },
  helloLarge: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.text,
    letterSpacing: -0.6,
    lineHeight: 33,
  },
  subGreeting: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  avatarText: {
    color: theme.colors.lime,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  avatarDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.lime,
    borderWidth: 2,
    borderColor: theme.colors.bg,
  },
  menuCircleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 18,
    height: 48,
    marginBottom: theme.spacing.lg,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.text,
    marginRight: 8,
  },
  searchResultsSection: {
    marginBottom: theme.spacing.lg,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 8,
    gap: 12,
  },
  searchIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchRowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  searchRowSub: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 24,
    padding: 20,
    marginBottom: theme.spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  heroLiveDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: theme.colors.lime,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  heroDate: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    fontWeight: '600',
  },
  heroHeadline: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 29,
    letterSpacing: -0.3,
  },
  heroHighlight: {
    color: theme.colors.lime,
    fontWeight: '800',
  },
  heroQuickList: {
    marginTop: 14,
    gap: 8,
  },
  heroQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.forestMid,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  heroQuickName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  heroQuickMeta: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    marginTop: 1,
  },
  heroQuickAmountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.lime,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  heroQuickAmountText: {
    color: theme.colors.forest,
    fontSize: 13,
    fontWeight: '800',
  },
  heroFooterLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 16,
  },
  heroFooterText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    fontWeight: '600',
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: theme.spacing.lg,
  },
  bentoCard: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  bentoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  bentoLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  bentoValue: {
    fontSize: 32,
    fontWeight: '800',
    color: theme.colors.text,
    letterSpacing: -0.8,
    marginBottom: 8,
  },
  bentoTrendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bentoTrendText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    flexShrink: 1,
  },
  activityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: theme.colors.text,
    letterSpacing: -0.2,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.emerald,
  },
  txCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  txRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  txIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  txBody: {
    flex: 1,
  },
  txTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: theme.colors.text,
  },
  txSub: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
  },
  txTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  txAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.text,
    marginTop: 2,
  },
  txDate: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  emptyCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 4,
  },
  emptyCardText: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13,43,29,0.45)',
    justifyContent: 'flex-end',
    padding: theme.spacing.lg,
  },
  quickSheet: {
    backgroundColor: theme.colors.surface,
    borderRadius: 26,
    padding: 22,
    marginBottom: 16,
  },
  quickSheetTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 4,
  },
  quickSheetSub: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: 16,
  },
  quickOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  quickOptionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickOptionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  quickOptionDesc: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
});
