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
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  marginHorizontal?: number;
  bottomSpacing?: number;
}

const COLLAPSED_SIZE = 46;
const DRAWER_HEIGHT = 50;

export function AnimatedSearchDrawer({
  visible,
  value,
  onChangeText,
  placeholder = 'Search...',
  marginHorizontal = 0,
  bottomSpacing = 12,
}: AnimatedSearchDrawerProps) {
  const [containerWidth, setContainerWidth] = useState(0);
  const [dropProgress] = useState(() => new Animated.Value(0));
  const [expandProgress] = useState(() => new Animated.Value(0));
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (visible) {
      const anim = Animated.sequence([
        Animated.timing(dropProgress, {
          toValue: 1,
          duration: 190,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.spring(expandProgress, {
          toValue: 1,
          tension: 72,
          friction: 11,
          useNativeDriver: false,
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

    inputRef.current?.blur();
    const anim = Animated.sequence([
      Animated.timing(expandProgress, {
        toValue: 0,
        duration: 150,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(dropProgress, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [visible, dropProgress, expandProgress]);

  const drawerHeight = dropProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, DRAWER_HEIGHT],
  });

  const drawerMarginBottom = dropProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, bottomSpacing],
  });

  const pillTranslateY = dropProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 0],
  });

  const pillWidth =
    containerWidth > COLLAPSED_SIZE
      ? expandProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [COLLAPSED_SIZE, containerWidth],
        })
      : COLLAPSED_SIZE;

  return (
    <View
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      style={{ marginHorizontal }}
    >
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[
          styles.drawerContainer,
          {
            height: drawerHeight,
            marginBottom: drawerMarginBottom,
            opacity: dropProgress,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.pill,
            theme.shadows.card,
            {
              width: pillWidth,
              transform: [{ translateY: pillTranslateY }],
            },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={theme.colors.forest} />
          <Animated.View style={[styles.inputWrap, { opacity: expandProgress }]}>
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
          </Animated.View>
          {value.length > 0 && visible ? (
            <Pressable onPress={() => onChangeText('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
            </Pressable>
          ) : null}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  drawerContainer: {
    overflow: 'hidden',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pill: {
    height: COLLAPSED_SIZE,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    gap: 8,
  },
  inputWrap: {
    flex: 1,
  },
  input: {
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.text,
  },
});
