import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, formatDisplayDate, toDateString } from '../domain';
import { hapticSelection } from '../haptics';
import { theme } from '../theme';
import { AppButton } from './AppButton';

interface PremiumCalendarModalProps {
  visible: boolean;
  value: string; // 'YYYY-MM-DD'
  title?: string;
  minDate?: string; // 'YYYY-MM-DD'
  highlightDays?: number;
  onConfirm: (dateStr: string) => void;
  onClose: () => void;
}

interface CalendarCell {
  day: number;
  dateStr: string;
  inCurrentMonth: boolean;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function parseYMD(dateStr: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) {
    const now = toDateString().split('-').map(Number);
    return { year: now[0], month: now[1], day: now[2] };
  }
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

function toYMD(year: number, month1to12: number, day: number): string {
  return `${year}-${String(month1to12).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function PremiumCalendarModal(props: PremiumCalendarModalProps) {
  if (!props.visible) return null;
  return <PremiumCalendarModalInner {...props} />;
}

function PremiumCalendarModalInner({
  visible,
  value,
  title = 'Select Start Date',
  minDate,
  highlightDays,
  onConfirm,
  onClose,
}: PremiumCalendarModalProps) {
  const todayStr = toDateString();
  const initial = value || todayStr;
  const [draftDate, setDraftDate] = useState(initial);
  const [viewYear, setViewYear] = useState(() => parseYMD(initial).year);
  const [viewMonth, setViewMonth] = useState(() => parseYMD(initial).month); // 1..12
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

  const tomorrowStr = useMemo(() => addDays(todayStr, 1), [todayStr]);

  const cycleEndStr = useMemo(() => {
    if (!highlightDays || highlightDays < 1) return null;
    return addDays(draftDate, highlightDays - 1);
  }, [draftDate, highlightDays]);

  const monthTitle = useMemo(() => {
    const d = new Date(Date.UTC(viewYear, viewMonth - 1, 1));
    return d.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }, [viewYear, viewMonth]);

  const calendarCells = useMemo<CalendarCell[]>(() => {
    const utcDay = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const leadingCount = (utcDay + 6) % 7; // Monday = 0 .. Sunday = 6
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const daysInPrevMonth = new Date(Date.UTC(viewYear, viewMonth - 1, 0)).getUTCDate();

    const prevYear = viewMonth === 1 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 1 ? 12 : viewMonth - 1;
    const nextYear = viewMonth === 12 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 12 ? 1 : viewMonth + 1;

    const cells: CalendarCell[] = [];

    for (let i = leadingCount - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      cells.push({
        day: d,
        dateStr: toYMD(prevYear, prevMonth, d),
        inCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        dateStr: toYMD(viewYear, viewMonth, d),
        inCurrentMonth: true,
      });
    }

    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      cells.push({
        day: nextDay,
        dateStr: toYMD(nextYear, nextMonth, nextDay),
        inCurrentMonth: false,
      });
      nextDay++;
    }

    return cells;
  }, [viewYear, viewMonth]);

  function goPrevMonth() {
    hapticSelection();
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    hapticSelection();
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleSelectCell(cell: CalendarCell) {
    if (minDate && cell.dateStr < minDate) return;
    hapticSelection();
    setDraftDate(cell.dateStr);
    if (!cell.inCurrentMonth) {
      const parsed = parseYMD(cell.dateStr);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }

  function selectQuickDate(dateStr: string) {
    if (minDate && dateStr < minDate) return;
    hapticSelection();
    setDraftDate(dateStr);
    const parsed = parseYMD(dateStr);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }

  const quickOptions = [
    { label: 'Today', dateStr: todayStr },
    { label: 'Tomorrow', dateStr: tomorrowStr },
  ].filter((opt) => !minDate || opt.dateStr >= minDate);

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
          {/* Compact Minimalist Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitleLabel}>{title}</Text>
              <Text style={styles.monthTitle}>{monthTitle}</Text>
            </View>
            <View style={styles.navGroup}>
              <Pressable
                style={({ pressed }) => [styles.navBtn, pressed ? { opacity: 0.7 } : null]}
                onPress={goPrevMonth}
                hitSlop={6}
              >
                <Ionicons name="chevron-back" size={17} color={theme.colors.forest} />
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.navBtn, pressed ? { opacity: 0.7 } : null]}
                onPress={goNextMonth}
                hitSlop={6}
              >
                <Ionicons name="chevron-forward" size={17} color={theme.colors.forest} />
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.navBtn, pressed ? { opacity: 0.7 } : null]}
                onPress={onClose}
                hitSlop={6}
              >
                <Ionicons name="close" size={17} color={theme.colors.textSecondary} />
              </Pressable>
            </View>
          </View>

          {/* Monday-First Weekday Labels */}
          <View style={styles.weekRow}>
            {WEEKDAYS.map((w) => (
              <View key={w} style={styles.weekCell}>
                <Text style={styles.weekText}>{w}</Text>
              </View>
            ))}
          </View>

          {/* 7-Column Circular Day Grid */}
          <View style={styles.grid}>
            {calendarCells.map((cell) => {
              const isDisabled = Boolean(minDate && cell.dateStr < minDate);
              const isSelected = cell.dateStr === draftDate;
              const isToday = cell.dateStr === todayStr;
              const isCycleEnd =
                Boolean(highlightDays && highlightDays > 1 && cycleEndStr) &&
                cell.dateStr === cycleEndStr;
              const isInCycleMid =
                Boolean(cycleEndStr) &&
                cell.dateStr > draftDate &&
                cell.dateStr < cycleEndStr!;

              const showOutlinedRing =
                cell.inCurrentMonth && !isSelected && (isToday || isCycleEnd);

              return (
                <View key={cell.dateStr} style={styles.daySlot}>
                  <Pressable
                    disabled={isDisabled}
                    onPress={() => handleSelectCell(cell)}
                    style={({ pressed }) => [
                      styles.dayCircle,
                      cell.inCurrentMonth ? styles.dayCircleCurrent : styles.dayCircleAdjacent,
                      cell.inCurrentMonth && isInCycleMid ? styles.dayCircleSpan : null,
                      showOutlinedRing ? styles.dayCircleOutlined : null,
                      isSelected ? styles.dayCircleSelected : null,
                      isDisabled ? styles.dayCircleDisabled : null,
                      pressed && !isDisabled ? { opacity: 0.8 } : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        !cell.inCurrentMonth ? styles.dayTextAdjacent : null,
                        cell.inCurrentMonth && isInCycleMid ? styles.dayTextSpan : null,
                        showOutlinedRing ? styles.dayTextOutlined : null,
                        isSelected ? styles.dayTextSelected : null,
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          {/* Compact Selection Summary & Quick Picks */}
          <View style={styles.metaBar}>
            <View style={styles.summaryCol}>
              <Text style={styles.summaryDate}>{formatDisplayDate(draftDate)}</Text>
              {cycleEndStr && highlightDays ? (
                <Text style={styles.summarySub}>
                  {highlightDays}-day cycle · ends {formatDisplayDate(cycleEndStr)}
                </Text>
              ) : null}
            </View>
            {quickOptions.length > 0 ? (
              <View style={styles.quickPills}>
                {quickOptions.map((opt) => {
                  const active = draftDate === opt.dateStr;
                  return (
                    <Pressable
                      key={opt.label}
                      style={[styles.quickPill, active ? styles.quickPillActive : null]}
                      onPress={() => selectQuickDate(opt.dateStr)}
                    >
                      <Text
                        style={[
                          styles.quickPillText,
                          active ? styles.quickPillTextActive : null,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Footer Buttons */}
          <View style={styles.footerRow}>
            <AppButton
              label="Cancel"
              variant="outline"
              size="md"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <AppButton
              label="Confirm"
              variant="primary"
              size="md"
              onPress={() => onConfirm(draftDate)}
              style={{ flex: 1.3 }}
            />
          </View>

          {/* Subtle Bottom Handle */}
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
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 10,
  },
  headerTitleLabel: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textMuted,
    marginBottom: 2,
  },
  monthTitle: {
    fontSize: 18,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
    letterSpacing: -0.3,
  },
  navGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekText: {
    fontSize: 13,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  daySlot: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  dayCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayCircleAdjacent: {
    backgroundColor: 'transparent',
  },
  dayCircleCurrent: {
    backgroundColor: '#E4EAE7',
  },
  dayCircleSpan: {
    backgroundColor: '#E5F7C3',
  },
  dayCircleOutlined: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: theme.colors.forest,
  },
  dayCircleSelected: {
    backgroundColor: theme.colors.forest,
    borderWidth: 0,
  },
  dayCircleDisabled: {
    opacity: 0.3,
  },
  dayText: {
    fontSize: 14,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: '#1F2937',
  },
  dayTextAdjacent: {
    color: '#D1D5DB',
    fontFamily: theme.fonts.regular,
  },
  dayTextSpan: {
    color: theme.colors.forest,
    fontFamily: theme.fonts.semibold,
  },
  dayTextOutlined: {
    color: theme.colors.forest,
    fontFamily: theme.fonts.semibold,
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontFamily: theme.fonts.semibold,
  },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    gap: 8,
  },
  summaryCol: {
    flex: 1,
  },
  summaryDate: {
    fontSize: 13.5,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  summarySub: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.emerald,
    marginTop: 1,
  },
  quickPills: {
    flexDirection: 'row',
    gap: 6,
  },
  quickPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceMuted,
  },
  quickPillActive: {
    backgroundColor: theme.colors.limeSoft,
  },
  quickPillText: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
  },
  quickPillTextActive: {
    color: theme.colors.forest,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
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
