import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { hapticSelection } from '../haptics';
import { theme } from '../theme';
import { AppButton } from './AppButton';

interface PremiumTimeModalProps {
  visible: boolean;
  value: string; // 'HH:MM' 24-hour
  onConfirm: (timeStr: string) => void;
  onClose: () => void;
}

const PRESETS = [
  { label: '7:00 AM', value: '07:00' },
  { label: '9:00 AM', value: '09:00' },
  { label: '12:00 PM', value: '12:00' },
  { label: '6:00 PM', value: '18:00' },
  { label: '8:00 PM', value: '20:00' },
];

function parse24Hour(timeStr: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr);
  const h24 = match ? Math.min(23, Math.max(0, Number(match[1]))) : 9;
  const min = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: min, period };
}

function format24Hour(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function PremiumTimeModal(props: PremiumTimeModalProps) {
  if (!props.visible) return null;
  return <PremiumTimeModalInner {...props} />;
}

function PremiumTimeModalInner({
  visible,
  value,
  onConfirm,
  onClose,
}: PremiumTimeModalProps) {
  const initial = parse24Hour(value || '09:00');
  const [hour12, setHour12] = useState(initial.hour12);
  const [minute, setMinute] = useState(initial.minute);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initial.period);
  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [cardAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(cardAnim, {
        toValue: 1,
        damping: 20,
        stiffness: 220,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [backdropOpacity, cardAnim]);

  const current24 = format24Hour(hour12, minute, period);
  const display12 = `${String(hour12).padStart(2, '0')}:${String(minute).padStart(
    2,
    '0'
  )} ${period}`;

  function stepHour(delta: number) {
    hapticSelection();
    setHour12((prev) => ((prev - 1 + delta + 12) % 12) + 1);
  }

  function stepMinute(delta: number) {
    hapticSelection();
    setMinute((prev) => {
      const snapped = Math.floor(prev / 5) * 5;
      return (snapped + delta + 60) % 60;
    });
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlayWrap}>
        <Animated.View style={[styles.overlayBackdrop, { opacity: backdropOpacity }]} />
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
                    outputRange: [20, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Airy Minimalist White Header (matches PremiumCalendarModal) */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerLabel}>Reminder Time · {current24}</Text>
              <Text style={styles.headerTime}>{display12}</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [styles.closeBtn, pressed ? { opacity: 0.7 } : null]}
            >
              <Ionicons name="close" size={17} color={theme.colors.textSecondary} />
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>Quick Presets</Text>
          <View style={styles.presetsRow}>
            {PRESETS.map((preset) => {
              const active = current24 === preset.value;
              return (
                <Pressable
                  key={preset.value}
                  style={[styles.presetPill, active ? styles.presetPillActive : null]}
                  onPress={() => {
                    hapticSelection();
                    const p = parse24Hour(preset.value);
                    setHour12(p.hour12);
                    setMinute(p.minute);
                    setPeriod(p.period);
                  }}
                >
                  <Text
                    style={[
                      styles.presetText,
                      active ? styles.presetTextActive : null,
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.stepperRow}>
            <View style={styles.stepperCol}>
              <Text style={styles.stepperLabel}>Hour</Text>
              <Pressable style={styles.stepBtn} onPress={() => stepHour(1)}>
                <Ionicons name="chevron-up" size={20} color={theme.colors.forest} />
              </Pressable>
              <View style={styles.stepValueBox}>
                <Text style={styles.stepValueText}>
                  {String(hour12).padStart(2, '0')}
                </Text>
              </View>
              <Pressable style={styles.stepBtn} onPress={() => stepHour(-1)}>
                <Ionicons name="chevron-down" size={20} color={theme.colors.forest} />
              </Pressable>
            </View>

            <Text style={styles.colon}>:</Text>

            <View style={styles.stepperCol}>
              <Text style={styles.stepperLabel}>Min</Text>
              <Pressable style={styles.stepBtn} onPress={() => stepMinute(5)}>
                <Ionicons name="chevron-up" size={20} color={theme.colors.forest} />
              </Pressable>
              <View style={styles.stepValueBox}>
                <Text style={styles.stepValueText}>
                  {String(minute).padStart(2, '0')}
                </Text>
              </View>
              <Pressable style={styles.stepBtn} onPress={() => stepMinute(-5)}>
                <Ionicons name="chevron-down" size={20} color={theme.colors.forest} />
              </Pressable>
            </View>

            <View style={styles.periodCol}>
              <Text style={styles.stepperLabel}>Period</Text>
              <Pressable
                style={[styles.periodBtn, period === 'AM' ? styles.periodBtnActive : null]}
                onPress={() => {
                  hapticSelection();
                  setPeriod('AM');
                }}
              >
                <Text
                  style={[
                    styles.periodText,
                    period === 'AM' ? styles.periodTextActive : null,
                  ]}
                >
                  AM
                </Text>
              </Pressable>
              <Pressable
                style={[styles.periodBtn, period === 'PM' ? styles.periodBtnActive : null]}
                onPress={() => {
                  hapticSelection();
                  setPeriod('PM');
                }}
              >
                <Text
                  style={[
                    styles.periodText,
                    period === 'PM' ? styles.periodTextActive : null,
                  ]}
                >
                  PM
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.footerRow}>
            <AppButton
              label="Cancel"
              variant="outline"
              size="md"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <AppButton
              label="Set Time"
              variant="primary"
              size="md"
              onPress={() => onConfirm(current24)}
              style={{ flex: 1.3 }}
            />
          </View>

          <View style={styles.bottomHandle} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlayWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 18,
  },
  overlayBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(13,43,29,0.45)',
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 10,
  },
  headerLabel: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  headerTime: {
    fontSize: 24,
    fontFamily: theme.fonts.bold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
    letterSpacing: -0.6,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  presetPill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
  },
  presetPillActive: {
    backgroundColor: theme.colors.limeSoft,
    borderWidth: 1,
    borderColor: theme.colors.forest,
  },
  presetText: {
    fontSize: 12,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  presetTextActive: {
    color: theme.colors.forest,
    fontFamily: theme.fonts.semibold,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 20,
    padding: 16,
  },
  stepperCol: {
    alignItems: 'center',
    gap: 6,
  },
  stepperLabel: {
    fontSize: 11,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  stepBtn: {
    width: 44,
    height: 34,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepValueBox: {
    width: 56,
    height: 46,
    borderRadius: 14,
    backgroundColor: theme.colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepValueText: {
    fontSize: 22,
    fontFamily: theme.fonts.bold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.lime,
  },
  colon: {
    fontSize: 26,
    fontFamily: theme.fonts.bold,
    color: theme.colors.forest,
    marginTop: 18,
  },
  periodCol: {
    alignItems: 'center',
    gap: 8,
    marginLeft: 6,
  },
  periodBtn: {
    width: 54,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  periodBtnActive: {
    backgroundColor: theme.colors.forest,
  },
  periodText: {
    fontSize: 14,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.textSecondary,
  },
  periodTextActive: {
    color: theme.colors.lime,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  bottomHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
    marginTop: 12,
  },
});
