import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountInput } from '../../components/AmountInput';
import { createGoal } from '../../db';
import { parseCurrencyToPesewas } from '../../domain';
import { theme } from '../../theme';

export default function NewGoalScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [targetText, setTargetText] = useState('');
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

    setSubmitting(true);
    try {
      const goal = await createGoal({ name: trimmed, targetPesewas });
      router.replace(`/goals/${goal.id}`);
    } catch (err) {
      Alert.alert('Could Not Create Goal', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>Goal Name</Text>
        <TextInput
          style={styles.textInput}
          placeholder="e.g. Buy a Laptop"
          placeholderTextColor={theme.colors.textMuted}
          value={name}
          onChangeText={setName}
        />
      </View>

      <AmountInput
        label="Target Amount"
        value={targetText}
        onChangeText={setTargetText}
        placeholder="8000"
        helperText="Goals remain independent from your Increasing and Flexible savings plans."
      />

      <Pressable
        style={[styles.submitBtn, submitting ? styles.submitBtnDisabled : null]}
        onPress={handleCreate}
        disabled={submitting}
      >
        <Text style={styles.submitBtnText}>
          {submitting ? 'Creating...' : 'Create Goal'}
        </Text>
      </Pressable>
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
  },
  fieldGroup: {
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
    height: 48,
    fontSize: 16,
    color: theme.colors.text,
  },
  submitBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
