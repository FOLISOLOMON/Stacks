import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { exportBackupFile, pickAndParseBackupFile } from '../backup';
import { AppButton } from '../components/AppButton';
import { FadeInView } from '../components/FadeInView';
import { NotificationPermissionModal } from '../components/NotificationPermissionModal';
import { ScreenHeader } from '../components/ScreenHeader';
import { StackzLogoSvg } from '../components/StackzLogoSvg';
import { SuccessToast } from '../components/SuccessToast';
import {
  getProfile,
  listGoals,
  listPlanSummaries,
  restoreDataFromBackup,
  syncAllActivePlanCycles,
  updateProfile,
} from '../db';
import type { UserProfile } from '../domain';
import { hapticSuccess } from '../haptics';
import {
  ensureNotificationPermission,
  rescheduleAllReminders,
  sendTestReminderNotification,
} from '../notifications';
import { theme } from '../theme';

export default function ProfileScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [archivedPlansCount, setArchivedPlansCount] = useState(0);
  const [archivedGoalsCount, setArchivedGoalsCount] = useState(0);
  const [remindersGranted, setRemindersGranted] = useState<boolean | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);

  function showToast(msg: string) {
    hapticSuccess();
    setToastMsg(msg);
    setToastKey((k) => k + 1);
  }

  const load = useCallback(async () => {
    try {
      const [prof, archPlans, archGoals] = await Promise.all([
        getProfile(),
        listPlanSummaries(true),
        listGoals('archived'),
      ]);
      setProfile(prof);
      setArchivedPlansCount(archPlans.length);
      setArchivedGoalsCount(archGoals.length);

      if (Platform.OS !== 'web') {
        try {
          const perm = await Notifications.getPermissionsAsync();
          setRemindersGranted(perm.granted);
        } catch {
          setRemindersGranted(false);
        }
      } else {
        setRemindersGranted(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleSaveName() {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      Alert.alert('Missing Name', 'Please enter a display name.');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateProfile(trimmed);
      setProfile(updated);
      setEditModalOpen(false);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRefreshReminders() {
    const granted = await ensureNotificationPermission();
    setRemindersGranted(granted);
    await rescheduleAllReminders();
    if (granted) {
      showToast('Your active savings reminders are synced!');
    } else {
      setPermModalOpen(true);
    }
  }

  async function handleTestReminder() {
    const scheduled = await sendTestReminderNotification();
    const granted = await ensureNotificationPermission();
    setRemindersGranted(granted);
    if (scheduled) {
      Alert.alert(
        'Test Reminder Scheduled',
        'A sample STACKZ reminder notification will arrive in 5 seconds.'
      );
    } else {
      Alert.alert(
        'Could Not Send Notification',
        'Make sure notification permissions are enabled for Expo Go / STACKZ in your device settings.'
      );
    }
  }

  async function handleExportBackup() {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const { fileName } = await exportBackupFile();
      showToast(`Backup ready (${fileName})`);
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Could not export backup file.'
      );
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleRestoreBackup() {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const picked = await pickAndParseBackupFile();
      if (picked.status === 'canceled') return;
      if (picked.status === 'error') {
        Alert.alert('Invalid Backup File', picked.error);
        return;
      }

      const { payload, summary, fileName } = picked;
      const exportedDate = new Date(payload.exportedAt).toLocaleString();

      Alert.alert(
        'Restore STACKZ Backup?',
        `File: ${fileName}\nExported: ${exportedDate}\n\nIncludes ${summary.plansCount} plan(s), ${summary.goalsCount} goal(s), and ${summary.contributionsCount} active contribution(s).\n\nThis will replace all current data on this device.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore',
            style: 'destructive',
            onPress: async () => {
              setBackupBusy(true);
              try {
                await restoreDataFromBackup(payload);
                await syncAllActivePlanCycles();
                await rescheduleAllReminders();
                await load();
                showToast(
                  `Restored ${summary.plansCount} plan(s) & ${summary.goalsCount} goal(s)`
                );
              } catch (err) {
                Alert.alert(
                  'Restore Failed',
                  err instanceof Error ? err.message : 'Could not restore backup.'
                );
              } finally {
                setBackupBusy(false);
              }
            },
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Restore Error',
        err instanceof Error ? err.message : 'Could not open backup file.'
      );
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleCheckForUpdates() {
    if (checkingUpdate) return;
    if (__DEV__ || !Updates.isEnabled) {
      Alert.alert(
        'Standalone Build Required',
        'Over-the-air updates check automatically on installed STACKZ APK builds.'
      );
      return;
    }

    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        await Updates.fetchUpdateAsync();
        hapticSuccess();
        Alert.alert(
          'Update Ready',
          'A newer version of STACKZ has been downloaded. Restart now to apply it?',
          [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Restart Now',
              onPress: () => {
                Updates.reloadAsync().catch(() => {});
              },
            },
          ]
        );
      } else {
        showToast('STACKZ is up to date!');
      }
    } catch (err) {
      Alert.alert(
        'Update Check Failed',
        err instanceof Error ? err.message : 'Check your internet connection and try again.'
      );
    } finally {
      setCheckingUpdate(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Profile" showBack />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.forest} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Profile" subtitle="Personal savings workspace" showBack />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Deep Forest Profile Hero Card */}
        <FadeInView delay={0}>
          <View style={[styles.heroCard, theme.shadows.floating]}>
            <View style={styles.heroTopRow}>
              <View style={styles.avatarLarge}>
                <Text style={styles.avatarLargeText}>{profile?.initials ?? 'SZ'}</Text>
              </View>
              <Pressable
                style={({ pressed }) => [styles.editNamePill, pressed ? { opacity: 0.85 } : null]}
                onPress={() => {
                  setNameInput(profile?.display_name ?? '');
                  setEditModalOpen(true);
                }}
              >
                <Ionicons name="pencil" size={13} color={theme.colors.forest} />
                <Text style={styles.editNameText}>Edit Name</Text>
              </Pressable>
            </View>

            <Text style={styles.displayName}>{profile?.display_name ?? 'STACKZ Saver'}</Text>
            <View style={styles.currencyBadge}>
              <Ionicons name="cash-outline" size={14} color={theme.colors.lime} />
              <Text style={styles.currencyText}>Ghanaian Cedi · GH₵</Text>
            </View>
          </View>
        </FadeInView>

        {/* Archive & History Shortcuts */}
        <FadeInView delay={55}>
          <Text style={styles.sectionTitle}>Archives & History</Text>
          <View style={[styles.card, theme.shadows.card]}>
            <Pressable
              style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
              onPress={() => router.push('/plans/archived')}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.limeSoft }]}>
                  <Ionicons name="archive-outline" size={18} color={theme.colors.forest} />
                </View>
                <View>
                  <Text style={styles.rowTitle}>Archived Plans</Text>
                  <Text style={styles.rowSub}>View or restore retired savings plans</Text>
                </View>
              </View>
              <View style={styles.rowRight}>
                <View style={styles.countBadge}>
                  <Text style={styles.countText}>{archivedPlansCount}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </View>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
              onPress={() => router.push('/goals/archived')}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.successLight }]}>
                  <Ionicons name="flag-outline" size={18} color={theme.colors.success} />
                </View>
                <View>
                  <Text style={styles.rowTitle}>Archived Goals</Text>
                  <Text style={styles.rowSub}>View or restore retired goals</Text>
                </View>
              </View>
              <View style={styles.rowRight}>
                <View style={styles.countBadge}>
                  <Text style={styles.countText}>{archivedGoalsCount}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </View>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.row,
                styles.rowLast,
                pressed ? styles.rowPressed : null,
              ]}
              onPress={() => router.push('/activity')}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <Ionicons name="receipt-outline" size={18} color={theme.colors.emerald} />
                </View>
                <View>
                  <Text style={styles.rowTitle}>Recent Activity</Text>
                  <Text style={styles.rowSub}>Full audit log of recorded actions</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        </FadeInView>

        {/* Reminders & Preferences */}
        <FadeInView delay={110}>
          <Text style={styles.sectionTitle}>Reminders & Storage</Text>
          <View style={[styles.card, theme.shadows.card]}>
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.accentLight }]}>
                  <Ionicons name="notifications-outline" size={18} color={theme.colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Daily Reminders</Text>
                  <Text style={styles.rowSub}>
                    {remindersGranted ? 'Notifications enabled' : 'Notifications not enabled'}
                  </Text>
                </View>
              </View>
              <Pressable style={styles.refreshBtn} onPress={handleRefreshReminders}>
                <Text style={styles.refreshBtnText}>Refresh</Text>
              </Pressable>
            </View>

            <Pressable
              style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
              onPress={handleTestReminder}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.limeSoft }]}>
                  <Ionicons name="paper-plane-outline" size={18} color={theme.colors.forest} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Send Test Reminder (5s)</Text>
                  <Text style={styles.rowSub}>
                    Verify that reminder alerts work on this device
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>

            <View style={[styles.row, styles.rowLast]}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <Ionicons name="phone-portrait-outline" size={18} color={theme.colors.forest} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Local-First Storage</Text>
                  <Text style={styles.rowSub}>
                    All plans, goals & records saved offline on device · v1.0.0
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </FadeInView>

        {/* Data & Backup */}
        <FadeInView delay={155}>
          <Text style={styles.sectionTitle}>Data & Backup</Text>
          <View style={[styles.card, theme.shadows.card]}>
            <Pressable
              style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
              onPress={handleExportBackup}
              disabled={backupBusy}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.limeSoft }]}>
                  <Ionicons name="cloud-upload-outline" size={18} color={theme.colors.forest} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Export Backup (JSON)</Text>
                  <Text style={styles.rowSub}>
                    Save or share a full copy of your plans, goals & history
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
              onPress={handleRestoreBackup}
              disabled={backupBusy}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.successLight }]}>
                  <Ionicons name="cloud-download-outline" size={18} color={theme.colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Restore Backup</Text>
                  <Text style={styles.rowSub}>
                    Import a saved STACKZ JSON backup file
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.row,
                styles.rowLast,
                pressed ? styles.rowPressed : null,
              ]}
              onPress={handleCheckForUpdates}
              disabled={checkingUpdate}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.accentLight }]}>
                  <Ionicons name="refresh-circle-outline" size={19} color={theme.colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {checkingUpdate ? 'Checking for Updates...' : 'Check for App Updates'}
                  </Text>
                  <Text style={styles.rowSub}>
                    Download the latest STACKZ improvements over-the-air
                  </Text>
                </View>
              </View>
              {checkingUpdate ? (
                <ActivityIndicator size="small" color={theme.colors.forest} />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              )}
            </Pressable>
          </View>
        </FadeInView>

        <FadeInView delay={200}>
          <View style={styles.brandFooter}>
            <StackzLogoSvg size={28} />
            <Text style={styles.brandFooterText}>STACKZ · v1.0.0</Text>
          </View>
        </FadeInView>
      </ScrollView>

      {/* Edit Name Modal */}
      <Modal
        visible={editModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Display Name</Text>
            <Text style={styles.modalSub}>
              Shown on your Dashboard greeting and Profile card.
            </Text>
            <TextInput
              style={styles.textInput}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="e.g. Alex Hales"
              placeholderTextColor={theme.colors.textMuted}
              autoFocus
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
                label={saving ? 'Saving...' : 'Save'}
                variant="primary"
                size="md"
                onPress={handleSaveName}
                disabled={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <SuccessToast message={toastMsg} triggerKey={toastKey} />
      <NotificationPermissionModal
        visible={permModalOpen}
        onClose={() => setPermModalOpen(false)}
        contextLabel="savings"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 26,
    padding: 20,
    marginBottom: theme.spacing.lg,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  avatarLarge: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: theme.colors.forestMid,
    borderWidth: 2,
    borderColor: theme.colors.lime,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLargeText: {
    fontSize: 22,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.lime,
  },
  editNamePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.lime,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
  },
  editNameText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.forest,
  },
  displayName: {
    fontSize: 22,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.35,
    color: '#FFFFFF',
    marginBottom: 8,
  },
  currencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: theme.colors.forestMid,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  currencyText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: '#FFFFFF',
  },
  sectionTitle: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    letterSpacing: -0.25,
    marginBottom: 8,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
    marginBottom: theme.spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 10,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowPressed: {
    backgroundColor: theme.colors.surfaceMuted,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowTitle: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  rowSub: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countBadge: {
    backgroundColor: theme.colors.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
  },
  countText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: theme.colors.textSecondary,
  },
  refreshBtn: {
    backgroundColor: theme.colors.limeSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
  },
  refreshBtnText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.forest,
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
  modalTitle: {
    fontSize: 18,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.3,
    color: theme.colors.text,
    marginBottom: 4,
  },
  modalSub: {
    fontSize: 13,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    marginBottom: 14,
  },
  textInput: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    fontSize: 15.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  brandFooter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    paddingBottom: 8,
  },
  brandFooterText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textMuted,
    marginTop: 6,
    letterSpacing: 0.4,
  },
});
