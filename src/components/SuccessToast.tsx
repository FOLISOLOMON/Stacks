import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme';

interface SuccessToastProps {
  message: string | null;
  triggerKey: number;
}

export function SuccessToast({ message, triggerKey }: SuccessToastProps) {
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(-28));
  const [scale] = useState(() => new Animated.Value(0.92));

  useEffect(() => {
    if (!message || triggerKey === 0) return;

    opacity.setValue(0);
    translateY.setValue(-28);
    scale.setValue(0.92);

    const seq = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          speed: 22,
          bounciness: 7,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          speed: 22,
          bounciness: 7,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(1750),
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -24,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    seq.start();
    return () => {
      seq.stop();
    };
  }, [message, triggerKey, opacity, translateY, scale]);

  if (!message || triggerKey === 0) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      style={[styles.wrapper, { top: Math.max(insets.top, 12) + 8 }]}
    >
      <Animated.View
        style={[
          styles.pill,
          theme.shadows.floating,
          {
            opacity,
            transform: [{ translateY }, { scale }],
          },
        ]}
      >
        <Ionicons name="checkmark-circle" size={19} color={theme.colors.lime} />
        <Text style={styles.text} numberOfLines={2}>
          {message}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 100,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.forest,
    borderWidth: 1.5,
    borderColor: theme.colors.lime,
    borderRadius: theme.radius.full,
    paddingHorizontal: 16,
    paddingVertical: 11,
    maxWidth: '100%',
  },
  text: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
    flexShrink: 1,
  },
});
