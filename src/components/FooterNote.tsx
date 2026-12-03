import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

export function FooterNote() {
  return (
    <View style={styles.container}>
      <View style={styles.pill}>
        <Ionicons name="shield-checkmark-outline" size={14} color={theme.colors.emerald} />
        <Text style={styles.text}>
          STACKZ records what you report saving. It doesn&apos;t hold your money.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.md,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surfaceMuted,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: theme.radius.full,
  },
  text: {
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    flexShrink: 1,
  },
});
