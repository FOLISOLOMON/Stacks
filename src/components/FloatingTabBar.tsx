import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { hapticLight } from '../haptics';
import { theme } from '../theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

type ExpoTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_ICONS: Record<string, { active: IoniconName; inactive: IoniconName }> = {
  index: { active: 'home', inactive: 'home-outline' },
  plans: { active: 'layers', inactive: 'layers-outline' },
  goals: { active: 'flag', inactive: 'flag-outline' },
  activity: { active: 'receipt', inactive: 'receipt-outline' },
};

const PILL_WIDTH = 64;
const BAR_PAD_H = 10;

interface TabBarItemProps {
  isFocused: boolean;
  icons: { active: IoniconName; inactive: IoniconName };
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress: () => void;
}

function TabBarItem({
  isFocused,
  icons,
  accessibilityLabel,
  onPress,
  onLongPress,
}: TabBarItemProps) {
  const [iconScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (isFocused) {
      iconScale.setValue(0.86);
      Animated.spring(iconScale, {
        toValue: 1,
        tension: 180,
        friction: 8,
        useNativeDriver: true,
      }).start();
    }
  }, [isFocused, iconScale]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        Animated.spring(iconScale, {
          toValue: 0.86,
          speed: 40,
          bounciness: 4,
          useNativeDriver: true,
        }).start();
      }}
      onPressOut={() => {
        Animated.spring(iconScale, {
          toValue: 1,
          speed: 24,
          bounciness: 8,
          useNativeDriver: true,
        }).start();
      }}
      style={styles.tabItem}
    >
      <Animated.View style={{ transform: [{ scale: iconScale }] }}>
        <Ionicons
          name={isFocused ? icons.active : icons.inactive}
          size={23}
          color={isFocused ? theme.colors.forest : '#FFFFFF'}
        />
      </Animated.View>
    </Pressable>
  );
}

export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: ExpoTabBarProps) {
  const bottomOffset = Math.max(insets.bottom, 12) + 8;
  const { height: windowHeight } = useWindowDimensions();
  const [baseHeight] = useState(() => Dimensions.get('window').height);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [barWidth, setBarWidth] = useState(0);
  const [indicatorX] = useState(() => new Animated.Value(0));
  const hasLaidOutRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const shrinkDelta =
    Platform.OS === 'android' ? Math.max(0, baseHeight - windowHeight) : 0;
  const keyboardOffset =
    Platform.OS === 'android' ? Math.max(shrinkDelta, keyboardHeight) : 0;
  const keyboardOpen = keyboardOffset > 80;

  useEffect(() => {
    if (barWidth <= 0 || state.routes.length === 0) return;
    const slotWidth = (barWidth - BAR_PAD_H * 2) / state.routes.length;
    const targetX = BAR_PAD_H + state.index * slotWidth + (slotWidth - PILL_WIDTH) / 2;

    if (!hasLaidOutRef.current) {
      indicatorX.setValue(targetX);
      hasLaidOutRef.current = true;
    } else {
      Animated.spring(indicatorX, {
        toValue: targetX,
        tension: 120,
        friction: 14,
        useNativeDriver: true,
      }).start();
    }
  }, [barWidth, state.index, state.routes.length, indicatorX]);

  return (
    <View
      style={[
        styles.wrapper,
        {
          bottom: bottomOffset - keyboardOffset,
          opacity: keyboardOpen ? 0 : 1,
        },
      ]}
      pointerEvents={keyboardOpen ? 'none' : 'box-none'}
    >
      <View
        style={[styles.pillBar, theme.shadows.floating]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {barWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeIndicator,
              { transform: [{ translateX: indicatorX }] },
            ]}
          />
        ) : null}

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;
          const icons = TAB_ICONS[route.name] ?? {
            active: 'ellipse',
            inactive: 'ellipse-outline',
          };

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              hapticLight();
              navigateToTab(route.key);
            }
          };

          const onLongPress = () => {
            emitter.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <TabBarItem
              key={route.key}
              isFocused={isFocused}
              icons={icons}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? route.name}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  pillBar: {
    width: '100%',
    height: 68,
    backgroundColor: theme.colors.forest,
    borderRadius: 36,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: BAR_PAD_H,
    position: 'relative',
  },
  activeIndicator: {
    position: 'absolute',
    left: 0,
    top: 9,
    width: PILL_WIDTH,
    height: 50,
    borderRadius: 26,
    backgroundColor: theme.colors.lime,
  },
  tabItem: {
    flex: 1,
    height: 50,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
