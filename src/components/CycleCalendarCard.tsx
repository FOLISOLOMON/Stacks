import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  addDays,
  formatCurrency,
  formatDisplayDate,
  toDateString,
  type Cycle,
  type CycleDayState,
} from '../domain';
import { hapticSelection } from '../haptics';
import { theme } from '../theme';
import { AnimatedProgressBar } from './AnimatedProgressBar';

interface CycleCalendarCardProps {
  cycle: Cycle;
  daysState: CycleDayState[];
  currentDayNumber: number | null;
  completedPct: number;
}

interface CalendarCell {
  day: number;
  dateStr: string;
  inCurrentMonth: boolean;
  cycleDay: CycleDayState | null;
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

export function CycleCalendarCard({
  cycle,
  daysState,
  currentDayNumber,
  completedPct,
}: CycleCalendarCardProps) {
  const todayStr = toDateString();

  // Map each YYYY-MM-DD in the cycle to its CycleDayState
  const dateToCycleDay = useMemo(() => {
    const map = new Map<string, CycleDayState>();
    for (const d of daysState) {
      const dateStr = addDays(
        cycle.start_date,
        d.dayNumber - 1 + cycle.day_offset_pauses
      );
      map.set(dateStr, d);
    }
    return map;
  }, [cycle.start_date, cycle.day_offset_pauses, daysState]);

  const cycleEndDateStr = useMemo(
    () =>
      addDays(
        cycle.start_date,
        Math.max(0, cycle.duration_days - 1) + cycle.day_offset_pauses
      ),
    [cycle.start_date, cycle.duration_days, cycle.day_offset_pauses]
  );

  // Determine initial month: today's month if within cycle range, else cycle start month
  const initialRefDate =
    todayStr >= cycle.start_date && todayStr <= cycleEndDateStr
      ? todayStr
      : cycle.start_date;

  const [viewYear, setViewYear] = useState(() => parseYMD(initialRefDate).year);
  const [viewMonth, setViewMonth] = useState(() => parseYMD(initialRefDate).month);

  const defaultSelectedDay =
    currentDayNumber !== null &&
    currentDayNumber >= 1 &&
    currentDayNumber <= cycle.duration_days
      ? currentDayNumber
      : 1;
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(defaultSelectedDay);
  const [selectPop] = useState(() => new Animated.Value(1));
  const [barAnim] = useState(() => new Animated.Value(1));

  function handleSelectDay(dayNumber: number) {
    hapticSelection();
    setSelectedDayNumber(dayNumber);
    selectPop.setValue(0.84);
    Animated.spring(selectPop, {
      toValue: 1,
      friction: 6,
      tension: 180,
      useNativeDriver: true,
    }).start();
    barAnim.setValue(0);
    Animated.timing(barAnim, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }

  const startYM = useMemo(() => {
    const p = parseYMD(cycle.start_date);
    return p.year * 12 + (p.month - 1);
  }, [cycle.start_date]);

  const endYM = useMemo(() => {
    const p = parseYMD(cycleEndDateStr);
    return p.year * 12 + (p.month - 1);
  }, [cycleEndDateStr]);

  const currentYM = viewYear * 12 + (viewMonth - 1);
  const spansMultipleMonths = endYM > startYM;
  const canGoPrev = currentYM > startYM;
  const canGoNext = currentYM < endYM;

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
      const dateStr = toYMD(prevYear, prevMonth, d);
      cells.push({
        day: d,
        dateStr,
        inCurrentMonth: false,
        cycleDay: dateToCycleDay.get(dateStr) ?? null,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = toYMD(viewYear, viewMonth, d);
      cells.push({
        day: d,
        dateStr,
        inCurrentMonth: true,
        cycleDay: dateToCycleDay.get(dateStr) ?? null,
      });
    }

    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const dateStr = toYMD(nextYear, nextMonth, nextDay);
      cells.push({
        day: nextDay,
        dateStr,
        inCurrentMonth: false,
        cycleDay: dateToCycleDay.get(dateStr) ?? null,
      });
      nextDay++;
    }

    return cells;
  }, [viewYear, viewMonth, dateToCycleDay]);

