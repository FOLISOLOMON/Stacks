import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedBottomSheet } from '../../components/AnimatedBottomSheet';
import { FadeInView } from '../../components/FadeInView';
import { ScalePressable } from '../../components/ScalePressable';
import { SuccessToast } from '../../components/SuccessToast';
import { hapticSelection, hapticSuccess } from '../../haptics';
import {
  getProfile,
  listGoals,
  listPlanSummaries,
  listRecentActivity,
  recordToday,
  type GoalWithProgress,
  type PlanSummary,
} from '../../db';
import {
  formatCurrency,
  formatDisplayDate,
  toDateString,
  type ActivityRecord,
  type UserProfile,
} from '../../domain';
import { rescheduleAllReminders } from '../../notifications';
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
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [goals, setGoals] = useState<GoalWithProgress[]>([]);
  const [activity, setActivity] = useState<ActivityRecord[]>([]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [remindersModalOpen, setRemindersModalOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);
  const [heroScale] = useState(() => new Animated.Value(1));
  const [pulseAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulseAnim]);

  const load = useCallback(async () => {
    try {
      const [profData, planData, goalData, activityData] = await Promise.all([
        getProfile(),
        listPlanSummaries(false),
        listGoals('active'),
        listRecentActivity(20),
      ]);
      setProfile(profData);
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
    () => (query ? plans.filter((p) => p.plan.name.toLowerCase().includes(query)) : []),
    [plans, query]
  );
  const filteredGoals = useMemo(
    () => (query ? goals.filter((g) => g.goal.name.toLowerCase().includes(query)) : []),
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

  function handleToggleSearch() {
    hapticSelection();
    if (searchOpen) {
      setSearchOpen(false);
      setSearchQuery('');
    } else {
      setSearchOpen(true);
    }
  }

  async function handleQuickSave(item: PlanSummary) {
    if (savingPlanId) return;
    setSavingPlanId(item.plan.id);
    try {
      const res = await recordToday(item.plan.id);
      if (res.status === 'already_recorded') {
        await load();
        Alert.alert('Already Recorded', `Day ${res.dayNumber} has already been recorded today.`);
      } else if (res.status === 'rejected') {
        await load();
        Alert.alert('Cannot Record', res.reason);
      } else {
        await rescheduleAllReminders();
        await load();
        hapticSuccess();
        setToastMsg(
          `+${formatCurrency(res.scheduledPesewas)} recorded for ${item.plan.name}!`
        );
        setToastKey((k) => k + 1);
        Animated.sequence([
          Animated.spring(heroScale, {
            toValue: 1.02,
            speed: 32,
            bounciness: 6,
            useNativeDriver: true,
          }),
          Animated.spring(heroScale, {
            toValue: 1,
            speed: 24,
            bounciness: 6,
            useNativeDriver: true,
          }),
        ]).start();
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not record savings.');
    } finally {
      setSavingPlanId(null);
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, 14) + 8 },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
        {/* Minimal Fintech Top Header (matches reference) */}
        <View style={styles.topHeader}>
          <Pressable
            style={({ pressed }) => [styles.profileTrigger, pressed ? styles.pressed : null]}
            onPress={() => router.push('/profile')}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{profile?.initials ?? 'SZ'}</Text>
            </View>
            <View style={styles.greetingCol}>
              <Text style={styles.greetingsLabel}>Greetings</Text>
              <Text style={styles.profileName} numberOfLines={1}>
                {profile?.display_name ?? 'STACKZ Saver'}
              </Text>
            </View>
          </Pressable>

          <View style={styles.headerIconsRow}>
            <Pressable
              style={({ pressed }) => [
                styles.circleIconBtn,
                searchOpen ? styles.circleIconBtnActive : null,
                pressed ? styles.pressed : null,
              ]}
              onPress={handleToggleSearch}
              hitSlop={6}
            >
              <Ionicons
                name={searchOpen ? 'close' : 'search-outline'}
                size={20}
                color={searchOpen ? theme.colors.lime : theme.colors.forest}
              />
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.circleIconBtn, pressed ? styles.pressed : null]}
              onPress={() => setRemindersModalOpen(true)}
              hitSlop={6}
            >
              <Ionicons name="notifications-outline" size={20} color={theme.colors.forest} />
              {pendingTodayPlans.length > 0 ? <View style={styles.notifDot} /> : null}
            </Pressable>
          </View>
        </View>

        {/* Collapsible Pill Search Bar */}
        {searchOpen ? (
          <FadeInView distance={-8} duration={180}>
            <View style={[styles.searchBar, theme.shadows.card]}>
              <Ionicons name="search-outline" size={18} color={theme.colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search plans, goals, activity..."
                placeholderTextColor={theme.colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
              />
              {searchQuery.length > 0 ? (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </FadeInView>
        ) : null}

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
            <FadeInView delay={0}>
              <Animated.View
                style={[
                  styles.heroCard,
                  theme.shadows.floating,
                  { transform: [{ scale: heroScale }] },
                ]}
              >
                <View style={styles.heroTopRow}>
                  <View style={styles.heroBadge}>
                    <Animated.View
                      style={[
                        styles.heroLiveDot,
                        {
                          opacity: pulseAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.45, 1],
                          }),
                          transform: [
                            {
                              scale: pulseAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.85, 1.18],
                              }),
                            },
                          ],
                        },
                      ]}
                    />
                    <Text style={styles.heroBadgeText}>Today&apos;s Focus</Text>
                  </View>
                  <Text style={styles.heroDate}>{todayFormatted}</Text>
                </View>

                {loading ? (
                  <ActivityIndicator
                    color={theme.colors.lime}
                    style={{ marginVertical: theme.spacing.md, alignSelf: 'flex-start' }}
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
                      {pendingTodayPlans.slice(0, 3).map((item) => {
                        const isSavingThis = savingPlanId === item.plan.id;
                        return (
                          <View key={item.plan.id} style={styles.heroQuickRow}>
                            <Pressable
                              style={({ pressed }) => [
                                styles.heroQuickInfoBtn,
                                pressed ? { opacity: 0.78 } : null,
                              ]}
                              onPress={() => router.push(`/plans/${item.plan.id}`)}
                            >
                              <Text style={styles.heroQuickName} numberOfLines={1}>
                                {item.plan.name}
                              </Text>
                              <Text style={styles.heroQuickMeta}>
                                Day {item.currentDayNumber} of {item.latestCycle?.duration_days}
                              </Text>
                            </Pressable>
                            <ScalePressable
                              scaleTo={0.92}
                              disabled={savingPlanId !== null}
                              contentStyle={[
                                styles.heroQuickAmountPill,
                                savingPlanId !== null && !isSavingThis ? { opacity: 0.55 } : null,
                              ]}
                              onPress={() => handleQuickSave(item)}
                            >
                              {isSavingThis ? (
                                <ActivityIndicator size="small" color={theme.colors.forest} />
                              ) : (
                                <>
                                  <Ionicons
                                    name="checkmark-circle"
                                    size={14}
                                    color={theme.colors.forest}
                                  />
                                  <Text style={styles.heroQuickAmountText}>
                                    Save {formatCurrency(item.todayExpectedPesewas ?? 0)}
                                  </Text>
                                </>
                              )}
                            </ScalePressable>
                          </View>
                        );
                      })}
                      {pendingTodayPlans.length > 3 ? (
                        <Pressable
                          style={styles.morePendingLink}
                          onPress={() => router.push('/plans')}
                        >
                          <Text style={styles.morePendingText}>
                            +{pendingTodayPlans.length - 3} more pending ›
                          </Text>
                        </Pressable>
                      ) : null}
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

                <View style={styles.heroFooterRow}>
                  <Pressable
                    style={styles.heroFooterLink}
                    onPress={() => router.push('/plans')}
                  >
                    <Text style={styles.heroFooterText}>View Plans</Text>
                    <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.78)" />
                  </Pressable>

                  <ScalePressable
                    haptic="light"
                    scaleTo={0.94}
                    contentStyle={styles.heroNewPill}
                    onPress={() => setQuickMenuOpen(true)}
                  >
                    <Ionicons name="add" size={15} color={theme.colors.forest} />
                    <Text style={styles.heroNewPillText}>New</Text>
                  </ScalePressable>
                </View>
              </Animated.View>
            </FadeInView>

            {/* Side-by-Side Bento KPI Cards (Independent counts, NO combined balance) */}
            <FadeInView delay={60}>
              <View style={styles.bentoRow}>
                <ScalePressable
                  haptic="light"
                  style={{ flex: 1 }}
                  contentStyle={[styles.bentoCard, theme.shadows.card]}
                  onPress={() => router.push('/plans')}
                >
                  <View style={styles.bentoHeader}>
                    <Text style={styles.bentoLabel}>Active Plans</Text>
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={16}
                      color={theme.colors.textMuted}
                    />
                  </View>
                  <Text style={styles.bentoValue}>{plans.length}</Text>
                  <View style={styles.bentoTrendRow}>
                    <Ionicons name="trending-up" size={13} color={theme.colors.success} />
                    <Text style={styles.bentoTrendText} numberOfLines={1}>
                      {increasingPlans.length} Inc · {flexiblePlans.length} Flex
                    </Text>
                  </View>
                </ScalePressable>

                <ScalePressable
                  haptic="light"
                  style={{ flex: 1 }}
                  contentStyle={[styles.bentoCard, theme.shadows.card]}
                  onPress={() => router.push('/goals')}
                >
                  <View style={styles.bentoHeader}>
                    <Text style={styles.bentoLabel}>Active Goals</Text>
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={16}
                      color={theme.colors.textMuted}
                    />
                  </View>
                  <Text style={styles.bentoValue}>{goals.length}</Text>
                  <View style={styles.bentoTrendRow}>
                    <Ionicons name="flag" size={12} color={theme.colors.emerald} />
                    <Text style={styles.bentoTrendText} numberOfLines={1}>
                      {achievedGoalsCount} achieved · {goals.length - achievedGoalsCount} active
                    </Text>
                  </View>
                </ScalePressable>
              </View>
            </FadeInView>
          </>
        )}

        {/* Recent Activity Section */}
        <FadeInView delay={120}>
          <View style={styles.activityHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <Pressable
              style={styles.seeAllBtn}
              onPress={() => router.push('/activity')}
              hitSlop={8}
            >
              <Text style={styles.seeAllText}>See all</Text>
              <Ionicons name="chevron-forward" size={14} color={theme.colors.emerald} />
            </Pressable>
          </View>

          {loading ? null : visibleActivity.length === 0 ? (
            <View style={[styles.emptyCard, theme.shadows.card]}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="receipt-outline" size={22} color={theme.colors.emerald} />
              </View>
              <Text style={styles.emptyCardTitle}>No savings recorded yet</Text>
              <Text style={styles.emptyCardText}>
                Tap + New above to create your first Increasing or Flexible savings plan, or set a
                Goal.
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
                      <Ionicons name={meta.icon} size={18} color={meta.iconColor} />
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
        </FadeInView>
      </ScrollView>

      {/* Today's Reminders Sheet */}
      <AnimatedBottomSheet
        visible={remindersModalOpen}
        onClose={() => setRemindersModalOpen(false)}
        sheetStyle={styles.sheetContainer}
      >
        <View style={styles.quickSheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.quickSheetTitle}>Today&apos;s Reminders</Text>
          <Text style={styles.quickSheetSub}>
            {pendingTodayPlans.length > 0
              ? 'Daily Increasing targets not yet recorded today.'
              : 'You are all caught up for today!'}
          </Text>

          {pendingTodayPlans.length === 0 ? (
            <View style={styles.allCaughtUpBox}>
              <Ionicons name="checkmark-circle" size={26} color={theme.colors.success} />
              <Text style={styles.allCaughtUpText}>No pending daily targets right now.</Text>
            </View>
          ) : (
            pendingTodayPlans.map((item) => (
              <Pressable
                key={item.plan.id}
                style={styles.quickOption}
                onPress={() => {
                  setRemindersModalOpen(false);
                  router.push(`/plans/${item.plan.id}`);
                }}
              >
                <View style={[styles.quickOptionIcon, { backgroundColor: theme.colors.limeSoft }]}>
                  <Ionicons name="trending-up" size={18} color={theme.colors.forest} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.quickOptionTitle}>{item.plan.name}</Text>
                  <Text style={styles.quickOptionDesc}>
                    Day {item.currentDayNumber} ·{' '}
                    {formatCurrency(item.todayExpectedPesewas ?? 0)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </Pressable>
            ))
          )}

          <Pressable
            style={styles.manageRemindersBtn}
            onPress={() => {
              setRemindersModalOpen(false);
              router.push('/profile');
            }}
          >
            <Text style={styles.manageRemindersText}>Manage reminders in Profile ›</Text>
          </Pressable>
        </View>
      </AnimatedBottomSheet>

      {/* Quick Create Sheet */}
      <AnimatedBottomSheet
        visible={quickMenuOpen}
        onClose={() => setQuickMenuOpen(false)}
        sheetStyle={styles.sheetContainer}
      >
        <View style={styles.quickSheet}>
          <View style={styles.sheetHandle} />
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
      </AnimatedBottomSheet>

      <SuccessToast message={toastMsg} triggerKey={toastKey} />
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
    alignItems: 'center',
    marginBottom: theme.spacing.md,
    gap: 10,
  },
  profileTrigger: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: theme.colors.lime,
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    letterSpacing: 0.4,
  },
  greetingCol: {
    flex: 1,
  },
  greetingsLabel: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    lineHeight: 15,
  },
  profileName: {
    fontSize: 16.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.forest,
    letterSpacing: -0.25,
    lineHeight: 21,
  },
  headerIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  circleIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF2EF',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  circleIconBtnActive: {
    backgroundColor: theme.colors.forest,
  },
  notifDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 7.5,
    height: 7.5,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#EEF2EF',
  },
  pressed: {
    opacity: 0.8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: theme.spacing.md,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  searchResultsSection: {
    marginBottom: theme.spacing.lg,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: 13,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 8,
    gap: 12,
  },
  searchIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchRowTitle: {
    fontSize: 14,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  searchRowSub: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 26,
    padding: 18,
    marginBottom: theme.spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.lime,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
  },
  heroDate: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
  },
  heroHeadline: {
    fontSize: 19,
    fontFamily: theme.fonts.medium,
    color: '#FFFFFF',
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  heroHighlight: {
    color: theme.colors.lime,
    fontFamily: theme.fonts.semibold,
  },
  heroQuickList: {
    marginTop: 12,
    gap: 8,
  },
  heroQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.forestMid,
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 8,
    gap: 10,
  },
  heroQuickInfoBtn: {
    flex: 1,
  },
  heroQuickName: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
  },
  heroQuickMeta: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    marginTop: 1,
  },
  heroQuickAmountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: theme.colors.lime,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    minHeight: 31,
  },
  heroQuickAmountText: {
    color: theme.colors.forest,
    fontSize: 12,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
  },
  morePendingLink: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  morePendingText: {
    color: theme.colors.lime,
    fontSize: 12,
    fontFamily: theme.fonts.medium,
  },
  heroFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  heroFooterLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  heroFooterText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
  },
  heroNewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.lime,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  heroNewPillText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.forest,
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
    padding: 15,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  bentoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  bentoLabel: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
  },
  bentoValue: {
    fontSize: 28,
    fontFamily: theme.fonts.bold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
    letterSpacing: -0.7,
    marginBottom: 6,
  },
  bentoTrendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bentoTrendText: {
    fontSize: 11,
    fontFamily: theme.fonts.regular,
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
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    letterSpacing: -0.25,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 11,
  },
  txRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  txIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  txBody: {
    flex: 1,
  },
  txTitle: {
    fontSize: 14,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  txSub: {
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
  },
  txTag: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
  },
  txAmount: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
    marginTop: 2,
  },
  txDate: {
    fontSize: 11,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  emptyCardTitle: {
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    marginBottom: 4,
  },
  emptyCardText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  sheetContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
  },
  quickSheet: {
    backgroundColor: theme.colors.surface,
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    marginBottom: 14,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
    marginBottom: 14,
  },
  quickSheetTitle: {
    fontSize: 17.5,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.3,
    color: theme.colors.text,
    marginBottom: 4,
  },
  quickSheetSub: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    marginBottom: 14,
  },
  quickOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 16,
    padding: 13,
    marginBottom: 10,
    gap: 12,
  },
  quickOptionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickOptionTitle: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  quickOptionDesc: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  allCaughtUpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.colors.successLight,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  allCaughtUpText: {
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.success,
  },
  manageRemindersBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  manageRemindersText: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.emerald,
  },
});
