import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightSlot?: React.ReactNode;
}

export function ScreenHeader({
  title,
  subtitle,
  showBack = false,
  rightSlot,
}: ScreenHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
      <View style={styles.row}>
        <View style={styles.leftGroup}>
          {showBack ? (
            <Pressable
              style={({ pressed }) => [styles.backBtn, pressed ? styles.pressed : null]}
              onPress={() => router.back()}
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={20} color={theme.colors.forest} />
            </Pressable>
          ) : null}
          <View style={styles.titleWrap}>
            <Text style={showBack ? styles.titleCompact : styles.titleLarge} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>
        {rightSlot ? <View style={styles.rightGroup}>{rightSlot}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.bg,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 42,
  },
  leftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF2EF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
  titleWrap: {
    flex: 1,
  },
  titleLarge: {
    fontSize: 21,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    letterSpacing: -0.4,
  },
  titleCompact: {
    fontSize: 18,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    letterSpacing: -0.35,
  },
  subtitle: {
    fontSize: 12.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    marginTop: 1,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
