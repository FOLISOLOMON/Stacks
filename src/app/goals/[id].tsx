import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { AnimatedProgressBar } from '../../components/AnimatedProgressBar';
import { AppButton } from '../../components/AppButton';
import { FadeInView } from '../../components/FadeInView';
import { NotificationPermissionModal } from '../../components/NotificationPermissionModal';
import { PremiumCalendarModal } from '../../components/PremiumCalendarModal';
import { ReminderScheduleSection } from '../../components/ReminderScheduleSection';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SuccessToast } from '../../components/SuccessToast';
import {
  archiveGoal,
  getGoalDetail,
  recordGoalContribution,
  restoreGoal,
  reverseContribution,
  updateGoal,
  type GoalDetail,
} from '../../db';
import {
  addDays,
  addMonthsToDate,
  computeGoalPacing,
  formatCurrency,
  formatDisplayDate,
  formatReminderScheduleLabel,
  getWeekdayFromIso,
  parseCurrencyToPesewas,
  parseReminderDays,
  pesewasToInputString,
  toDateString,
  type Contribution,
  type ReminderFrequency,
} from '../../domain';
import { hapticSelection, hapticSuccess } from '../../haptics';
import { ensureNotificationPermission, rescheduleAllReminders } from '../../notifications';
import { theme } from '../../theme';

type EditDurationMode = 'none' | 'preset' | 'custom';

const EDIT_DURATION_PRESETS: { label: string; months: number }[] = [
  { label: '1 mo', months: 1 },
  { label: '3 mos', months: 3 },
  { label: '4 mos', months: 4 },
  { label: '6 mos', months: 6 },
  { label: '1 yr', months: 12 },
];