  const selectedDayObj = useMemo(
    () => daysState.find((d) => d.dayNumber === selectedDayNumber) ?? daysState[0] ?? null,
    [daysState, selectedDayNumber]
  );

  const selectedDateStr = useMemo(() => {
    if (!selectedDayObj) return cycle.start_date;
    return addDays(
      cycle.start_date,
      selectedDayObj.dayNumber - 1 + cycle.day_offset_pauses
    );
  }, [cycle.start_date, cycle.day_offset_pauses, selectedDayObj]);

  function goPrevMonth() {
    if (!canGoPrev) return;
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (!canGoNext) return;
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <View style={[styles.card, theme.shadows.card]}>
      {/* Card Header + Progress */}
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Cycle {cycle.cycle_number} Schedule</Text>
        <Text style={styles.pctBadge}>{completedPct}%</Text>
      </View>

      <AnimatedProgressBar
        progress={completedPct}
        height={8}
        fillColor={theme.colors.lime}
        trackColor={theme.colors.surfaceMuted}
        style={{ marginBottom: 14 }}
      />

      {/* Month Switcher */}
      <View style={styles.monthBar}>
        <Text style={styles.monthTitle}>{monthTitle}</Text>
        {spansMultipleMonths ? (
          <View style={styles.navGroup}>
            <Pressable
              disabled={!canGoPrev}
              onPress={goPrevMonth}
              style={[styles.navBtn, !canGoPrev ? { opacity: 0.3 } : null]}
              hitSlop={6}
            >
              <Ionicons name="chevron-back" size={16} color={theme.colors.forest} />
            </Pressable>
            <Pressable
              disabled={!canGoNext}
              onPress={goNextMonth}
              style={[styles.navBtn, !canGoNext ? { opacity: 0.3 } : null]}
              hitSlop={6}
            >
              <Ionicons name="chevron-forward" size={16} color={theme.colors.forest} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Monday-First 7-Column Weekday Labels */}
      <View style={styles.weekRow}>
        {WEEKDAYS.map((w) => (
          <View key={w} style={styles.weekCell}>
            <Text style={styles.weekText}>{w}</Text>
          </View>
        ))}
      </View>

      {/* 7-Column Circular Date Grid */}
      <View style={styles.grid}>
        {calendarCells.map((cell) => {
          const cd = cell.cycleDay;
          const isCycleDate = cd !== null;
          const isSelected = isCycleDate && cd.dayNumber === selectedDayNumber;
          const isDone = cd?.status === 'completed';
          const isMissed = cd?.status === 'missed';
          const isTodayPending = cd?.status === 'today_pending';

          return (
            <View key={cell.dateStr} style={styles.daySlot}>
              <Animated.View
                style={isSelected ? { transform: [{ scale: selectPop }] } : undefined}
              >
                <Pressable
                  disabled={!isCycleDate}
                  onPress={() => {
                    if (!cd) return;
                    handleSelectDay(cd.dayNumber);
                    if (!cell.inCurrentMonth) {
                      const p = parseYMD(cell.dateStr);
                      setViewYear(p.year);
                      setViewMonth(p.month);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.dayCircle,
                    !isCycleDate ? styles.dayCircleOutside : null,
                    isCycleDate && cd.status === 'upcoming' ? styles.dayCircleUpcoming : null,
                    isCycleDate && isDone ? styles.dayCircleDone : null,
                    isCycleDate && isMissed ? styles.dayCircleMissed : null,
                    isCycleDate && isTodayPending && !isSelected ? styles.dayCircleToday : null,
                    isSelected ? styles.dayCircleSelected : null,
                    !cell.inCurrentMonth && isCycleDate && !isSelected ? { opacity: 0.55 } : null,
                    pressed && isCycleDate ? { opacity: 0.8 } : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      !isCycleDate ? styles.dayTextOutside : null,
                      isCycleDate && isDone && !isSelected ? styles.dayTextDone : null,
                      isCycleDate && isMissed && !isSelected ? styles.dayTextMissed : null,
                      isCycleDate && isTodayPending && !isSelected ? styles.dayTextToday : null,
                      isSelected ? styles.dayTextSelected : null,
                    ]}
                  >
                    {cell.day}
                  </Text>
                  {isDone && !isSelected ? <View style={styles.doneDot} /> : null}
                </Pressable>
              </Animated.View>
            </View>
          );
        })}
      </View>

      {/* Selected Day Info Bar */}
      {selectedDayObj ? (
        <Animated.View
          style={[
            styles.selectedBar,
            {
              opacity: barAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.55, 1],
              }),
              transform: [
                {
                  translateY: barAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [5, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.selectedTitle}>
              Day {selectedDayObj.dayNumber} · {formatDisplayDate(selectedDateStr)}
            </Text>
            <Text style={styles.selectedAmount}>
              Target: {formatCurrency(selectedDayObj.expectedPesewas)}
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              selectedDayObj.status === 'completed'
                ? { backgroundColor: theme.colors.successLight }
                : selectedDayObj.status === 'today_pending'
                ? { backgroundColor: theme.colors.limeSoft }
                : { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                selectedDayObj.status === 'completed'
                  ? { color: theme.colors.success }
                  : selectedDayObj.status === 'today_pending'
                  ? { color: theme.colors.forest }
                  : { color: theme.colors.textSecondary },
              ]}
            >
              {selectedDayObj.status === 'completed'
                ? 'Saved ✓'
                : selectedDayObj.status === 'today_pending'
                ? 'Today'
                : selectedDayObj.status === 'missed'
                ? 'Missed'
                : 'Upcoming'}
            </Text>
          </View>
        </Animated.View>
      ) : null}

      {/* Compact Legend */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#E5F7C3' }]} />
          <Text style={styles.legendLabel}>Saved</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendDot,
              { backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: theme.colors.forest },
            ]}
          />
          <Text style={styles.legendLabel}>Today</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.forest }]} />
          <Text style={styles.legendLabel}>Selected</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#E4EAE7' }]} />
          <Text style={styles.legendLabel}>Upcoming</Text>
        </View>
      </View>

