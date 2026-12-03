import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { EASE_IN_OUT_SMOOTH, EASE_OUT_SILK, MOTION_DURATIONS } from '../motion';

interface AnimatedBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  sheetStyle?: StyleProp<ViewStyle>;
}

export function AnimatedBottomSheet(props: AnimatedBottomSheetProps) {
  if (!props.visible) return null;
  return <AnimatedBottomSheetInner {...props} />;
}

function AnimatedBottomSheetInner({
  visible,
  onClose,
  children,
  sheetStyle,
}: AnimatedBottomSheetProps) {
  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(84));
  const closingRef = useRef(false);

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 260,
        easing: EASE_OUT_SILK,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: MOTION_DURATIONS.sheetOpen,
        easing: EASE_OUT_SILK,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [backdropOpacity, translateY]);

  function handleClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: MOTION_DURATIONS.sheetClose,
        easing: EASE_IN_OUT_SMOOTH,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 84,
        duration: MOTION_DURATIONS.sheetClose,
        easing: EASE_IN_OUT_SMOOTH,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>
        <Animated.View style={[sheetStyle, { transform: [{ translateY }] }]}>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(13,43,29,0.45)',
  },
});
