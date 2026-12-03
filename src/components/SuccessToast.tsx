import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EASE_IN_OUT_SMOOTH, EASE_OUT_SILK, MOTION_DURATIONS } from '../motion';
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
          duration: MOTION_DURATIONS.toastIn,
          easing: EASE_OUT_SILK,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: MOTION_DURATIONS.toastIn,
          easing: EASE_OUT_SILK,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: MOTION_DURATIONS.toastIn,
          easing: EASE_OUT_SILK,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(1800),
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: MOTION_DURATIONS.toastOut,
          easing: EASE_IN_OUT_SMOOTH,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -24,
          duration: MOTION_DURATIONS.toastOut,
          easing: EASE_IN_OUT_SMOOTH,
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