      <Text style={styles.gridNote}>
        Tap any day to inspect its target. Missed days never create debt or shift future targets.
      </Text>

      <View style={styles.bottomHandle} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.25,
    color: theme.colors.text,
  },
  pctBadge: {
    fontSize: 12.5,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.forest,
    backgroundColor: theme.colors.limeSoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
  },
  progressTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radius.full,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.lime,
    borderRadius: theme.radius.full,
  },
  monthBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  monthTitle: {
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    letterSpacing: -0.2,
    color: theme.colors.text,
  },
  navGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 3,
  },
  weekText: {
    fontSize: 12.5,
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
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  dayCircleOutside: {
    backgroundColor: 'transparent',
  },
  dayCircleUpcoming: {
    backgroundColor: '#E4EAE7',
  },
  dayCircleDone: {
    backgroundColor: '#E5F7C3',
  },
  dayCircleMissed: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  dayCircleToday: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: theme.colors.forest,
  },
  dayCircleSelected: {
    backgroundColor: theme.colors.forest,
    borderWidth: 0,
  },
  dayText: {
    fontSize: 13.5,
    fontFamily: theme.fonts.medium,
    fontVariant: ['tabular-nums'],
    color: '#1F2937',
  },
  dayTextOutside: {
    color: '#D1D5DB',
    fontFamily: theme.fonts.regular,
  },
  dayTextDone: {
    color: theme.colors.forest,
    fontFamily: theme.fonts.semibold,
  },
  dayTextMissed: {
    color: '#9CA3AF',
  },
  dayTextToday: {
    color: theme.colors.forest,
    fontFamily: theme.fonts.semibold,
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontFamily: theme.fonts.semibold,
  },
  doneDot: {
    position: 'absolute',
    bottom: 4,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.success,
  },
  selectedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 12,
    gap: 10,
  },
  selectedTitle: {
    fontSize: 12,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
  },
  selectedAmount: {
    fontSize: 15,
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    color: theme.colors.text,
    marginTop: 1,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  statusPillText: {
    fontSize: 11.5,
    fontFamily: theme.fonts.medium,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  legendLabel: {
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textSecondary,
  },
  gridNote: {
    marginTop: 8,
    fontSize: 11.5,
    fontFamily: theme.fonts.regular,
    color: theme.colors.textMuted,
    lineHeight: 16,
  },
  bottomHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
    marginTop: 12,
  },
});
