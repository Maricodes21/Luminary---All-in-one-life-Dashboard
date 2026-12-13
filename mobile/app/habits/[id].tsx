import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { HabitTimeField } from '@/components/habits/HabitTimeField';
import { Card } from '@/components/ui/Card';
import { Icon, type IconName } from '@/components/ui/Icon';
import { confirmDestructiveAction } from '@/lib/forms/confirmDestructiveAction';
import { DEFAULT_HABIT_SCHEDULE, isHabitActiveOn, isHabitDueOn, isHabitSkippedOn, localDateFromKey, localDateKey, nextLocalDate, shiftLocalDate } from '@/lib/habits';
import { useProductionStore, type Habit, type HabitSchedule } from '@/stores/useProductionStore';

const historyLength = 14;
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const habit = useProductionStore((state) => state.habits.find((item) => item.id === id));
  const updateHabit = useProductionStore((state) => state.updateHabitDetails);
  const toggleSkip = useProductionStore((state) => state.toggleHabitSkip);
  const endHabit = useProductionStore((state) => state.endHabit);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [timeWindow, setTimeWindow] = useState<HabitSchedule['timeWindow']>('anytime');
  const today = localDateKey(new Date());
  const tomorrow = nextLocalDate(today);

  if (!habit) {
    return (
      <View style={[styles.root, styles.content, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.dismissTo('/habits')} style={styles.back} accessibilityRole="button" accessibilityLabel="Back to Habits">
          <Icon name="back" />
        </Pressable>
        <Text style={[type.bodyMd, styles.muted]}>This habit is no longer available.</Text>
      </View>
    );
  }

  const habitId = habit.id;
  const schedule = habit.schedule ?? DEFAULT_HABIT_SCHEDULE;
  const canManage = isHabitActiveOn(habit, tomorrow);
  const canRemove = canManage || isHabitActiveOn(habit, today);
  const canSkipTomorrow = isHabitDueOn(habit, tomorrow);
  const skippedTomorrow = isHabitSkippedOn(habit, tomorrow);

  function save() {
    const trimmed = name.trim();
    if (!trimmed) return;
    updateHabit(habitId, { name: trimmed, schedule: { ...schedule, timeWindow } });
    setEditing(false);
  }

  function remove() {
    confirmDestructiveAction(
      'Remove this habit?',
      'This removes the habit from today and future days. Your check-off history stays saved.',
      'Remove habit',
      () => {
        endHabit(habitId, localDateKey(new Date()));
        router.dismissTo('/habits');
      },
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing['2xl'] }]}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={() => router.dismissTo('/habits')} style={styles.back} accessibilityRole="button" accessibilityLabel="Back to Habits">
        <Icon name="back" />
      </Pressable>

      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[type.displaySm, styles.title]}>{habit.name}</Text>
      </View>

      {editing ? (
        <Card variant="featured" style={styles.section}>
          <Text accessibilityRole="header" style={[type.headlineMd, styles.title]}>Edit habit</Text>
          <View style={styles.heading}>
            <Text style={[type.bodySm, styles.muted]}>Habit name</Text>
            <TextInput value={name} onChangeText={setName} style={[type.bodyMd, styles.input]} accessibilityLabel="Habit name" returnKeyType="done" onSubmitEditing={save} />
          </View>
          <HabitTimeField value={timeWindow} onChange={setTimeWindow} />
          <View style={styles.editorButtons}>
            <Pressable onPress={() => setEditing(false)} style={styles.cancelButton} accessibilityRole="button">
              <Text style={[type.titleMd, styles.title]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={save}
              disabled={!name.trim()}
              style={[styles.saveButton, !name.trim() && styles.disabled]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !name.trim() }}
            >
              <Text style={[type.titleMd, styles.onPrimary]}>Save changes</Text>
            </Pressable>
          </View>
        </Card>
      ) : null}

      <HabitHistory habit={habit} today={today} />

      {canRemove && !editing ? (
        <Card style={styles.actions}>
          <Text accessibilityRole="header" style={[type.headlineMd, styles.title]}>Actions</Text>
          {canManage ? <HabitAction icon="edit" label="Edit" onPress={() => {
            setName(habit.name);
            setTimeWindow(schedule.timeWindow);
            setEditing(true);
          }} /> : null}
          {canSkipTomorrow ? (
            <HabitAction
              icon={skippedTomorrow ? 'undo' : 'calendar'}
              label={skippedTomorrow ? 'Restore tomorrow' : 'Skip tomorrow'}
              onPress={() => toggleSkip(habitId, tomorrow)}
            />
          ) : null}
          {canManage ? <HabitAction
            icon="swap"
            label="Replace from tomorrow"
            onPress={() => router.push({ pathname: '/habits/new', params: { replaceId: habitId, effectiveDate: tomorrow } })}
          /> : null}
          <HabitAction icon="trash" label="Remove habit" onPress={remove} destructive />
        </Card>
      ) : null}
    </ScrollView>
  );
}

