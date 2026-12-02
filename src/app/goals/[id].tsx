import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { FooterNote } from '../../components/FooterNote';
import { ScreenHeader } from '../../components/ScreenHeader';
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
  formatCurrency,
  parseCurrencyToPesewas,
  pesewasToInputString,
  type Contribution,
} from '../../domain';
import { theme } from '../../theme';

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

    setBusy(true);
    try {
      await recordGoalContribution(detail.goal.id, pesewas, noteText);
      setAmountText('');
      setNoteText('');
      await load();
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
    setEditName(detail.goal.name);
    setEditTargetText(pesewasToInputString(detail.goal.target_pesewas));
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
      await updateGoal(detail.goal.id, { name: trimmed, targetPesewas });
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
  const barWidth = `${Math.min(100, progress.percent)}%` as const;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={goal.name}
        subtitle={`Target ${formatCurrency(progress.targetPesewas)}`}
        showBack
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Deep Forest Hero Card */}
        <View style={[styles.heroCard, theme.shadows.floating]}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroBadge}>
              <View
                style={[
                  styles.heroDot,
                  {
                    backgroundColor: isArchived
                      ? theme.colors.textMuted
                      : progress.achieved
                      ? theme.colors.lime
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
            </View>
          </View>

          <Text style={styles.heroOverline}>Total Recorded</Text>
          <Text style={styles.heroAmount}>{formatCurrency(progress.recordedPesewas)}</Text>

          <View style={styles.heroTrack}>
            <View style={[styles.heroFill, { width: barWidth }]} />
          </View>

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
        </View>

        {!isArchived ? (
          <View style={[styles.card, theme.shadows.card]}>
            <Text style={styles.cardTitle}>Record Towards This Goal</Text>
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
            <Pressable
              style={[styles.forestBtn, { marginTop: 14 }, busy ? { opacity: 0.7 } : null]}
              onPress={handleAddContribution}
              disabled={busy}
            >
              <Text style={styles.forestBtnText}>Record Contribution</Text>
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

        <FooterNote />
      </ScrollView>

      <Modal
        visible={editModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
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
            <View style={styles.modalBtnRow}>
              <Pressable
                style={[styles.outlineBtn, { flex: 1 }]}
                onPress={() => setEditModalOpen(false)}
              >
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.forestBtn, { flex: 1, marginTop: 0 }]}
                onPress={handleSaveEdit}
                disabled={busy}
              >
                <Text style={styles.forestBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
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
    paddingBottom: theme.spacing.xxl,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: theme.colors.textSecondary,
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
    marginBottom: 14,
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
    fontWeight: '700',
  },
  heroOverline: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginBottom: 16,
  },
  heroTrack: {
    height: 11,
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
    marginBottom: 2,
  },
  heroStatValue: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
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
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.text,
  },
  forestBtn: {
    backgroundColor: theme.colors.forest,
    borderRadius: theme.radius.full,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  forestBtnText: {
    color: theme.colors.lime,
    fontSize: 15,
    fontWeight: '800',
  },
  emptyHistory: {
    fontSize: 14,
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
    fontWeight: '800',
    color: theme.colors.text,
  },
  reversedText: {
    textDecorationLine: 'line-through',
    color: theme.colors.textMuted,
  },
  historyMeta: {
    fontSize: 12,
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
    fontWeight: '700',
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
    fontWeight: '700',
    color: theme.colors.text,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13,43,29,0.48)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 24,
    padding: 20,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: theme.spacing.md,
  },
  outlineBtn: {
    height: 50,
    borderRadius: theme.radius.full,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  outlineBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: theme.colors.text,
  },
});
