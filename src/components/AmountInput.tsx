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
        <View style={styles.prefixBadge}>
          <Text style={styles.prefix}>GH₵</Text>
        </View>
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
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 52,
  },
  inputRowError: {
    borderColor: theme.colors.danger,
    backgroundColor: '#FFF5F5',
  },
  prefixBadge: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    marginRight: 10,
  },
  prefix: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.forest,
  },
  input: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.text,
    paddingVertical: 0,
  },
  helper: {
    marginTop: 6,
    fontSize: 12,
    color: theme.colors.textMuted,
    lineHeight: 16,
  },
  error: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.danger,
  },
});
