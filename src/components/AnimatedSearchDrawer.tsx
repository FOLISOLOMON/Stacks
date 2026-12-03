import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { theme } from '../theme';

interface AnimatedSearchDrawerProps {
  visible: boolean;
  active: boolean;
  dropAnim: Animated.Value;
  value: string;
  onChangeText: (text: string) => void;
  onClose: () => void;
  onCloseComplete: () => void;
  placeholder?: string;
  originRightOffset?: number;
  originDropOffset?: number;
  marginHorizontal?: number;
}

const BUTTON_SIZE = 40;
const BAR_HEIGHT = 46;
const ICON_REST_LEFT = 4;

export function AnimatedSearchDrawer({
  visible,
  active,
  dropAnim,
  value,
  onChangeText,
  onClose,
  onCloseComplete,
  placeholder = 'Search...',
  originRightOffset = 0,
  originDropOffset = 52,
  marginHorizontal = 0,
}: AnimatedSearchDrawerProps) {
  const [containerWidth, setContainerWidth] = useState(0);
  const [expandAnim] = useState(() => new Animated.Value(0));
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const hasOpenedRef = useRef(false);
  const onCloseCompleteRef = useRef(onCloseComplete);

  useEffect(() => {
    onCloseCompleteRef.current = onCloseComplete;
  }, [onCloseComplete]);

  useEffect(() => {
    if (visible) {
      hasOpenedRef.current = true;
      const anim = Animated.stagger(115, [
        Animated.spring(dropAnim, {
          toValue: 1,
          damping: 16,
          stiffness: 175,
          mass: 0.95,
          useNativeDriver: true,
        }),
        Animated.spring(expandAnim, {
          toValue: 1,
          damping: 18,
          stiffness: 200,
          mass: 0.9,
          useNativeDriver: true,
        }),
      ]);
      anim.start(({ finished }) => {
        if (finished) {
          inputRef.current?.focus();
        }
      });
      return () => {
        anim.stop();
      };
    }

    if (!hasOpenedRef.current) {
      return;
    }

    inputRef.current?.blur();
    const anim = Animated.stagger(150, [
      Animated.timing(expandAnim, {
        toValue: 0,
        duration: 280,
        easing: Easing.bezier(0.25, 0.1, 0.25, 1),
        useNativeDriver: true,
      }),
      Animated.timing(dropAnim, {
        toValue: 0,
        duration: 340,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
    ]);
    anim.start(({ finished }) => {
      if (finished) {
        onCloseCompleteRef.current();
      }
    });
    return () => {
      anim.stop();
    };
  }, [visible, dropAnim, expandAnim]);

  const width = Math.max(containerWidth, BUTTON_SIZE);
  const collapsedCenterX = width / 2 - originRightOffset - BUTTON_SIZE / 2;
  const minScaleX = Math.max(0.11, BUTTON_SIZE / width);
  const iconCollapsedX = width - originRightOffset - BUTTON_SIZE - ICON_REST_LEFT;

  const circleTranslateY = dropAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-originDropOffset, (BAR_HEIGHT - BUTTON_SIZE) / 2],
  });

  const barTranslateY = dropAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-originDropOffset - (BAR_HEIGHT - BUTTON_SIZE) / 2, 0],
  });

  const circleOpacity = expandAnim.interpolate({
    inputRange: [0, 0.25],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const barOpacity = expandAnim.interpolate({
    inputRange: [0, 0.16],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const controlsOpacity = expandAnim.interpolate({
    inputRange: [0.4, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const barTranslateX = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [collapsedCenterX, 0],
  });

  const barScaleX = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [minScaleX, 1],
  });

  const iconTranslateX = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [iconCollapsedX, 0],
  });

  const circleScale = dropAnim.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [1, 1.12, 1],
    extrapolate: 'clamp',
  });

  const iconRotate = dropAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '-14deg', '0deg'],
    extrapolate: 'clamp',
  });

  const barScaleY = expandAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.88, 1.02, 1],
    extrapolate: 'clamp',
  });

  return (
    <View
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      pointerEvents={active ? 'box-none' : 'none'}
      style={[styles.anchor, { marginHorizontal }]}
    >
      {active ? (
        <>
          {/* Layer 1A: Detaching header circle */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.detachingCircle,
              {
                right: originRightOffset,
                opacity: circleOpacity,
                transform: [{ translateY: circleTranslateY }, { scale: circleScale }],
              },
            ]}
          />

          {/* Layer 1B: GPU-expanding pill background */}
          <Animated.View
            pointerEvents={visible ? 'auto' : 'none'}
            style={[
              styles.expandingBar,
              theme.shadows.card,
              {
                opacity: barOpacity,
                transform: [
                  { translateY: barTranslateY },
                  { translateX: barTranslateX },
                  { scaleX: barScaleX },
                  { scaleY: barScaleY },
                ],
              },
            ]}
          />

          {/* Layer 2: Same single search icon sliding cleanly */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.iconBox,
              {
                transform: [
                  { translateY: circleTranslateY },
                  { translateX: iconTranslateX },
                  { scale: circleScale },
                  { rotate: iconRotate },
                ],
              },
            ]}
          >
            <Ionicons name="search-outline" size={20} color={theme.colors.forest} />
          </Animated.View>

          {/* Layer 3: Text input + clear + close controls */}
          <Animated.View
            pointerEvents={visible ? 'auto' : 'none'}
            style={[
              styles.inputRow,
              {
                opacity: controlsOpacity,
                transform: [{ translateY: barTranslateY }],
              },
            ]}
          >
            <TextInput
              ref={inputRef}
              style={styles.input}
              value={value}
              onChangeText={onChangeText}
              placeholder={placeholder}
              placeholderTextColor={theme.colors.textMuted}
              editable={visible}
              returnKeyType="search"
            />
            {value.length > 0 && visible ? (
              <Pressable onPress={() => onChangeText('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
              </Pressable>
            ) : null}
            <Pressable
              style={({ pressed }) => [styles.closeBtn, pressed ? { opacity: 0.75 } : null]}
              onPress={onClose}
              hitSlop={6}
              disabled={!visible}
            >
              <Ionicons name="close" size={16} color={theme.colors.forest} />
            </Pressable>
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    height: 0,
    overflow: 'visible',
    zIndex: 10,
  },
  detachingCircle: {
    position: 'absolute',
    top: 0,
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: '#EEF2EF',
  },
  expandingBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  iconBox: {
    position: 'absolute',
    top: 0,
    left: ICON_REST_LEFT,
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputRow: {
    position: 'absolute',
    top: 0,
    left: 44,
    right: 8,
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.text,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EEF2EF',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
