import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { EASE_IN_OUT_SMOOTH, EASE_OUT_SILK } from '../motion';
import { theme } from '../theme';
import { AppButton } from './AppButton';

interface NotificationPermissionModalProps {
  visible: boolean;
  onClose: () => void;
  contextLabel?: string;
}

export function NotificationPermissionModal(props: NotificationPermissionModalProps) {
  if (!props.visible) return null;
  return <NotificationPermissionModalInner {...props} />;
}

function NotificationPermissionModalInner({
  visible,
  onClose,
  contextLabel = 'savings',
}: NotificationPermissionModalProps) {
  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [cardAnim] = useState(() => new Animated.Value(0));
  const closingRef = useRef(false);

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 240,
        easing: EASE_OUT_SILK,
        useNativeDriver: true,
      }),
      Animated.timing(cardAnim, {
        toValue: 1,
        duration: 300,
        easing: EASE_OUT_SILK,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [backdropOpacity, cardAnim]);

  function handleClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 220,
        easing: EASE_IN_OUT_SMOOTH,
        useNativeDriver: true,
      }),
      Animated.timing(cardAnim, {
        toValue: 0,
        duration: 220,
        easing: EASE_IN_OUT_SMOOTH,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  }

  function handleOpenSettings() {
    Linking.openSettings().catch(() => {});
    handleClose();
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <View style={styles.overlayWrap}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.card,
            theme.shadows.floating,
            {
              opacity: cardAnim,
              transform: [
                {
                  scale: cardAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.92, 1],
                  }),
                },
                {
                  translateY: cardAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [22, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Deep Forest Branded Header */}
          <View style={styles.heroHeader}>
            <View style={styles.haloCircle}>
              <View style={styles.iconCircle}>
                <Ionicons name="notifications-outline" size={26} color={theme.colors.lime} />
              </View>
            </View>
            <View style={styles.statusPill}>
              <View style={styles.statusDot} />
              <Text style={styles.statusPillText}>Reminders Paused</Text>
            </View>
          </View>

          {/* Body */}
          <View style={styles.body}>
            <Text style={styles.title}>Enable Notifications</Text>
            <Text style={styles.message}>
              Allow notifications in your phone settings so STACKZ can alert and vibrate when
              it&apos;s time for your {contextLabel} reminders. Your schedule will still be saved.
            </Text>

            <View style={styles.btnRow}>
              <AppButton
                label="Not Now"
                variant="outline"
                size="md"
                onPress={handleClose}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Open Settings"
                variant="primary"
                size="md"
                icon="settings-outline"
                onPress={handleOpenSettings}
                style={{ flex: 1.25 }}
              />
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlayWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(13,43,29,0.52)',
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 28,
    overflow: 'hidden',
  },
  heroHeader: {
    backgroundColor: theme.colors.forest,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  haloCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(198,255,51,0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: theme.colors.forestMid,
    borderWidth: 1.5,
    borderColor: theme.colors.lime,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(198,255,51,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.lime,
  },
  statusPillText: {
    fontSize: 12,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.lime,
  },
  body: {
    padding: 22,
  },
  title: {
    fontSize: 20,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.35,
    color: theme.colors.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 13.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
