import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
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
import {
  archiveGoal,
  getGoalDetail,
  recordGoalContribution,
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
  const navigation = useNavigation();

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
      if (data) {
        navigation.setOptions({ title: data.goal.name });
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigation]);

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

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>Goal not found.</Text>
      </View>
    );
  }

  const { goal, progress, contributions } = detail;
  const isArchived = goal.status === 'archived';
  const barWidth = `${Math.min(100, progress.percent)}%` as const;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.goalTitle}>{goal.name}</Text>
          <View
            style={[
              styles.badge,
              isArchived
                ? styles.badgeMuted
                : progress.achieved
                ? styles.badgeAchieved
                : styles.badgeActive,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                isArchived
                  ? styles.badgeTextMuted
                  : progress.achieved
                  ? styles.badgeTextAchieved
                  : styles.badgeTextActive,
              ]}
            >
              {isArchived
                ? 'Archived'
                : progress.achieved
                ? `Achieved · ${progress.percent}%`
                : `${progress.percent}%`}
            </Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: barWidth,
                backgroundColor: progress.achieved
                  ? theme.colors.success
                  : theme.colors.primary,
              },
            ]}
          />
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Recorded</Text>
            <Text style={styles.statValue}>{formatCurrency(progress.recordedPesewas)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Remaining</Text>
            <Text style={styles.statValue}>{formatCurrency(progress.remainingPesewas)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Target</Text>
            <Text style={styles.statValue}>{formatCurrency(progress.targetPesewas)}</Text>
          </View>
        </View>
      </View>

      {!isArchived ? (
        <View style={styles.card}>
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
            placeholder="e.g. Monthly savings transfer"
            placeholderTextColor={theme.colors.textMuted}
            value={noteText}
            onChangeText={setNoteText}
          />
          <Pressable
            style={[styles.primaryBtn, busy ? styles.btnDisabled : null]}
            onPress={handleAddContribution}
            disabled={busy}
          >
            <Text style={styles.primaryBtnText}>Record Contribution</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Contribution History</Text>
        {contributions.length === 0 ? (
          <Text style={styles.emptyHistory}>No contributions recorded yet.</Text>
        ) : (
          contributions.map((c) => {
            const isReversed = c.reversed === 1;
            return (
              <View key={c.id} style={styles.historyRow}>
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
        <View style={styles.actionsCard}>
          <Pressable style={styles.actionRow} onPress={openEdit}>
            <Text style={styles.actionRowText}>Edit Goal</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
          <Pressable
            style={[styles.actionRow, styles.actionRowLast]}
            onPress={handleArchive}
          >
            <Text style={[styles.actionRowText, { color: theme.colors.danger }]}>
              Archive Goal
            </Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>
      ) : null}

      <FooterNote />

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
                style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                onPress={handleSaveEdit}
                disabled={busy}
              >
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: theme.spacing.md,
  },
  goalTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.text,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  badgeActive: { backgroundColor: theme.colors.primaryLight },
  badgeAchieved: { backgroundColor: theme.colors.successLight },
  badgeMuted: { backgroundColor: theme.colors.surfaceMuted },
  badgeText: { fontSize: 11, fontWeight: '700' },
  badgeTextActive: { color: theme.colors.primaryDark },
  badgeTextAchieved: { color: theme.colors.success },
  badgeTextMuted: { color: theme.colors.textMuted },
  progressTrack: {
    height: 12,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: theme.spacing.lg,
  },
  progressFill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    borderRadius: theme.radius.sm,
    padding: theme.spacing.sm,
  },
  statLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.text,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: theme.spacing.md,
    height: 46,
    fontSize: 15,
    color: theme.colors.text,
  },
  primaryBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  emptyHistory: {
    fontSize: 14,
    color: theme.colors.textMuted,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 10,
  },
  historyAmount: {
    fontSize: 15,
    fontWeight: '700',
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.danger,
  },
  reverseBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.danger,
  },
  actionsCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  actionRowLast: {
    borderBottomWidth: 0,
  },
  actionRowText: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.text,
  },
  chevron: {
    fontSize: 20,
    color: theme.colors.textMuted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
  },
  modalTitle: {
    fontSize: 18,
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
    height: 48,
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  outlineBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
});
