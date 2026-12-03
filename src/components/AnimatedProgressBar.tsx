import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { EASE_OUT_SILK, MOTION_DURATIONS } from '../motion';
import { theme } from '../theme';

interface AnimatedProgressBarProps {
  progress: number;
  height?: number;
  trackColor?: string;
  fillColor?: string;
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}

export function AnimatedProgressBar({
  progress,
  height = 8,
  trackColor = theme.colors.surfaceMuted,
  fillColor = theme.colors.lime,
  delay = 80,
  duration = MOTION_DURATIONS.progressFill,
  style,
}: AnimatedProgressBarProps) {
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const clamped = Math.min(100, Math.max(0, progress));
    const timing = Animated.timing(anim, {
      toValue: clamped,
      duration,
      delay,
      easing: EASE_OUT_SILK,
      useNativeDriver: false,
    });
    timing.start();
    return () => {
      timing.stop();
    };
  }, [anim, progress, duration, delay]);

  const width = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.track, { height, backgroundColor: trackColor }, style]}>
      <Animated.View
        style={[
          styles.fill,
          {
            width,
            backgroundColor: fillColor,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    width: '100%',
  },
  fill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
});
