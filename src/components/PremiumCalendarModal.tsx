import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, formatDisplayDate, toDateString } from '../domain';
import { theme } from '../theme';

interface PremiumCalendarModalProps {
  visible: boolean;
  value: string; // 'YYYY-MM-DD'
  title?: string;
  minDate?: string; // 'YYYY-MM-DD'
  highlightDays?: number;
  onConfirm: (dateStr: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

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

function formatHeaderDate(dateStr: string): string {
  const { year, month, day } = parseYMD(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatShortMonthDay(dateStr: string): string {
  const { year, month, day } = parseYMD(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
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

  const tomorrowStr = useMemo(() => addDays(todayStr, 1), [todayStr]);
  const nextMondayStr = useMemo(() => {
    const { year, month, day } = parseYMD(todayStr);
    const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
    const daysUntilMon = (8 - dow) % 7 || 7;
    return addDays(todayStr, daysUntilMon);
  }, [todayStr]);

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

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const cells: ({ day: number; dateStr: string } | null)[] = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, dateStr: toYMD(viewYear, viewMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  function goPrevMonth() {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectQuickDate(dateStr: string) {
    if (minDate && dateStr < minDate) return;
    setDraftDate(dateStr);
    const parsed = parseYMD(dateStr);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }

  const quickOptions = [
    { label: 'Today', dateStr: todayStr },
    { label: 'Tomorrow', dateStr: tomorrowStr },
    { label: 'Next Mon', dateStr: nextMondayStr },
  ].filter((opt) => !minDate || opt.dateStr >= minDate);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, theme.shadows.floating]}>
          {/* Deep Forest Green Header */}
          <View style={styles.header}>
            <View style={styles.headerTopRow}>
              <Text style={styles.headerOverline}>{title}</Text>
              <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
                <Ionicons name="close" size={18} color="rgba(255,255,255,0.8)" />
              </Pressable>
            </View>
            <Text style={styles.headerDate}>{formatHeaderDate(draftDate)}</Text>
            {cycleEndStr && highlightDays ? (
              <Text style={styles.cycleSpanText}>
                {highlightDays}-day cycle · Ends {formatShortMonthDay(cycleEndStr)}
              </Text>
            ) : null}

            {quickOptions.length > 0 ? (
              <View style={styles.quickRow}>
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

          {/* Calendar Body */}
          <View style={styles.body}>
            {/* Month Switcher */}
            <View style={styles.monthBar}>
              <Pressable
                style={({ pressed }) => [styles.navCircle, pressed ? { opacity: 0.7 } : null]}
                onPress={goPrevMonth}
                hitSlop={6}
              >
                <Ionicons name="chevron-back" size={18} color={theme.colors.forest} />
              </Pressable>
              <Text style={styles.monthLabel}>{monthTitle}</Text>
              <Pressable
                style={({ pressed }) => [styles.navCircle, pressed ? { opacity: 0.7 } : null]}
                onPress={goNextMonth}
                hitSlop={6}
              >
                <Ionicons name="chevron-forward" size={18} color={theme.colors.forest} />
              </Pressable>
            </View>

            {/* Weekday Header */}
            <View style={styles.weekRow}>
              {WEEKDAYS.map((w, idx) => (
                <View key={idx} style={styles.weekCell}>
                  <Text style={styles.weekText}>{w}</Text>
                </View>
              ))}
            </View>

            {/* Day Grid */}
            <View style={styles.grid}>
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <View key={`empty-${idx}`} style={styles.dayCellSlot} />;
                }

                const { day, dateStr } = cell;
                const isDisabled = Boolean(minDate && dateStr < minDate);
                const isSelected = dateStr === draftDate;
                const isToday = dateStr === todayStr;
                const isInSpan =
                  Boolean(cycleEndStr) &&
                  dateStr > draftDate &&
                  dateStr <= cycleEndStr!;

                return (
                  <View key={dateStr} style={styles.dayCellSlot}>
                    <Pressable
                      disabled={isDisabled}
                      onPress={() => setDraftDate(dateStr)}
                      style={({ pressed }) => [
                        styles.dayCircle,
                        isInSpan ? styles.dayCircleInSpan : null,
                        isToday && !isSelected ? styles.dayCircleToday : null,
                        isSelected ? styles.dayCircleSelected : null,
                        isDisabled ? styles.dayCircleDisabled : null,
                        pressed && !isDisabled ? { opacity: 0.8 } : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          isInSpan ? styles.dayTextInSpan : null,
                          isToday && !isSelected ? styles.dayTextToday : null,
                          isSelected ? styles.dayTextSelected : null,
                        ]}
                      >
                        {day}
                      </Text>
                      {isToday && !isSelected ? <View style={styles.todayDot} /> : null}
                    </Pressable>
                  </View>
                );
              })}
            </View>

            {highlightDays ? (
              <View style={styles.spanLegend}>
                <View style={styles.spanDot} />
                <Text style={styles.spanLegendText}>
                  Highlighted dates show your {highlightDays}-day cycle (Day 1 ={' '}
                  {formatDisplayDate(draftDate)})
                </Text>
              </View>
            ) : null}

            {/* Footer CTA Row */}
            <View style={styles.footerRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.cancelBtn,
                  pressed ? { opacity: 0.8 } : null,
                ]}
                onPress={onClose}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.confirmBtn,
                  pressed ? { opacity: 0.9 } : null,
                ]}
                onPress={() => onConfirm(draftDate)}
              >
                <Text style={styles.confirmBtnText}>Confirm Date</Text>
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
  headerDate: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  cycleSpanText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.lime,
    marginTop: 4,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  quickPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.forestMid,
  },
  quickPillActive: {
    backgroundColor: theme.colors.lime,
  },
  quickPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.85)',
  },
  quickPillTextActive: {
    color: theme.colors.forest,
  },
  body: {
    padding: 18,
  },
  monthBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  navCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.text,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: theme.colors.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellSlot: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  dayCircleInSpan: {
    backgroundColor: theme.colors.limeSoft,
  },
  dayCircleToday: {
    borderWidth: 1.5,
    borderColor: theme.colors.forest,
  },
  dayCircleSelected: {
    backgroundColor: theme.colors.forest,
  },
  dayCircleDisabled: {
    opacity: 0.28,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text,
  },
  dayTextInSpan: {
    color: theme.colors.forest,
    fontWeight: '700',
  },
  dayTextToday: {
    color: theme.colors.forest,
    fontWeight: '800',
  },
  dayTextSelected: {
    color: theme.colors.lime,
    fontWeight: '800',
  },
  todayDot: {
    position: 'absolute',
    bottom: 4,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.lime,
  },
  spanLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 12,
  },
  spanDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.lime,
    borderWidth: 1,
    borderColor: theme.colors.forest,
  },
  spanLegendText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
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
