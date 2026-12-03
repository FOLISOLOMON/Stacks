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
  value: string;
  onChangeText: (text: string) => void;
  onClose: () => void;
  onCloseComplete: () => void;
  placeholder?: string;
  originRightOffset?: number;
  originDropOffset?: number;
  marginHorizontal?: number;
  bottomSpacing?: number;
}

const BUTTON_SIZE = 40;
const EXPANDED_HEIGHT = 46;
const DRAWER_HEIGHT = 48;

export function AnimatedSearchDrawer({
  visible,
  active,
  value,
  onChangeText,
  onClose,
  onCloseComplete,
  placeholder = 'Search...',
  originRightOffset = 0,
  originDropOffset = 52,
  marginHorizontal = 0,
  bottomSpacing = 12,
}: AnimatedSearchDrawerProps) {
  const [containerWidth, setContainerWidth] = useState(0);
  const [dropProgress] = useState(() => new Animated.Value(0));
  const [expandProgress] = useState(() => new Animated.Value(0));
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const hasOpenedRef = useRef(false);
  const onCloseCompleteRef = useRef(onCloseComplete);

  useEffect(() => {
    onCloseCompleteRef.current = onCloseComplete;
  }, [onCloseComplete]);

  useEffect(() => {
    if (visible) {
      hasOpenedRef.current = true;
      const anim = Animated.sequence([
        Animated.timing(dropProgress, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.spring(expandProgress, {
          toValue: 1,
          tension: 74,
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

    if (!hasOpenedRef.current) {
      return;
    }

    inputRef.current?.blur();
    const anim = Animated.sequence([
      Animated.timing(expandProgress, {
        toValue: 0,
        duration: 165,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(dropProgress, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: false,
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
    outputRange: [-originDropOffset, 0],
  });

  const pillHeight = dropProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [BUTTON_SIZE, EXPANDED_HEIGHT],
  });

  const pillBackground = dropProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['#EEF2EF', theme.colors.surface],
  });

  const pillBorderColor = dropProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(229,233,230,0)', theme.colors.border],
  });

  const pillRight =
    originRightOffset > 0
      ? expandProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [originRightOffset, 0],
        })
      : 0;

  const pillWidth =
    containerWidth > BUTTON_SIZE
      ? expandProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [BUTTON_SIZE, containerWidth],
        })
      : BUTTON_SIZE;

  return (
    <View
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      style={[styles.outerWrap, { marginHorizontal }]}
    >
      <Animated.View
        pointerEvents={active ? 'auto' : 'none'}
        style={[
          styles.drawerContainer,
          {
            height: drawerHeight,
            marginBottom: drawerMarginBottom,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.pill,
            theme.shadows.card,
            {
              right: pillRight,
              width: pillWidth,
              height: pillHeight,
              backgroundColor: pillBackground,
              borderColor: pillBorderColor,
              opacity: active ? 1 : 0,
              transform: [{ translateY: pillTranslateY }],
            },
          ]}
        >
          <Ionicons name="search-outline" size={20} color={theme.colors.forest} />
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
          <Animated.View style={[styles.rightControls, { opacity: expandProgress }]}>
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
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    zIndex: 10,
  },
  drawerContainer: {
    overflow: 'visible',
    position: 'relative',
  },
  pill: {
    position: 'absolute',
    top: 0,
    borderRadius: 23,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 9,
    paddingRight: 9,
    overflow: 'hidden',
  },
  inputWrap: {
    flex: 1,
    marginLeft: 8,
  },
  input: {
    fontSize: 14,
    fontFamily: theme.fonts.regular,
    color: theme.colors.text,
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 6,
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
