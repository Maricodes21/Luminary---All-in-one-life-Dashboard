import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { getHabitIconName } from '@/lib/habitIcons';
import { habitDayLog, habitWeekDates, localDateFromKey, localDateKey, shiftLocalDate } from '@/lib/habits';
import { useProductionStore } from '@/stores/useProductionStore';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

export default function HabitsHub() {
  const router = useRouter();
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
    setCalendar({ today: localToday, selectedDate: localToday });
  }, []));

  const dates = habitWeekDates(selectedDate);
  const currentWeek = localDateKey(dates[6]) >= today;
  const { entries, completed, total } = habitDayLog(allHabits, selectedDate, { includeInactiveRecords: selectedDate < today });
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
        <Pressable onPress={() => router.back()} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="back" />
        </Pressable>
        <Text accessibilityRole="header" style={[type.displaySm, styles.title]}>Habits</Text>
      </View>

      <View style={styles.calendar}>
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
                <Text numberOfLines={1} style={[type.bodySm, selected ? styles.onPrimary : styles.muted]}>{weekday.format(date)}</Text>
                <Text style={[type.titleMd, selected ? styles.onPrimary : styles.title]}>{date.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.dayHeading}>
        <Text style={[type.bodyMd, styles.muted]}>{selectedDate === today ? 'Today' : `${weekday.format(selectedDay)}, ${shortDate.format(selectedDay)}`}</Text>
        <Text accessibilityLiveRegion="polite" style={[type.headlineLg, styles.title]}>
          {completed} of {total} {total === 1 ? 'habit' : 'habits'} done
        </Text>
      </View>

      {entries.length ? (
        <View style={styles.list}>
          {entries.map(({ habit, done, skipped }) => (
              <Card key={habit.id} style={styles.habitRow} padding="sm">
                <Pressable
                  onPress={() => toggleCompletion(habit.id, selectedDate)}
                  disabled={skipped}
                  style={[styles.check, done && styles.checkDone, skipped && styles.disabled]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: done, disabled: skipped }}
                  accessibilityLabel={`Mark ${habit.name} ${done ? 'incomplete' : 'done'}`}
                >
                  <Icon name={done ? 'check' : getHabitIconName(habit.name)} size={spacing.md} color={done ? palette.onPrimary : palette.primary} />
                </Pressable>
                <Pressable onPress={() => router.push(`/habits/${habit.id}`)} style={styles.habitBody} accessibilityRole="button">
                  <Text style={[type.titleMd, done ? styles.muted : styles.title]}>{habit.name}</Text>
                  {skipped ? <Text style={[type.bodySm, styles.muted]}>Skipped</Text> : null}
                </Pressable>
                <Pressable
                  onPress={() => toggleSkip(habit.id, selectedDate)}
                  style={styles.skipButton}
                  accessibilityRole="button"
                  accessibilityLabel={`${skipped ? 'Restore' : 'Skip'} ${habit.name} for this day`}
                >
                  <Text style={[type.bodySm, skipped ? styles.accent : styles.muted]}>{skipped ? 'Restore' : 'Skip day'}</Text>
                </Pressable>
              </Card>
          ))}
        </View>
      ) : <Text style={[type.bodyMd, styles.muted]}>No habits scheduled for this day.</Text>}

      <Pressable onPress={() => router.push('/habits/library')} style={styles.addButton} accessibilityRole="button">
        <Icon name="plus" size={spacing.md} color={palette.onPrimary} />
        <Text style={[type.titleMd, styles.onPrimary]}>Add habit</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconButton: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHigh },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
  accent: { color: palette.primary },
  onPrimary: { color: palette.onPrimary },
  rightArrow: { transform: [{ rotate: '180deg' }] },
  disabled: { opacity: 0.42 },
  calendar: { gap: spacing.sm },
  weekHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  weekLabel: { flex: 1, textAlign: 'center' },
  dateStrip: { flexDirection: 'row', gap: spacing.xs },
  dateChip: { flex: 1, minHeight: spacing['3xl'], borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainer },
  dateChipSelected: { backgroundColor: palette.primary },
  dayHeading: { gap: spacing.xs, marginTop: spacing.sm },
  list: { gap: spacing.sm },
  habitRow: { minHeight: spacing['3xl'], flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  check: { width: 44, height: 44, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHighest },
  checkDone: { backgroundColor: palette.primary },
  habitBody: { flex: 1, minHeight: 44, justifyContent: 'center', gap: spacing.xs },
  skipButton: { minHeight: 44, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm, backgroundColor: palette.surfaceContainerHigh },
  addButton: { minHeight: spacing['2xl'], borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: palette.primary },
});