function HabitHistory({ habit, today }: { habit: Habit; today: string }) {
  const days = Array.from({ length: historyLength }, (_, index) => {
    const key = shiftLocalDate(today, index - historyLength + 1);
    const skipped = isHabitSkippedOn(habit, key);
    const done = !skipped && habit.completedOn.includes(key);
    return { key, date: localDateFromKey(key), skipped, done };
  });
  const completed = days.filter(({ done }) => done).length;
  return (
    <Card style={styles.section}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[type.headlineMd, styles.title]}>Last {historyLength} days</Text>
        <Text style={[type.bodyMd, styles.muted]}>{completed} {completed === 1 ? 'day' : 'days'} done</Text>
      </View>
      {[days.slice(0, 7), days.slice(7)].map((week) => (
        <View key={week[0].key} style={styles.historyRow}>
          {week.map(({ key, date, done, skipped }) => (
            <View
              key={key}
              accessible
              accessibilityLabel={`${fullDate.format(date)}, ${done ? 'done' : skipped ? 'skipped' : 'no record'}`}
              style={styles.historyDay}
            >
              <View style={[styles.historyDot, done && styles.historyDone, skipped && styles.historySkipped]}>
                {done ? <Icon name="check" size={spacing.md} color={palette.onPrimary} /> : null}
                {skipped ? <Text style={[type.titleMd, styles.muted]}>–</Text> : null}
              </View>
              <Text style={[type.bodySm, styles.muted]}>{date.getDate()}</Text>
            </View>
          ))}
        </View>
      ))}
      {days.some(({ skipped }) => skipped) ? <Text style={[type.bodySm, styles.muted]}>– Skipped</Text> : null}
    </Card>
  );
}

function HabitAction({ icon, label, onPress, destructive = false }: { icon: IconName; label: string; onPress: () => void; destructive?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.action} accessibilityRole="button">
      <Icon name={icon} size={spacing.md} color={destructive ? palette.error : palette.primary} />
      <Text style={[type.titleMd, destructive ? styles.error : styles.title]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  back: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHigh },
  heading: { gap: spacing.xs },
  section: { gap: spacing.md },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
  onPrimary: { color: palette.onPrimary },
  input: { minHeight: spacing['2xl'], borderRadius: radii.md, backgroundColor: palette.surfaceContainerHighest, color: palette.onSurface, paddingHorizontal: spacing.md },
  editorButtons: { flexDirection: 'row', gap: spacing.sm },
  cancelButton: { minHeight: spacing['2xl'], flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, backgroundColor: palette.surfaceContainerHighest },
  saveButton: { minHeight: spacing['2xl'], flex: 2, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, backgroundColor: palette.primary },
  disabled: { opacity: 0.42 },
  historyRow: { flexDirection: 'row' },
  historyDay: { flex: 1, alignItems: 'center', gap: spacing.xs },
  historyDot: { width: spacing.lg, height: spacing.lg, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHighest },
  historyDone: { backgroundColor: palette.primary },
  historySkipped: { backgroundColor: palette.surfaceBright },
  actions: { gap: spacing.xs },
  action: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  error: { color: palette.error },
});
