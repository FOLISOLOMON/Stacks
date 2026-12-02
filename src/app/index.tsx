import { Link } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FooterNote } from '../components/FooterNote';
import { theme } from '../theme';

interface ShortcutCardProps {
  href: '/plans' | '/goals' | '/activity';
  title: string;
  subtitle: string;
  badge: string;
  accentColor: string;
  accentBg: string;
}

function ShortcutCard({
  href,
  title,
  subtitle,
  badge,
  accentColor,
  accentBg,
}: ShortcutCardProps) {
  return (
    <Link href={href} asChild>
      <Pressable
        style={({ pressed }) => [
          styles.card,
          pressed ? styles.cardPressed : null,
        ]}
      >
        <View style={[styles.badgeBox, { backgroundColor: accentBg }]}>
          <Text style={[styles.badgeText, { color: accentColor }]}>{badge}</Text>
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.cardSubtitle}>{subtitle}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    </Link>
  );
}

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.brand}>STACKZ</Text>
          <Text style={styles.greeting}>Welcome back</Text>
          <Text style={styles.tagline}>
            Organize your savings routines and track each plan independently.
          </Text>
        </View>

        <View style={styles.shortcuts}>
          <ShortcutCard
            href="/plans"
            title="Savings Plans"
            subtitle="Increasing daily challenges and flexible savings routines"
            badge="PLANS"
            accentColor={theme.colors.primary}
            accentBg={theme.colors.primaryLight}
          />

          <ShortcutCard
            href="/goals"
            title="Goals"
            subtitle="Independent financial targets with manual progress tracking"
            badge="GOALS"
            accentColor={theme.colors.success}
            accentBg={theme.colors.successLight}
          />

          <ShortcutCard
            href="/activity"
            title="Recent Activity"
            subtitle="Review recorded savings, cycle updates, and corrections"
            badge="LOG"
            accentColor={theme.colors.accent}
            accentBg={theme.colors.accentLight}
          />
        </View>

        <FooterNote />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  container: {
    padding: theme.spacing.xl,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  header: {
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.xl,
  },
  brand: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: theme.colors.primary,
    marginBottom: 8,
  },
  greeting: {
    fontSize: 30,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 8,
  },
  tagline: {
    fontSize: 15,
    color: theme.colors.textSecondary,
    lineHeight: 22,
  },
  shortcuts: {
    gap: theme.spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cardPressed: {
    opacity: 0.85,
  },
  badgeBox: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
    marginRight: theme.spacing.md,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  cardBody: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 3,
  },
  cardSubtitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    lineHeight: 18,
  },
  chevron: {
    fontSize: 24,
    color: theme.colors.textMuted,
    marginLeft: theme.spacing.sm,
  },
});
