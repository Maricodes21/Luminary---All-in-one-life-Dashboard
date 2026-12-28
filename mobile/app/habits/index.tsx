import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Icon } from '@/components/ui/Icon';

import { habitDayLog, habitWeekDates, localDateFromKey, localDateKey, shiftLocalDate } from '@/lib/habits';
import { assignedWindow, windowGroups, windowTime, windowAt } from '@/lib/dayWindows';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useLocalClock } from '@/components/ui/DayArc';
import { useGrowth } from '@/hooks/useGrowth';
import { useGrowthStore } from '@/stores/useGrowthStore';
import { useProductionStore } from '@/stores/useProductionStore';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

export default function HabitsHub() {
  const router = useRouter();
  const [menu, setMenu] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const [{ today, selectedDate }, setCalendar] = useState(() => {
    const day = localDateKey(new Date());
    return { today: day, selectedDate: day };
  });
  const allHabits = useProductionStore((state) => state.habits);
  const toggleCompletion = useProductionStore((state) => state.toggleHabitCompletion);
  const toggleSkip = useProductionStore((state) => state.toggleHabitSkip);

  useFocusEffect(useCallback(() => {
    const localToday = localDateKey(new Date());
    setCalendar((prev) => prev.today === localToday ? prev : { today: localToday, selectedDate: localToday });
  }, []));

  const dates = habitWeekDates(selectedDate);
  const currentWeek = localDateKey(dates[6]) >= today;
  const { entries, completed, total } = habitDayLog(allHabits, selectedDate, { includeInactiveRecords: selectedDate < today });
  const { progress } = useGrowth();
  const checkToday = useGrowthStore((state) => state.checkToday);
  const manual = selectedDate === today ? progress.filter(({ plan }) => plan.source === 'manual' && !plan.habitId && !plan.paused && plan.action) : [];
  const checkedManual = manual.filter(({ completed }) => completed.includes(today)).length;
  const active = entries.find(({ habit }) => habit.id === menu);
  const schedule = useTrackerPreferences((state) => state.values.work);
  const groups = windowGroups(schedule, selectedDate);
  const now = useLocalClock();
  const current = selectedDate === today ? windowAt(groups, now.toTimeString().slice(0, 5)) : null;
  const selectedDay = localDateFromKey(selectedDate);

  function selectDate(date: string) {
    setCalendar((current) => date > current.today ? current : { ...current, selectedDate: date });
  }

  function changeWeek(direction: -1 | 1) {
    if (direction === 1 && currentWeek) return;
    const date = shiftLocalDate(selectedDate, 7 * direction);
    selectDate(date > today ? today : date);
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing['2xl'] }]}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/log')} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Text accessibilityRole="header" style={[type.displayMd, styles.title, { flex: 1, fontSize: 32 }]}>Habits</Text>
      <Pressable onPress={() => router.push('/habits/library')} style={styles.addButton} accessibilityRole="button">
        <Icon name="plus" size={spacing.md} color={palette.onAction} />
        <Text style={[type.titleMd, styles.title]}>Add habit</Text>
      </Pressable>
      </View>

      <View style={styles.calendar}>
        <View style={styles.weekHeader}>
          <Text style={[type.bodyLg, styles.title, styles.weekLabel, { textAlign: 'left' }]}>
            {weekday.format(selectedDay)}, {selectedDay.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}
          </Text>
          <Pressable onPress={() => router.push('/tracker-preferences?section=work&windows=1')} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={[type.bodyMd, styles.muted, { textDecorationLine: 'underline' }]}>Edit windows</Text>
          </Pressable>
        </View>
        <View style={styles.weekHeader}>
          <Pressable onPress={() => changeWeek(-1)} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Previous week">
            <Icon name="back" size={spacing.md} />
          </Pressable>
          <Text style={[type.titleMd, styles.title, styles.weekLabel]}>{shortDate.format(dates[0])} – {shortDate.format(dates[6])}</Text>
          <Pressable
            onPress={() => changeWeek(1)}
            disabled={currentWeek}
            style={[styles.iconButton, currentWeek && styles.disabled]}
            accessibilityRole="button"
            accessibilityLabel="Next week"
            accessibilityState={{ disabled: currentWeek }}
          >
            <View style={styles.rightArrow}><Icon name="back" size={spacing.md} /></View>
          </Pressable>
        </View>
        <View style={styles.dateStrip}>
          {dates.map((date) => {
            const key = localDateKey(date);
            const selected = selectedDate === key;
            const future = key > today;
            return (
              <Pressable
                key={key}
                onPress={() => selectDate(key)}
                disabled={future}
                style={[styles.dateChip, selected && styles.dateChipSelected, future && styles.disabled]}
                accessibilityRole="button"
                accessibilityLabel={key === today ? `Today, ${fullDate.format(date)}` : fullDate.format(date)}
                accessibilityState={{ selected, disabled: future }}
              >
                <Text numberOfLines={1} style={[type.bodySm, selected ? styles.title : styles.muted]}>{weekday.format(date)}</Text>
                <Text style={[type.titleMd, styles.title]}>{date.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Text accessibilityLiveRegion="polite" style={[type.bodyMd, styles.muted]}>
        {selectedDate === today ? 'Today' : shortDate.format(selectedDay)} · {completed + checkedManual} of {total + manual.length} done
      </Text>
      <View style={styles.list}>
          {groups.map((item) => {
            const { id: key, name, icon } = item;
            const group = entries.filter(({ habit }) => assignedWindow(groups, habit.schedule?.timeWindow) === key);
            if (!group.length && key === 'anytime') return null;
            return <View key={key} style={[styles.group, key === current && key !== 'anytime' && styles.work]}>
              <View style={styles.groupHeading}><Icon name={icon} size={26} />
                <View style={{ flex: 1 }}><Text accessibilityRole="header" style={[type.headlineLg, styles.title]}>{name}</Text>
                {item.start ? <Text style={[type.bodySm, styles.muted]}>{windowTime(item)}</Text> : null}</View></View>
              {group.map(({ habit, done, skipped }) => (
                <View key={habit.id} style={styles.habitRow}>
                  <Pressable onPress={() => toggleCompletion(habit.id, selectedDate)} disabled={skipped}
                    style={[styles.check, skipped && styles.disabled]} accessibilityRole="checkbox"
                    accessibilityState={{ checked: done, disabled: skipped }}
                    accessibilityLabel={`Mark ${habit.name} ${done ? 'incomplete' : 'done'}`}>
                    <View style={[styles.circle, done && styles.checkDone]}>
                      {done ? <Icon name="check" size={16} color={palette.onPrimary} /> : null}
                    </View>
                  </Pressable>
                  <Pressable onPress={() => router.push(`/habits/${habit.id}`)} style={styles.habitBody} accessibilityRole="button">
                    <Text style={[type.titleLg, styles.title]}>{habit.name}</Text>
                    {skipped ? <Text style={[type.bodySm, styles.muted]}>Skipped</Text> : null}
                  </Pressable>
                  <Pressable onPress={() => setMenu(habit.id)} style={styles.check} accessibilityRole="button" accessibilityLabel={'Options for ' + habit.name}>
                    <Text style={[type.titleLg, styles.title]}>•••</Text>
                  </Pressable>
                </View>
              ))}
            </View>;
          })}
          {manual.length ? <View style={styles.group}>
            <Text accessibilityRole="header" style={[type.headlineLg, styles.title]}>Growth goals</Text>
            {manual.map(({ goal, plan, completed }) => {
              const done = completed.includes(today);
              return <Pressable key={goal.id} style={styles.habitRow} accessibilityRole="checkbox"
                accessibilityState={{ checked: done }} onPress={() => checkToday(goal.id, !done)}>
                <View style={styles.check}><View style={[styles.circle, done && styles.checkDone]}>
                  {done && <Icon name="check" size={16} color={palette.onPrimary} />}
                </View></View>
                <Text style={[type.titleLg, { flex: 1 }, styles.title]}>{plan.action}</Text>
              </Pressable>;
            })}
          </View> : null}
        </View>
      {!total && !manual.length && selectedDate < today && <Text style={[type.bodyMd, styles.muted]}>No habits scheduled for this day.</Text>}

      <Pressable onPress={() => router.push('/(tabs)/growth')} style={styles.growth} accessibilityRole="button">
        <Icon name="trend" size={26} />
        <View style={styles.habitBody}>
          <Text style={[type.titleLg, styles.title]}>Habit consistency in Growth</Text>
          <Text style={[type.bodyMd, styles.muted]}>Week & month</Text>
        </View>
        <View style={styles.rightArrow}><Icon name="back" size={18} /></View>
      </Pressable>
      <ActionSheet visible={!!active} title={active?.habit.name ?? 'Habit'} onClose={() => setMenu(null)}>
        {active ? <>
          <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => {
            setMenu(null); router.push(`/habits/${active.habit.id}`);
          }}><Text style={[type.titleLg, styles.title]}>View & edit habit</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => {
            toggleSkip(active.habit.id, selectedDate); setMenu(null);
          }}><Text style={[type.titleLg, styles.title]}>{active.skipped ? 'Restore' : 'Skip day'}</Text></Pressable>
        </> : null}
      </ActionSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconButton: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
  accent: { color: palette.primary },
  rightArrow: { transform: [{ rotate: '180deg' }] },
  disabled: { opacity: 0.42 },
  calendar: { gap: 3 },
  weekHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  weekLabel: { flex: 1, textAlign: 'center' },
  dateStrip: { flexDirection: 'row', gap: spacing.xs },
  dateChip: { flex: 1, minHeight: spacing['3xl'], borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  dateChipSelected: { backgroundColor: palette.surfaceContainer },
  list: { gap: 8 },
  group: { paddingVertical: 10, borderTopWidth: 1, borderColor: palette.outlineVariant },
  work: { backgroundColor: palette.surfaceContainer, paddingHorizontal: 10, marginHorizontal: -8, borderRadius: 16, borderTopWidth: 0 },
  groupHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingLeft: 8 },
  habitRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 23, height: 23, borderRadius: radii.pill, borderColor: palette.primary, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: palette.primary },
  habitBody: { flex: 1, minHeight: 44, justifyContent: 'center', gap: spacing.xs },
  menuItem: { minHeight: 52, justifyContent: 'center' },
  growth: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: palette.surfaceContainer },
  addButton: { minHeight: 44, paddingHorizontal: 12, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: palette.action },
});