export default function GoalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [detail, setDetail] = useState<GoalDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [amountText, setAmountText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editTargetText, setEditTargetText] = useState('');
  const [editDurationMode, setEditDurationMode] = useState<EditDurationMode>('none');
  const [editTargetDate, setEditTargetDate] = useState<string | null>(null);
  const [editCustomDate, setEditCustomDate] = useState(() => addMonthsToDate(toDateString(), 4));
  const [showEditDatePicker, setShowEditDatePicker] = useState(false);
  const [editReminderEnabled, setEditReminderEnabled] = useState(false);
  const [editReminderFrequency, setEditReminderFrequency] = useState<ReminderFrequency>('weekly');
  const [editReminderDays, setEditReminderDays] = useState<number[]>([]);
  const [editReminderTime, setEditReminderTime] = useState('09:00');
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);
  const [heroScale] = useState(() => new Animated.Value(1));
  const [badgeScale] = useState(() => new Animated.Value(1));

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getGoalDetail(id);
      setDetail(data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleAddContribution() {
    if (!detail) return;
    const pesewas = parseCurrencyToPesewas(amountText);
    if (pesewas === null) {
      Alert.alert('Invalid Amount', 'Enter a valid amount greater than GH₵0.');
      return;
    }

    const willAchieve =
      detail.progress.recordedPesewas + pesewas >= detail.progress.targetPesewas;

    setBusy(true);
    try {
      await recordGoalContribution(detail.goal.id, pesewas, noteText);
      setAmountText('');
      setNoteText('');
      await rescheduleAllReminders();
      await load();
      hapticSuccess();
      setToastMsg(
        willAchieve
          ? `Goal Achieved! +${formatCurrency(pesewas)} recorded`
          : `+${formatCurrency(pesewas)} recorded toward ${detail.goal.name}!`
      );
      setToastKey((k) => k + 1);
      Animated.sequence([
        Animated.spring(heroScale, {
          toValue: 1.025,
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
      if (willAchieve) {
        Animated.sequence([
          Animated.spring(badgeScale, {
            toValue: 1.12,
            speed: 28,
            bounciness: 9,
            useNativeDriver: true,
          }),
          Animated.spring(badgeScale, {
            toValue: 1,
            speed: 22,
            bounciness: 6,
            useNativeDriver: true,
          }),
        ]).start();
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not record contribution.');
    } finally {
      setBusy(false);
    }
  }

  function handleReverse(c: Contribution) {
    Alert.alert(
      'Reverse Contribution',
      `Reverse ${formatCurrency(c.amount_pesewas)}? The original record will stay visible as reversed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reverse',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await reverseContribution(c.id);
              await rescheduleAllReminders();
              await load();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not reverse record.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  function openEdit() {
    if (!detail) return;
    const g = detail.goal;
    setEditName(g.name);
    setEditTargetText(pesewasToInputString(g.target_pesewas));
    setEditTargetDate(g.target_date);
    setEditDurationMode(g.target_date ? 'custom' : 'none');
    setEditCustomDate(g.target_date ?? addMonthsToDate(toDateString(), 4));
    setEditReminderEnabled(g.reminder_enabled === 1);
    setEditReminderFrequency(g.reminder_frequency ?? 'weekly');
    setEditReminderDays(parseReminderDays(g.reminder_days));
    setEditReminderTime(g.reminder_time ?? '09:00');
    setEditModalOpen(true);
  }

  async function handleSaveEdit() {
    if (!detail) return;
    const trimmed = editName.trim();
    const targetPesewas = parseCurrencyToPesewas(editTargetText);
    if (!trimmed) {
      Alert.alert('Invalid Name', 'Goal name is required.');
      return;
    }
    if (targetPesewas === null) {
      Alert.alert('Invalid Target', 'Target amount must be greater than GH₵0.');
      return;
    }

    setBusy(true);
    try {
      await updateGoal(detail.goal.id, {
        name: trimmed,
        targetPesewas,
        targetDate: editDurationMode === 'none' ? null : editTargetDate,
        reminderEnabled: editReminderEnabled,
        reminderFrequency: editReminderEnabled ? editReminderFrequency : null,
        reminderDays: editReminderEnabled ? editReminderDays : null,
        reminderTime: editReminderEnabled ? editReminderTime : null,
      });
      await rescheduleAllReminders();
      setEditModalOpen(false);
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update goal.');
    } finally {
      setBusy(false);
    }
  }

  function handleArchive() {
    if (!detail) return;
    Alert.alert(
      'Archive Goal',
      `Archive "${detail.goal.name}"? Recorded contributions will be preserved in read-only history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await archiveGoal(detail.goal.id);
              await rescheduleAllReminders();
              router.back();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not archive goal.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  function handleRestore() {
    if (!detail) return;
    Alert.alert(
      'Restore Goal',
      `Restore "${detail.goal.name}" back to your active Goals?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            setBusy(true);
            try {
              await restoreGoal(detail.goal.id);
              await rescheduleAllReminders();
              await load();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not restore goal.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Goal Details" showBack />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.forest} />
        </View>
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Goal Details" showBack />
        <View style={styles.centered}>
          <Text style={styles.emptyText}>Goal not found.</Text>
        </View>
      </View>
    );
  }

  const { goal, progress, contributions } = detail;
  const isArchived = goal.status === 'archived';
  const todayStr = toDateString();
  const pacing = computeGoalPacing(
    goal.target_date,
    progress.remainingPesewas,
    progress.achieved,
    todayStr
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={goal.name}
        subtitle={`Target ${formatCurrency(progress.targetPesewas)}`}
        showBack
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {/* Deep Forest Hero Card */}
        <FadeInView delay={0}>
          <Animated.View
            style={[
              styles.heroCard,
              theme.shadows.floating,
              { transform: [{ scale: heroScale }] },
            ]}
          >
            <View style={styles.heroTopRow}>
              <Animated.View style={[styles.heroBadge, { transform: [{ scale: badgeScale }] }]}>
                <View
                  style={[
                    styles.heroDot,
                    {
                      backgroundColor: isArchived
                        ? theme.colors.textMuted
                        : theme.colors.lime,
                    },
                  ]}
                />
                <Text style={styles.heroBadgeText}>
                  {isArchived
                    ? 'Archived'
                    : progress.achieved
                    ? `Achieved · ${progress.percent}%`
                    : `${progress.percent}% Complete`}
                </Text>
              </Animated.View>
              {goal.reminder_enabled === 1 && !isArchived && !progress.achieved ? (
                <Text style={styles.heroReminderMeta} numberOfLines={1}>
                  {formatReminderScheduleLabel(
                    goal.reminder_frequency,
                    goal.reminder_days,
                    goal.reminder_time,
                    goal.created_at
                  )}
                </Text>
              ) : null}
            </View>

            <Text style={styles.heroOverline}>Total Recorded</Text>
            <Text style={styles.heroAmount}>{formatCurrency(progress.recordedPesewas)}</Text>

            <AnimatedProgressBar
              progress={progress.percent}
              height={10}
              trackColor="rgba(255,255,255,0.16)"
              fillColor={theme.colors.lime}
              style={{ marginBottom: 14 }}
            />

            <View style={styles.heroStatsRow}>
              <View>
                <Text style={styles.heroStatLabel}>Remaining</Text>
                <Text style={styles.heroStatValue}>
                  {formatCurrency(progress.remainingPesewas)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.heroStatLabel}>Target</Text>
                <Text style={styles.heroStatValue}>
                  {formatCurrency(progress.targetPesewas)}
                </Text>
              </View>
            </View>

            {pacing && goal.target_date ? (
              <View style={styles.heroPacingStrip}>
                <View style={styles.heroPacingLeft}>
                  <Ionicons name="calendar-outline" size={14} color={theme.colors.lime} />
                  <Text style={styles.heroPacingText} numberOfLines={1}>
                    {formatDisplayDate(goal.target_date)} · {pacing.timeLeftLabel}
                  </Text>
                </View>
                {pacing.suggestedWeeklyPesewas !== null &&
                pacing.suggestedWeeklyPesewas > 0 &&
                !progress.achieved ? (
                  <Text style={styles.heroPacingRate}>
                    ~{formatCurrency(pacing.suggestedWeeklyPesewas)}/wk
                  </Text>
                ) : null}
              </View>
            ) : null}
          </Animated.View>
        </FadeInView>

        <FadeInView delay={60}>
          {!isArchived ? (
            <View style={[styles.card, theme.shadows.card]}>
              <Text style={styles.cardTitle}>Record Towards This Goal</Text>
              <View style={styles.quickChipsRow}>
                {['20', '50', '100', '200'].map((amt) => {
                  const selected = amountText === amt;
                  return (
                    <Pressable
                      key={amt}
                      style={[styles.quickChip, selected ? styles.quickChipActive : null]}
                      onPress={() => {
                        hapticSelection();
                        setAmountText(amt);
                      }}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          selected ? styles.quickChipTextActive : null,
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
                value={amountText}
                onChangeText={setAmountText}
                placeholder="0"
              />
              <Text style={styles.label}>Note (Optional)</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Monthly savings set-aside"
                placeholderTextColor={theme.colors.textMuted}
                value={noteText}
                onChangeText={setNoteText}
              />
              <AppButton
                label="Record Contribution"
                variant="primary"
                size="lg"
                onPress={handleAddContribution}
                disabled={busy}
                style={{ marginTop: 14 }}
              />
            </View>
          ) : (
            <View style={[styles.actionsCard, theme.shadows.card]}>
              <Pressable
                style={[styles.actionRow, styles.actionRowLast]}
                onPress={handleRestore}
                disabled={busy}
              >
                <View style={styles.actionLeft}>
                  <View
                    style={[styles.actionIconCircle, { backgroundColor: theme.colors.limeSoft }]}
                  >
                    <Ionicons name="refresh-outline" size={18} color={theme.colors.forest} />
                  </View>
                  <Text style={[styles.actionRowText, { color: theme.colors.forest }]}>
                    Restore Goal
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </Pressable>
            </View>
          )}
        </FadeInView>

        <View style={[styles.card, theme.shadows.card]}>
          <Text style={styles.cardTitle}>Contribution History</Text>
          {contributions.length === 0 ? (
            <Text style={styles.emptyHistory}>No contributions recorded yet.</Text>
          ) : (
            contributions.map((c, idx) => {
              const isReversed = c.reversed === 1;
              const isLast = idx === contributions.length - 1;
              return (
                <View
                  key={c.id}
                  style={[styles.historyRow, isLast ? { borderBottomWidth: 0 } : null]}
                >
                  <View
                    style={[
                      styles.historyIcon,
                      {
                        backgroundColor: isReversed
                          ? theme.colors.dangerLight
                          : theme.colors.limeSoft,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isReversed ? 'arrow-undo-outline' : 'flag-outline'}
                      size={18}
                      color={isReversed ? theme.colors.danger : theme.colors.forest}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.historyAmount, isReversed ? styles.reversedText : null]}>
                      {formatCurrency(c.amount_pesewas)}
                      {isReversed ? ' (Reversed)' : ''}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {new Date(c.recorded_at).toLocaleString()}
                      {c.note ? ` · ${c.note}` : ''}
                    </Text>
                  </View>
                  {!isReversed && !isArchived ? (
                    <Pressable style={styles.reverseBtn} onPress={() => handleReverse(c)}>
                      <Text style={styles.reverseBtnText}>Reverse</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        {!isArchived ? (
          <View style={[styles.actionsCard, theme.shadows.card]}>
            <Pressable style={styles.actionRow} onPress={openEdit}>
              <View style={styles.actionLeft}>
                <View style={styles.actionIconCircle}>
                  <Ionicons name="options-outline" size={18} color={theme.colors.forest} />
                </View>
                <Text style={styles.actionRowText}>Edit Goal</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
            <Pressable
              style={[styles.actionRow, styles.actionRowLast]}
              onPress={handleArchive}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[styles.actionIconCircle, { backgroundColor: theme.colors.dangerLight }]}
                >
                  <Ionicons name="archive-outline" size={18} color={theme.colors.danger} />
                </View>
                <Text style={[styles.actionRowText, { color: theme.colors.danger }]}>
                  Archive Goal
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        ) : (
          <View style={[styles.actionsCard, theme.shadows.card]}>
            <Pressable
              style={[styles.actionRow, styles.actionRowLast]}
              onPress={handleRestore}
              disabled={busy}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[styles.actionIconCircle, { backgroundColor: theme.colors.limeSoft }]}
                >
                  <Ionicons name="refresh-outline" size={18} color={theme.colors.forest} />
                </View>
                <Text style={[styles.actionRowText, { color: theme.colors.forest }]}>
                  Restore Goal
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={editModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.modalScrollCenter}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Edit Goal</Text>
              <Text style={styles.label}>Goal Name</Text>
              <TextInput
                style={styles.textInput}
                value={editName}
                onChangeText={setEditName}
              />
              <View style={{ height: 12 }} />
              <AmountInput
                label="Target Amount"
                value={editTargetText}
                onChangeText={setEditTargetText}
              />

              <Text style={styles.label}>Target Timeline (Optional)</Text>
              <View style={styles.presetRow}>
                <Pressable
                  style={[
                    styles.presetChip,
                    editDurationMode === 'none' ? styles.presetChipActive : null,
                  ]}
                  onPress={() => {
                    hapticSelection();
                    setEditDurationMode('none');
                    setEditTargetDate(null);
                  }}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      editDurationMode === 'none' ? styles.presetChipTextActive : null,
                    ]}
                  >
                    No deadline
                  </Text>
                </Pressable>
                {EDIT_DURATION_PRESETS.map((p) => {
                  const candidate = addMonthsToDate(todayStr, p.months);
                  const active =
                    editDurationMode === 'preset' && editTargetDate === candidate;
                  return (
                    <Pressable
                      key={p.label}
                      style={[styles.presetChip, active ? styles.presetChipActive : null]}
                      onPress={() => {
                        hapticSelection();
                        setEditDurationMode('preset');
                        setEditTargetDate(candidate);
                      }}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          active ? styles.presetChipTextActive : null,
                        ]}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={[
                    styles.presetChip,
                    editDurationMode === 'custom' ? styles.presetChipActive : null,
                  ]}
                  onPress={() => {
                    hapticSelection();
                    setEditDurationMode('custom');
                    setShowEditDatePicker(true);
                  }}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      editDurationMode === 'custom' ? styles.presetChipTextActive : null,
                    ]}
                  >
                    Pick Date
                  </Text>
                </Pressable>
              </View>

              {editTargetDate && editDurationMode !== 'none' ? (
                <Text style={styles.editDateHint}>
                  Target date: {formatDisplayDate(editTargetDate)}
                </Text>
              ) : null}

              <View style={{ height: 10 }} />
              <ReminderScheduleSection
                mode="goal"
                enabled={editReminderEnabled}
                onToggle={async (v) => {
                  if (v) {
                    const granted = await ensureNotificationPermission();
                    if (!granted) setPermModalOpen(true);
                  }
                  setEditReminderEnabled(v);
                }}
                frequency={editReminderFrequency}
                onChangeFrequency={setEditReminderFrequency}
                selectedDays={editReminderDays}
                onChangeDays={setEditReminderDays}
                time={editReminderTime}
                onChangeTime={setEditReminderTime}
                fallbackWeekday={getWeekdayFromIso(goal.created_at)}
              />

              <PremiumCalendarModal
                visible={showEditDatePicker}
                value={editCustomDate}
                title="Goal Target Date"
                minDate={addDays(todayStr, 1)}
                onConfirm={(dateStr) => {
                  setEditCustomDate(dateStr);
                  setEditTargetDate(dateStr);
                  setEditDurationMode('custom');
                  setShowEditDatePicker(false);
                }}
                onClose={() => setShowEditDatePicker(false)}
              />

              <View style={styles.modalBtnRow}>
                <AppButton
                  label="Cancel"
                  variant="outline"
                  size="md"
                  onPress={() => setEditModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label="Save"
                  variant="primary"
                  size="md"
                  onPress={handleSaveEdit}
                  disabled={busy}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <SuccessToast message={toastMsg} triggerKey={toastKey} />
      <NotificationPermissionModal
        visible={permModalOpen}
        onClose={() => setPermModalOpen(false)}
        contextLabel="goal"
      />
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
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 26,
    padding: 20,
    marginBottom: theme.spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  heroReminderMeta: {
    flexShrink: 1,
    color: 'rgba(255,255,255,0.72)',
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.forestMid,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  heroDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: theme.fonts.medium,
  },
  heroOverline: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontFamily: theme.fonts.regular,
    marginBottom: 4,
  },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 36,
    fontFamily: theme.fonts.bold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.0,
    marginBottom: 16,
  },
  heroTrack: {
    height: 10,
    backgroundColor: theme.colors.forestMid,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: 14,
  },
  heroFill: {
    height: '100%',
    backgroundColor: theme.colors.lime,
    borderRadius: theme.radius.full,
  },
  heroStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroStatLabel: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    marginBottom: 2,
  },
  heroStatValue: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
  },
  heroPacingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  heroPacingLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroPacingText: {
    flex: 1,
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
  },
  heroPacingRate: {
    color: theme.colors.lime,
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
    marginBottom: 12,
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  quickChipActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  quickChipText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
  },
  quickChipTextActive: {
    color: theme.colors.lime,
  },
  label: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    fontSize: 15,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  emptyHistory: {
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 12,
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyAmount: {
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
  },
  reversedText: {
    textDecorationLine: 'line-through',
    color: theme.colors.textMuted,
  },
  historyMeta: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  reverseBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.dangerLight,
  },
  reverseBtnText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: theme.colors.danger,
  },
  actionsCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  actionRowLast: {
    borderBottomWidth: 0,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionRowText: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13,43,29,0.48)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 26,
    padding: 20,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  presetChipActive: {
    backgroundColor: theme.colors.forest,
    borderColor: theme.colors.forest,
  },
  presetChipText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  presetChipTextActive: {
    color: theme.colors.lime,
  },
  editDateHint: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.emerald,
    marginTop: 8,
  },
  modalTitle: {
    fontSize: 19,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.3,
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: theme.spacing.md,
  },
});
