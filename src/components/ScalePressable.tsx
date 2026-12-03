import React, { useState } from 'react';
import {
  Animated,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { hapticLight, hapticSelection } from '../haptics';
import { EASE_IN_OUT_SMOOTH, EASE_OUT_SILK, MOTION_DURATIONS } from '../motion';

interface ScalePressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: 'none' | 'light' | 'selection';
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  hitSlop?: PressableProps['hitSlop'];
  accessibilityRole?: PressableProps['accessibilityRole'];
  accessibilityLabel?: string;
  accessibilityState?: PressableProps['accessibilityState'];
}

export function ScalePressable({
  children,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.97,
  haptic = 'none',
  style,
  contentStyle,
  hitSlop,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
}: ScalePressableProps) {
  const [scale] = useState(() => new Animated.Value(1));

  function handlePressIn() {
    if (disabled) return;
    Animated.timing(scale, {
      toValue: scaleTo,
      duration: MOTION_DURATIONS.pressIn,
      easing: EASE_IN_OUT_SMOOTH,
      useNativeDriver: true,
    }).start();
  }

  function handlePressOut() {
    Animated.timing(scale, {
      toValue: 1,
      duration: MOTION_DURATIONS.pressOut,
      easing: EASE_OUT_SILK,
      useNativeDriver: true,
    }).start();
  }

  function handlePress() {
    if (disabled) return;
    if (haptic === 'light') {
      hapticLight();
    } else if (haptic === 'selection') {
      hapticSelection();
    }
    onPress?.();
  }

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        onPress={handlePress}
        onLongPress={onLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        hitSlop={hitSlop}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
        style={contentStyle}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
