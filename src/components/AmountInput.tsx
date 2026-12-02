import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { theme } from '../theme';

interface AmountInputProps extends Omit<TextInputProps, 'keyboardType'> {
  label?: string;
  helperText?: string;
  errorText?: string | null;
}

export function AmountInput({
  label,
  helperText,
  errorText,
  style,
  ...rest
}: AmountInputProps) {
  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputRow, errorText ? styles.inputRowError : null]}>
        <Text style={styles.prefix}>GH₵</Text>
        <TextInput
          keyboardType="decimal-pad"
          placeholderTextColor={theme.colors.textMuted}
          style={[styles.input, style]}
          {...rest}
        />
      </View>
      {errorText ? (
        <Text style={styles.error}>{errorText}</Text>
      ) : helperText ? (
        <Text style={styles.helper}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: theme.spacing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text,
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: theme.spacing.md,
    height: 48,
  },
  inputRowError: {
    borderColor: theme.colors.danger,
  },
  prefix: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: theme.colors.text,
    paddingVertical: 0,
  },
  helper: {
    marginTop: 4,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  error: {
    marginTop: 4,
    fontSize: 12,
    color: theme.colors.danger,
  },
});
