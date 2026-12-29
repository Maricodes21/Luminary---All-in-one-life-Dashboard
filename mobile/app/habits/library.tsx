import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { usualWorkdays } from '@/lib/dayWindows';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { habitCategories, habitPresets, type HabitCategory } from '@/lib/habitPresets';
import { DEFAULT_HABIT_SCHEDULE, isHabitActiveOn, localDateKey } from '@/lib/habits';
import { useProductionStore, type Habit } from '@/stores/useProductionStore';

export default function HabitLibrary() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<HabitCategory>('Morning');
  const habits = useProductionStore((state) => state.habits);
  const addHabit = useProductionStore((state) => state.addHabit);
  const today = localDateKey(new Date());
  const group = habitPresets[category];
  const workdays = usualWorkdays(useTrackerPreferences((s) => s.values.work));
  const needsWorkHours = category === 'Work' && !workdays.length;

  function add(name: string) {
    if (isAdded(useProductionStore.getState().habits, name, today)) return;
    const schedule = { ...DEFAULT_HABIT_SCHEDULE, timeWindow: group.timeWindow };
    if (category === 'Work') {
      schedule.days = workdays;
      schedule.weeklyTarget = workdays.length;
    }
    addHabit(name, { category, schedule });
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
        <Text accessibilityRole="header" style={[type.displaySm, styles.title]}>Add habit</Text>
      </View>

      <Pressable onPress={() => router.push({ pathname: '/habits/new', params: { windowId: group.timeWindow } })} style={styles.custom} accessibilityRole="button">
        <Icon name="edit" size={spacing.md} color={palette.primary} />
        <Text style={[type.titleMd, styles.accent]}>Add your own</Text>
      </Pressable>

      <View style={styles.categories}>
        {habitCategories.map((item) => (
          <Chip key={item} label={item} selected={item === category} onPress={() => setCategory(item)} style={styles.category} />
        ))}
      </View>

      {needsWorkHours && (
        <Pressable accessibilityRole="button" style={styles.custom} onPress={() => router.push('/tracker-preferences?section=work')}>
          <Icon name="clock" color={palette.primary} />
          <Text style={[type.titleMd, styles.accent]}>Set work hours to add work habits</Text>
        </Pressable>
      )}
      <View style={styles.list}>
        {group.names.map((name) => {
          const added = isAdded(habits, name, today);
          return (
            <Pressable
              key={name}
              onPress={() => add(name)}
              disabled={added || needsWorkHours}
              style={styles.suggestion}
              accessibilityRole="button"
              accessibilityLabel={added ? `${name}, added` : `Add ${name}`}
              accessibilityState={{ disabled: added || needsWorkHours }}
            >
              <Icon name={group.icon} color={palette.primary} size={spacing.md} />
              <Text style={[type.titleMd, styles.suggestionName, added || needsWorkHours ? styles.muted : styles.title]}>{name}</Text>
              <View style={[styles.suggestionAction, added && styles.suggestionAdded]}>
                <Icon name={added ? 'check' : 'plus'} size={spacing.md} color={added ? palette.onSurfaceVariant : palette.primary} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

function isAdded(habits: Habit[], name: string, today: string) {
  return habits.some((habit) => {
    const start = habit.activeFrom && habit.activeFrom > today ? habit.activeFrom : today;
    return habit.name.trim().toLowerCase() === name.toLowerCase() && isHabitActiveOn(habit, start);
  });
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconButton: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHigh },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
  accent: { color: palette.primary },
  custom: { minHeight: spacing['2xl'], paddingHorizontal: spacing.md, borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: palette.surfaceContainerHigh },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  category: { minHeight: 44, justifyContent: 'center' },
  list: { gap: spacing.sm },
  suggestion: { minHeight: spacing['3xl'], borderRadius: radii.lg, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: palette.surfaceContainer },
  suggestionName: { flex: 1 },
  suggestionAction: { width: spacing.xl, height: spacing.xl, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHighest },
  suggestionAdded: { backgroundColor: palette.surfaceContainerLow },
});
