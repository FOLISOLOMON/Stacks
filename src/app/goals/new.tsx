import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { AppButton } from '../../components/AppButton';
import { ScreenHeader } from '../../components/ScreenHeader';
import { createGoal } from '../../db';
import { parseCurrencyToPesewas } from '../../domain';
import { theme } from '../../theme';

export default function NewGoalScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [targetText, setTargetText] = useState('');
  const [initialText, setInitialText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Missing Name', 'Please enter a name for this goal.');
      return;
    }

    const targetPesewas = parseCurrencyToPesewas(targetText);
    if (targetPesewas === null) {
      Alert.alert('Invalid Target', 'Enter a target amount greater than GH₵0.');
      return;
    }

    const trimmedInitial = initialText.trim();
    let initialPesewas: number | null = null;
    if (trimmedInitial.length > 0) {
      initialPesewas = parseCurrencyToPesewas(trimmedInitial);
      if (initialPesewas === null) {
        Alert.alert(
          'Invalid Starting Amount',
          'Leave already saved amount blank or enter a valid amount greater than GH₵0.'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const goal = await createGoal({
        name: trimmed,
        targetPesewas,
        initialAmountPesewas: initialPesewas,
      });
      router.replace(`/goals/${goal.id}`);
    } catch (err) {
      Alert.alert('Could Not Create Goal', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="New Goal" subtitle="Set an independent target" showBack />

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
        <View style={[styles.introBanner, theme.shadows.card]}>
          <View style={styles.introIconBox}>
            <Ionicons name="flag" size={22} color={theme.colors.lime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.introTitle}>Independent Target</Text>
            <Text style={styles.introText}>
              Goals stay completely separate from your Increasing and Flexible savings plans.
            </Text>
          </View>
        </View>

        <View style={[styles.formCard, theme.shadows.card]}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Goal Name</Text>
            <View style={styles.softInputRow}>
              <Ionicons name="bookmark-outline" size={18} color={theme.colors.textSecondary} />
              <TextInput
                style={styles.softInput}
                placeholder="e.g. Buy a Laptop"
                placeholderTextColor={theme.colors.textMuted}
                value={name}
                onChangeText={setName}
              />
            </View>
          </View>

          <AmountInput
            label="Target Amount"
            value={targetText}
            onChangeText={setTargetText}
            placeholder="8000"
            helperText="Record contributions manually whenever you set money aside for this goal."
          />

          <AmountInput
            label="Already Saved Before STACKZ (Optional)"
            value={initialText}
            onChangeText={setInitialText}
            placeholder="e.g. 1500"
            helperText="If you have already saved towards this goal, enter it to start with accurate progress."
          />
        </View>

        <AppButton
          label={submitting ? 'Creating...' : 'Create Goal'}
          variant="primary"
          size="lg"
          onPress={handleCreate}
          disabled={submitting}
        />
        </ScrollView>
      </KeyboardAvoidingView>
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
  introBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: theme.colors.forest,
    borderRadius: 22,
    padding: 16,
    marginBottom: theme.spacing.lg,
  },
  introIconBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.colors.forestMid,
    justifyContent: 'center',
    alignItems: 'center',
  },
  introTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    marginBottom: 2,
  },
  introText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    lineHeight: 17,
  },
  formCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.lg,
  },
  fieldGroup: {
    marginBottom: theme.spacing.md,
  },
  label: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  softInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    gap: 10,
  },
  softInput: {
    flex: 1,
    fontSize: 15.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
  },
});
