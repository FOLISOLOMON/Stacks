import React, { useState } from 'react';
import {
  Animated,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { hapticLight, hapticSelection } from '../haptics';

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
    Animated.spring(scale, {
      toValue: scaleTo,
      speed: 42,
      bounciness: 3,
      useNativeDriver: true,
    }).start();
  }

  function handlePressOut() {
    Animated.spring(scale, {
      toValue: 1,
      speed: 28,
      bounciness: 6,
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
