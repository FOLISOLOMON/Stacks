import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { AnimatedProgressBar } from '../../components/AnimatedProgressBar';
import { AppButton } from '../../components/AppButton';
import { FadeInView } from '../../components/FadeInView';
import { ScalePressable } from '../../components/ScalePressable';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SuccessToast } from '../../components/SuccessToast';
import { listGoals, recordGoalContribution, type GoalWithProgress } from '../../db';
import {
  computeGoalPacing,
  formatCurrency,
  parseCurrencyToPesewas,
  toDateString,
} from '../../domain';
import { hapticSelection, hapticSuccess } from '../../haptics';
import { rescheduleAllReminders } from '../../notifications';
import { theme } from '../../theme';

type GoalFilter = 'all' | 'in_progress' | 'achieved';

const QUICK_DEPOSIT_AMOUNTS = ['20', '50', '100', '200'];

export default function GoalsTabScreen() {
  const router = useRouter();
  const [items, setItems] = useState<GoalWithProgress[]>([]);
  const [filter, setFilter] = useState<GoalFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Quick deposit modal state
  const [depositGoal, setDepositGoal] = useState<GoalWithProgress | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositError, setDepositError] = useState<string | null>(null);
  const [submittingDeposit, setSubmittingDeposit] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);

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

  const { inProgressCount, achievedCount } = useMemo(() => {
    let inProg = 0;
    let ach = 0;
    for (const item of items) {
      if (item.progress.achieved) ach += 1;
      else inProg += 1;
    }
    return { inProgressCount: inProg, achievedCount: ach };
  }, [items]);

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'achieved') return items.filter((i) => i.progress.achieved);
    return items.filter((i) => !i.progress.achieved);
  }, [items, filter]);

  function openDepositModal(item: GoalWithProgress) {
    hapticSelection();
    setDepositGoal(item);
    setDepositAmount('');
    setDepositError(null);
  }

  async function handleConfirmDeposit() {
    if (!depositGoal || submittingDeposit) return;
    const pesewas = parseCurrencyToPesewas(depositAmount);
    if (pesewas === null) {
      setDepositError('Enter a valid amount greater than GH₵0.');
      return;
    }

    const willAchieve =
      !depositGoal.progress.achieved &&
      depositGoal.progress.recordedPesewas + pesewas >= depositGoal.progress.targetPesewas;
    const targetName = depositGoal.goal.name;

    setSubmittingDeposit(true);
    setDepositError(null);
    try {
      await recordGoalContribution(depositGoal.goal.id, pesewas);
      setDepositGoal(null);
      setDepositAmount('');
      await rescheduleAllReminders();
      await load();
      hapticSuccess();
      setToastMsg(
        willAchieve
          ? `Goal Achieved! +${formatCurrency(pesewas)} toward ${targetName}`
          : `+${formatCurrency(pesewas)} deposited toward ${targetName}!`
      );
      setToastKey((k) => k + 1);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not record deposit.');
    } finally {
      setSubmittingDeposit(false);
    }
  }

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

      {/* Segmented Filter Pills */}
      <View style={styles.filterRow}>
        {(
          [
            { key: 'all', label: `All (${items.length})` },
            { key: 'in_progress', label: `In Progress (${inProgressCount})` },
            { key: 'achieved', label: `Achieved (${achievedCount})` },
          ] as { key: GoalFilter; label: string }[]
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
        ) : filtered.length === 0 ? (
          <View style={[styles.emptyBox, theme.shadows.card]}>
            <View style={styles.emptyIconCircle}>
              <Ionicons
                name={filter === 'achieved' ? 'trophy-outline' : 'checkmark-done-outline'}
                size={26}
                color={theme.colors.forest}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {filter === 'achieved' ? 'No achieved goals yet' : 'All goals achieved!'}
            </Text>
            <Text style={styles.emptyText}>
              {filter === 'achieved'
                ? 'Keep recording deposits toward your active targets to reach 100%.'
                : 'Every active goal has reached its target. Create a new goal whenever you are ready.'}
            </Text>
          </View>
        ) : (
          filtered.map((item, idx) => {
            const { goal, progress } = item;
            const stagger = Math.min(idx * 45, 225);
            const pacing = computeGoalPacing(
              goal.target_date,
              progress.remainingPesewas,
              progress.achieved,
              toDateString()
            );
            const footerLabel = progress.achieved
              ? 'Target reached'
              : pacing
              ? pacing.suggestedWeeklyPesewas !== null && pacing.suggestedWeeklyPesewas > 0
                ? `${pacing.timeLeftLabel} · ~${formatCurrency(pacing.suggestedWeeklyPesewas)}/wk`
                : pacing.timeLeftLabel
              : `${formatCurrency(progress.remainingPesewas)} left to target`;

            return (
              <FadeInView key={goal.id} delay={stagger}>
                <View style={[styles.card, theme.shadows.card]}>
                  <ScalePressable
                    haptic="light"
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

                  <View style={styles.cardFooter}>
                    <Text style={styles.cardFooterNote} numberOfLines={1}>
                      {footerLabel}
                    </Text>
                    <ScalePressable
                      haptic="light"
                      onPress={() => openDepositModal(item)}
                      contentStyle={styles.depositPill}
                    >
                      <Ionicons name="add" size={15} color={theme.colors.lime} />
                      <Text style={styles.depositPillText}>Deposit</Text>
                    </ScalePressable>
                  </View>
                </View>
              </FadeInView>
            );
          })
        )}
      </ScrollView>

      {/* Quick Deposit Modal */}
      <Modal
        visible={depositGoal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDepositGoal(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, theme.shadows.floating]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  Deposit to {depositGoal?.goal.name}
                </Text>
                {depositGoal ? (
                  <Text style={styles.modalSub}>
                    {formatCurrency(depositGoal.progress.recordedPesewas)} saved of{' '}
                    {formatCurrency(depositGoal.progress.targetPesewas)} target
                  </Text>
                ) : null}
              </View>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => setDepositGoal(null)}
                hitSlop={8}
              >
                <Ionicons name="close" size={18} color={theme.colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.quickAmtLabel}>Quick Amounts</Text>
            <View style={styles.quickAmtRow}>
              {QUICK_DEPOSIT_AMOUNTS.map((amt) => {
                const selected = depositAmount === amt;
                return (
                  <Pressable
                    key={amt}
                    style={[styles.quickAmtChip, selected ? styles.quickAmtChipActive : null]}
                    onPress={() => {
                      hapticSelection();
                      setDepositAmount(amt);
                      setDepositError(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.quickAmtText,
                        selected ? styles.quickAmtTextActive : null,
                      ]}
                    >
                      +GH₵{amt}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <AmountInput
              label="Amount"
              value={depositAmount}
              onChangeText={(text) => {
                setDepositAmount(text);
                setDepositError(null);
              }}
              errorText={depositError}
              placeholder="0"
            />

            <View style={styles.modalBtnRow}>
              <AppButton
                label="Cancel"
                variant="outline"
                size="md"
                onPress={() => setDepositGoal(null)}
                style={{ flex: 1 }}
              />
              <AppButton
                label={submittingDeposit ? 'Recording...' : 'Record Deposit'}
                variant="primary"
                size="md"
                onPress={handleConfirmDeposit}
                disabled={submittingDeposit}
                style={{ flex: 1.3 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <SuccessToast message={toastMsg} triggerKey={toastKey} />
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
    fontVariant: ['tabular-nums'],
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
    fontVariant: ['tabular-nums'],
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
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    gap: 10,
  },
  cardFooterNote: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: theme.colors.textSecondary,
  },
  depositPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.forest,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
  },
  depositPillText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.lime,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13,43,29,0.48)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 26,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18.5,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.3,
    color: theme.colors.text,
  },
  modalSub: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    fontVariant: ['tabular-nums'],
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickAmtLabel: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  quickAmtRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  quickAmtChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  quickAmtChipActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  quickAmtText: {
    fontSize: 13,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
  },
  quickAmtTextActive: {
    color: theme.colors.lime,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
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
