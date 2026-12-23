import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { MealScreen } from '@/components/meals/MealScreen';
import { WeekDateStrip } from '@/components/meals/WeekDateStrip';
import { Card } from '@/components/ui/Card';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { confirmDestructiveAction } from '@/lib/forms/confirmDestructiveAction';
import { shiftDay } from '@/lib/growth';
import { useProductionStore } from '@/stores/useProductionStore';
import { localDateKey } from '@/lib/meals/dates';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

export default function HistoryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const today = localDateKey(new Date());
  const [date, setDate] = useState(today);
  useEffect(() => {
    if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) setDate(params.date);
  }, [params.date]);
  const user = useMealsStore(activeMealsUser);
  const remove = useMealsStore((state) => state.deleteMeal);
  const undo = useMealsStore((state) => state.undoMealDeletion);
  const diary = user?.meals ?? [];
  const tasks = useProductionStore((state) => state.dailyTasks);
  const notes = useProductionStore((state) => state.quickNotes);
  const dailyTasks = tasks.filter((item) => item.completedOn === date);
  const dailyNotes = notes.filter((item) => item.createdOn === date);
  const activity = new Set([...diary.map((meal) => meal.localDate),
    ...tasks.flatMap((item) => item.completedOn ?? []), ...notes.map((item) => item.createdOn)]);
  const records = diary.filter((meal) => meal.localDate === date)
    .sort((left, right) => right.consumedAt.localeCompare(left.consumedAt));
  const parsedDate = new Date(date + 'T12:00:00');

  return (
    <MealScreen title="History" subtitle="Activity">
      <View style={styles.actions}>
        <GoalButton label="Previous week" onPress={() => setDate(localDateKey(shiftDay(parsedDate, -7)))} />
        <GoalButton label="Today" onPress={() => setDate(today)} />
        <GoalButton label="Next week" onPress={() => setDate(localDateKey(shiftDay(parsedDate, 7)))} />
      </View>
      <WeekDateStrip date={date} onChange={setDate} activity={activity} />
      <Text accessibilityRole="header" style={[type.titleLg, styles.title]}>{parsedDate.toLocaleDateString(undefined, { dateStyle: 'full' })}</Text>
      {!records.length ? <Text style={[type.bodyMd, styles.muted]}>No meals logged for this day.</Text> : null}
      {records.map((record) => (
        <Card key={record.id} style={styles.stack}>
          <QuickActionTile icon="meals" label={record.name}
            detail={record.mealType + ' · ' + Math.round(record.nutrition.calories) + ' kcal' + (record.planEntryId ? ' · From your plan' : '')}
            onPress={() => router.push({ pathname: record.components?.length ? '/meals/manual-parts' : '/meals/manual', params: { id: record.id } })} />
          <GoalButton label={record.planEntryId ? 'Undo planned log' : 'Remove meal'} onPress={() =>
            confirmDestructiveAction('Remove this meal?', record.name + ' will be removed from your diary.', 'Remove meal', () => remove(record.id))} />
        </Card>
      ))}
      {dailyTasks.map((task) => (
        <QuickActionTile key={task.id} icon="check" label={task.title} detail="Task completed"
          onPress={() => router.push({ pathname: '/tasks-notes', params: { taskId: task.id } })} />
      ))}
      {dailyNotes.map((note) => (
        <QuickActionTile key={note.id} icon="journal" label={note.title || 'Quick note'} detail="Note"
          onPress={() => router.push({ pathname: '/tasks-notes', params: { noteId: note.id } })} />
      ))}
      {user?.undo?.kind === 'meal' && user.undo.record.localDate === date ? (
        <GoalButton label="Restore removed meal" onPress={undo} />
      ) : null}
    </MealScreen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  stack: { gap: spacing.xs },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
});
