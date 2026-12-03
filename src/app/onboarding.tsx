import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickAndParseBackupFile } from '../backup';
import { AppButton } from '../components/AppButton';
import { FadeInView } from '../components/FadeInView';
import { ScalePressable } from '../components/ScalePressable';
import { StackzLogoSvg } from '../components/StackzLogoSvg';
import {
  deriveInitials,
  restoreDataFromBackup,
  syncAllActivePlanCycles,
  updateProfile,
} from '../db';
import type { UserProfile } from '../domain';
import { hapticSelection, hapticSuccess } from '../haptics';
import { ensureNotificationPermission, rescheduleAllReminders } from '../notifications';
import { theme } from '../theme';

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<1 | 2>(1);
  const [nameInput, setNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [enableReminders, setEnableReminders] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [savedProfile, setSavedProfile] = useState<UserProfile | null>(null);

  const trimmedName = nameInput.trim();
  const previewInitials = deriveInitials(trimmedName || 'STACKZ');
  const previewFirstName = trimmedName ? trimmedName.split(/\s+/)[0] : '';

  async function handleToggleReminders(value: boolean) {
    hapticSelection();
    if (value) {
      const granted = await ensureNotificationPermission();
      setPermissionDenied(!granted);
      setEnableReminders(true);
    } else {
      setPermissionDenied(false);
      setEnableReminders(false);
    }
  }

  async function handleContinue() {
    if (saving) return;
    if (!trimmedName) {
      setNameError('Please enter your name so we can personalize your workspace.');
      return;
    }

    setSaving(true);
    setNameError(null);
    try {
      const prof = await updateProfile(trimmedName);
      if (enableReminders) {
        await ensureNotificationPermission();
        await rescheduleAllReminders();
      }
      setSavedProfile(prof);
      hapticSuccess();
      setStep(2);
    } catch (err) {
      Alert.alert(
        'Could Not Save Profile',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRestoreBackup() {
    if (restoreBusy || saving) return;
    setRestoreBusy(true);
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
        `File: ${fileName}\nExported: ${exportedDate}\n\nIncludes ${summary.plansCount} plan(s), ${summary.goalsCount} goal(s), and ${summary.contributionsCount} active contribution(s).`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore & Continue',
            onPress: async () => {
              setRestoreBusy(true);
              try {
                await restoreDataFromBackup(payload);
                await syncAllActivePlanCycles();
                await rescheduleAllReminders();
                hapticSuccess();
                router.replace('/(tabs)');
              } catch (err) {
                Alert.alert(
                  'Restore Failed',
                  err instanceof Error ? err.message : 'Could not restore backup.'
                );
              } finally {
                setRestoreBusy(false);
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
      setRestoreBusy(false);
    }
  }

  function navigateAfterOnboarding(targetRoute: '/plans/new' | '/goals/new') {
    hapticSelection();
    router.replace('/(tabs)');
    setTimeout(() => {
      router.push(targetRoute);
    }, 60);
  }

  function handleGoToDashboard() {
    hapticSelection();
    router.replace('/(tabs)');
  }

  const confirmedFirstName =
    savedProfile?.display_name.trim().split(/\s+/)[0] || previewFirstName || 'Saver';
  const confirmedInitials = savedProfile?.initials ?? previewInitials;

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top + 8, 24) }]}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandGroup}>
          <StackzLogoSvg size={34} />
          <Text style={styles.brandWordmark}>STACKZ</Text>
        </View>
        <View style={styles.stepPill}>
          <Text style={styles.stepPillText}>Step {step} of 2</Text>
        </View>
      </View>

      {step === 1 ? (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(insets.bottom + 24, 32) },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {/* Deep Forest Live Profile Preview Card */}
            <FadeInView delay={0}>
              <View style={[styles.heroCard, theme.shadows.floating]}>
                <View style={styles.heroTopRow}>
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarText}>{previewInitials}</Text>
                  </View>
                  <View style={styles.currencyPill}>
                    <Ionicons name="cash-outline" size={14} color={theme.colors.lime} />
                    <Text style={styles.currencyPillText}>GH₵ · Offline-First</Text>
                  </View>
                </View>

                <Text style={styles.heroTitle}>
                  {previewFirstName ? `Hi, ${previewFirstName}` : 'Welcome to STACKZ'}
                </Text>
                <Text style={styles.heroSub}>
                  Personal Ghanaian Cedi (GH₵) savings tracker — 100% offline on your device.
                </Text>
              </View>
            </FadeInView>

            {/* Profile Form Card */}
            <FadeInView delay={60}>
              <View style={[styles.formCard, theme.shadows.card]}>
                <Text style={styles.label}>What should we call you?</Text>
                <TextInput
                  style={[styles.textInput, nameError ? styles.textInputError : null]}
                  value={nameInput}
                  onChangeText={(text) => {
                    setNameInput(text);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="e.g. Kwame Mensah"
                  placeholderTextColor={theme.colors.textMuted}
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={handleContinue}
                />
                {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}

                <View style={styles.divider} />

                <View style={styles.reminderRow}>
                  <View style={styles.reminderIconCircle}>
                    <Ionicons
                      name="notifications-outline"
                      size={18}
                      color={theme.colors.accent}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reminderTitle}>Daily Reminders</Text>
                    <Text style={styles.reminderSub}>
                      {permissionDenied
                        ? 'Enable notifications in device settings'
                        : 'Get gentle daily nudges for active plans'}
                    </Text>
                  </View>
                  <Switch
                    value={enableReminders}
                    onValueChange={handleToggleReminders}
                    trackColor={{ false: theme.colors.border, true: theme.colors.emerald }}
                  />
                </View>

                <AppButton
                  label={saving ? 'Setting up...' : 'Continue'}
                  variant="primary"
                  size="lg"
                  icon="arrow-forward"
                  onPress={handleContinue}
                  disabled={saving || restoreBusy}
                  style={{ marginTop: 18 }}
                />
              </View>
            </FadeInView>

            {/* Restore Backup Shortcut */}
            <FadeInView delay={110}>
              <Pressable
                style={({ pressed }) => [styles.restoreBtn, pressed ? { opacity: 0.7 } : null]}
                onPress={handleRestoreBackup}
                disabled={saving || restoreBusy}
              >
                <Ionicons name="cloud-download-outline" size={16} color={theme.colors.emerald} />
                <Text style={styles.restoreBtnText}>
                  {restoreBusy
                    ? 'Opening backup picker...'
                    : 'Already have a STACKZ backup? Restore it ›'}
                </Text>
              </Pressable>
            </FadeInView>
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Confirmed Profile Card */}
          <FadeInView delay={0}>
            <View style={[styles.heroCard, theme.shadows.floating]}>
              <View style={styles.heroTopRow}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>{confirmedInitials}</Text>
                </View>
                <View style={styles.readyBadge}>
                  <Ionicons name="checkmark-circle" size={14} color={theme.colors.forest} />
                  <Text style={styles.readyBadgeText}>Profile Ready</Text>
                </View>
              </View>

              <Text style={styles.heroTitle}>You&apos;re all set, {confirmedFirstName}!</Text>
              <View style={styles.cediBadge}>
                <Ionicons name="cash-outline" size={14} color={theme.colors.lime} />
                <Text style={styles.cediBadgeText}>Ghanaian Cedi · GH₵</Text>
              </View>
            </View>
          </FadeInView>

          <FadeInView delay={45}>
            <Text style={styles.sectionTitle}>How would you like to start?</Text>
          </FadeInView>

          <FadeInView delay={75}>
            <ScalePressable
              haptic="light"
              contentStyle={[styles.choiceCard, theme.shadows.card]}
              onPress={() => navigateAfterOnboarding('/plans/new')}
            >
              <View style={[styles.choiceIconCircle, { backgroundColor: theme.colors.limeSoft }]}>
                <Ionicons name="trending-up" size={22} color={theme.colors.forest} />
              </View>
              <View style={styles.choiceBody}>
                <Text style={styles.choiceTitle}>Start an Increasing Challenge</Text>
                <Text style={styles.choiceSub}>
                  Save a little more each day — e.g. GH₵1, GH₵2, GH₵3...
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={19} color={theme.colors.textMuted} />
            </ScalePressable>
          </FadeInView>

          <FadeInView delay={115}>
            <ScalePressable
              haptic="light"
              contentStyle={[styles.choiceCard, theme.shadows.card]}
              onPress={() => navigateAfterOnboarding('/goals/new')}
            >
              <View
                style={[styles.choiceIconCircle, { backgroundColor: theme.colors.successLight }]}
              >
                <Ionicons name="flag" size={21} color={theme.colors.success} />
              </View>
              <View style={styles.choiceBody}>
                <Text style={styles.choiceTitle}>Create a Savings Goal</Text>
                <Text style={styles.choiceSub}>
                  Track progress toward a laptop, phone, or emergency fund
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={19} color={theme.colors.textMuted} />
            </ScalePressable>
          </FadeInView>

          <FadeInView delay={155}>
            <ScalePressable
              haptic="light"
              contentStyle={[styles.choiceCard, theme.shadows.card]}
              onPress={handleGoToDashboard}
            >
              <View
                style={[styles.choiceIconCircle, { backgroundColor: theme.colors.surfaceMuted }]}
              >
                <Ionicons name="home-outline" size={21} color={theme.colors.forest} />
              </View>
              <View style={styles.choiceBody}>
                <Text style={styles.choiceTitle}>Go to Dashboard</Text>
                <Text style={styles.choiceSub}>
                  Explore your personalized home screen first
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={19} color={theme.colors.textMuted} />
            </ScalePressable>
          </FadeInView>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandWordmark: {
    fontSize: 18,
    fontFamily: theme.fonts.bold,
    letterSpacing: 0.6,
    color: theme.colors.forest,
  },
  stepPill: {
    backgroundColor: '#EEF2EF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  stepPillText: {
    fontSize: 12,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 4,
  },
  heroCard: {
    backgroundColor: theme.colors.forest,
    borderRadius: 26,
    padding: 22,
    marginBottom: theme.spacing.lg,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.forestMid,
    borderWidth: 2,
    borderColor: theme.colors.lime,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 23,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.lime,
  },
  currencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.forestMid,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  currencyPillText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: '#FFFFFF',
  },
  readyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.lime,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  readyBadgeText: {
    fontSize: 12,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.forest,
  },
  heroTitle: {
    fontSize: 26,
    fontFamily: theme.fonts.bold,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    marginBottom: 6,
  },
  heroSub: {
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: 'rgba(255,255,255,0.78)',
    lineHeight: 20,
  },
  cediBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: theme.colors.forestMid,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    marginTop: 6,
  },
  cediBadgeText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: '#FFFFFF',
  },
  formCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  label: {
    fontSize: 14,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    fontSize: 15.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  textInputError: {
    borderColor: theme.colors.danger,
  },
  errorText: {
    fontSize: 12.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.danger,
    marginTop: 6,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: 16,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reminderIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.accentLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reminderTitle: {
    fontSize: 14.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  reminderSub: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 14,
  },
  restoreBtnText: {
    fontSize: 13.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.emerald,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
    marginBottom: 12,
  },
  choiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 12,
  },
  choiceIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
  },
  choiceBody: {
    flex: 1,
  },
  choiceTitle: {
    fontSize: 15.5,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.2,
    color: theme.colors.text,
  },
  choiceSub: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    lineHeight: 18,
    marginTop: 3,
  },
});
