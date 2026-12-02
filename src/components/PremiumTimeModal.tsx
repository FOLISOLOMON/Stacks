import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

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

  const current24 = format24Hour(hour12, minute, period);
  const display12 = `${String(hour12).padStart(2, '0')}:${String(minute).padStart(
    2,
    '0'
  )} ${period}`;

  function stepHour(delta: number) {
    setHour12((prev) => {
      const next = ((prev - 1 + delta + 12) % 12) + 1;
      return next;
    });
  }

  function stepMinute(delta: number) {
    setMinute((prev) => {
      const snapped = Math.floor(prev / 5) * 5;
      return (snapped + delta + 60) % 60;
    });
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, theme.shadows.floating]}>
          <View style={styles.header}>
            <View style={styles.headerTopRow}>
              <Text style={styles.headerOverline}>Reminder Time</Text>
              <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
                <Ionicons name="close" size={18} color="rgba(255,255,255,0.8)" />
              </Pressable>
            </View>
            <Text style={styles.headerTime}>{display12}</Text>
            <Text style={styles.headerSub}>24-hour schedule: {current24}</Text>
          </View>

          <View style={styles.body}>
            <Text style={styles.sectionLabel}>Quick Presets</Text>
            <View style={styles.presetsRow}>
              {PRESETS.map((preset) => {
                const active = current24 === preset.value;
                return (
                  <Pressable
                    key={preset.value}
                    style={[styles.presetPill, active ? styles.presetPillActive : null]}
                    onPress={() => {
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
              {/* Hour */}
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

              {/* Minute */}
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

              {/* AM / PM */}
              <View style={styles.periodCol}>
                <Text style={styles.stepperLabel}>Period</Text>
                <Pressable
                  style={[styles.periodBtn, period === 'AM' ? styles.periodBtnActive : null]}
                  onPress={() => setPeriod('AM')}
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
                  onPress={() => setPeriod('PM')}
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
              <Pressable style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.confirmBtn}
                onPress={() => onConfirm(current24)}
              >
                <Text style={styles.confirmBtnText}>Set Time</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(13,43,29,0.52)',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 28,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: theme.colors.forest,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  headerOverline: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.68)',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.colors.forestMid,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTime: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.lime,
    marginTop: 2,
  },
  body: {
    padding: 18,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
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
    fontWeight: '700',
    color: theme.colors.textSecondary,
  },
  presetTextActive: {
    color: theme.colors.forest,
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
    fontWeight: '700',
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
    fontWeight: '800',
    color: theme.colors.lime,
  },
  colon: {
    fontSize: 26,
    fontWeight: '800',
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
    fontWeight: '800',
    color: theme.colors.textSecondary,
  },
  periodTextActive: {
    color: theme.colors.lime,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: theme.radius.full,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: theme.colors.text,
  },
  confirmBtn: {
    flex: 1.4,
    height: 48,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: theme.colors.lime,
  },
});
