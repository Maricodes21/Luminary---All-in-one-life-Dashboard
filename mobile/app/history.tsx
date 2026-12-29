import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { useHealthMetrics } from '@/hooks/useHealthMetrics';
import { useWallet } from '@/hooks/useWallet';
import { Icon } from '@/components/ui';
import { SelectField } from '@/components/onboarding/SelectField';
import { formatRand } from '@/lib/groceryBudget';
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

const filters = [
  { value: 'all', label: 'All' }, { value: 'meals', label: 'Meals' }, { value: 'workouts', label: 'Workouts' },
  { value: 'habits', label: 'Habits' }, { value: 'budget', label: 'Budget' }, { value: 'savings', label: 'Savings' }, { value: 'tasks', label: 'Tasks and Notes' },
  { value: 'mood', label: 'Mood' },
] as const;
type Filter = typeof filters[number]['value'];
type Activity = { id: string; day: string; type: Exclude<Filter, 'all' | 'meals'>; title: string; detail: string; at?: string; open: () => void };

export default function HistoryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string; filter?: string; from?: string; to?: string }>();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [periodView, setPeriodView] = useState(false);
  const today = localDateKey(new Date());
  const [date, setDate] = useState(today);
  useEffect(() => {
    if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) setDate(params.date);
    if (filters.some((item) => item.value === params.filter)) setFilter(params.filter as Filter);
    if (params.from && params.to) setPeriodView(true);
  }, [params.date, params.filter, params.from, params.to]);
  const user = useMealsStore(activeMealsUser);
  const remove = useMealsStore((state) => state.deleteMeal);
  const undo = useMealsStore((state) => state.undoMealDeletion);
  const diary = user?.meals ?? [];
  const tasks = useProductionStore((state) => state.dailyTasks);
  const notes = useProductionStore((state) => state.quickNotes);
  const habits = useProductionStore((state) => state.habits);
  const localWorkouts = useProductionStore((state) => state.workoutLogs);
  const contributions = useProductionStore((state) => state.savingContributions);
  const expenses = useProductionStore((state) => state.expenses);
  const mood = useProductionStore((state) => state.moodCheckins);
  const health = useHealthMetrics();
  const wallet = useWallet();
  const items: Activity[] = [
    ...habits.flatMap((habit) => habit.completedOn.map((day): Activity => ({
      id: 'habit:' + habit.id + ':' + day, day, title: habit.name, type: 'habits', detail: 'Habit completed',
      open: () => router.push({ pathname: '/habits/[id]', params: { id: habit.id } }),
    }))),
    ...localWorkouts.map((item): Activity => ({
      id: 'workout:' + item.id, day: item.workoutDate, title: item.title, type: 'workouts',
      detail: item.durationMinutes + ' min · Completed', open: () => router.push('/(tabs)/health'),
    })),
    ...health.workouts.filter((item) => !localWorkouts.some((local) => local.id === item.id)).map((item): Activity => ({
      id: 'workout:' + item.id, day: item.workout_date, title: item.workout_type, type: 'workouts',
      detail: (item.duration_minutes ?? 0) + ' min · Completed', open: () => router.push('/(tabs)/health'),
    })),
    ...expenses.map((item): Activity => ({
      id: 'expense:' + item.id, day: item.transactionDate, title: item.merchant, type: 'budget',
      detail: formatRand(Math.round(item.amount * 100)) + (item.note === 'Savings transfer' ? ' · Savings transfer' : ' · Expense'),
      open: () => router.push(item.note === 'Savings transfer' ? '/savings' : '/(tabs)/money'),
    })),
    ...wallet.transactions.filter((item) => !expenses.some((local) => local.id === item.id)).map((item): Activity => ({
      id: 'expense:' + item.id, day: item.transaction_date, title: item.category, type: 'budget',
      detail: formatRand(Math.round(Number(item.amount) * 100)) + ' · Expense', open: () => router.push('/(tabs)/money'),
    })),
    ...tasks.flatMap((task): Activity[] => task.completedOn ? [{
      id: 'task:' + task.id, day: task.completedOn, title: task.title, type: 'tasks', detail: 'Task completed',
      open: () => router.push({ pathname: '/tasks-notes', params: { taskId: task.id } }),
    }] : []),
    ...notes.map((note): Activity => ({
      id: 'note:' + note.id, day: note.createdOn, title: note.title || 'Quick note', type: 'tasks', detail: 'Note', at: note.updatedAt,
      open: () => router.push({ pathname: '/tasks-notes', params: { noteId: note.id } }),
    })),
    ...mood.map((item): Activity => ({
      id: 'mood:' + item.id, day: item.date, title: item.mood, type: 'mood', detail: 'Mood check-in', at: item.at,
      open: () => router.push({ pathname: '/mood', params: { id: item.id } }),
    })),
  ];
  const searchTerm = search.trim().toLowerCase();
  const matches = (day: string, title: string) => searchTerm ? title.toLowerCase().includes(searchTerm)
    : periodView && params.from && params.to ? day >= params.from && day <= params.to : day === date;
  const filteredItems = filter === 'savings' ? contributions.map((entry): Activity => ({
    id: 'savings:' + entry.id, day: entry.date, type: 'savings', title: 'Savings contribution',
    detail: formatRand(entry.amountCents), open: () => router.push('/savings'),
  })) : items.filter((item) => filter === 'all' || item.type === filter);
  const visible = filteredItems.filter((item) => matches(item.day, item.title))
    .sort((a, b) => b.day.localeCompare(a.day) || (b.at ?? '').localeCompare(a.at ?? ''));
  const eligibleMeals = filter === 'all' || filter === 'meals' ? diary : [];
  const records = eligibleMeals.filter((meal) => matches(meal.localDate, meal.name))
    .sort((left, right) => right.localDate.localeCompare(left.localDate) || right.consumedAt.localeCompare(left.consumedAt));
  const activity = new Set([...eligibleMeals.map((meal) => meal.localDate), ...filteredItems.map((item) => item.day)]);
  const parsedDate = new Date(date + 'T12:00:00');

  return (
    <MealScreen title="History" subtitle="Activity">
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week" style={styles.weekButton}
          onPress={() => { setPeriodView(false); setSearch(''); setDate(localDateKey(shiftDay(parsedDate, -7))); }}>
          <Icon name="chevron" size={18} />
        </Pressable>
        <Pressable accessibilityRole="button" style={[styles.weekButton, { flex: 1 }]}
          onPress={() => { setPeriodView(false); setSearch(''); setDate(today); }}>
          <Text style={[type.titleMd, styles.title]}>Today</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Next week" style={[styles.weekButton, { transform: [{ rotate: '180deg' }] }]}
          onPress={() => { setPeriodView(false); setSearch(''); setDate(localDateKey(shiftDay(parsedDate, 7))); }}>
          <Icon name="chevron" size={18} />
        </Pressable>
      </View>
      <WeekDateStrip date={date} onChange={(day) => { setDate(day); setPeriodView(false); setSearch(''); }} activity={activity} />
      <SelectField label="Activity filter" value={filter} options={filters} onChange={setFilter} />
      <TextInput accessibilityLabel="Search activity" value={search} onChangeText={setSearch}
        placeholder="Search activity" placeholderTextColor={palette.onSurfaceVariant} style={[type.bodyMd, styles.search]} />
      {periodView ? <GoalButton label="Show selected day" onPress={() => setPeriodView(false)} /> : null}
      <Text accessibilityRole="header" style={[type.titleLg, styles.title]}>{searchTerm ? 'Search results' : periodView ? 'Period records' : parsedDate.toLocaleDateString(undefined, { dateStyle: 'full' })}</Text>
      {!records.length && !visible.length ? <Text style={[type.bodyMd, styles.muted]}>No records found.</Text> : null}
      {records.map((record) => (
        <Card key={record.id} style={styles.stack}>
          <QuickActionTile icon="meals" label={record.name}
            detail={(searchTerm || periodView ? record.localDate + ' · ' : '') + record.mealType + ' · ' + Math.round(record.nutrition.calories) + ' kcal' + (record.planEntryId ? ' · From your plan' : '')}
            onPress={() => router.push({ pathname: record.components?.length ? '/meals/manual-parts' : '/meals/manual', params: { id: record.id } })} />
          <GoalButton label={record.planEntryId ? 'Undo planned log' : 'Remove meal'} onPress={() =>
            confirmDestructiveAction('Remove this meal?', record.name + ' will be removed from your diary.', 'Remove meal', () => remove(record.id))} />
        </Card>
      ))}
      {visible.map((item) => <QuickActionTile key={item.id}
        icon={item.type === 'workouts' ? 'health' : item.type === 'budget' || item.type === 'savings' ? 'money' : item.type === 'mood' ? 'heart' : 'check'}
        label={item.title} detail={(searchTerm || periodView ? item.day + ' · ' : '') + item.detail}
        onPress={item.open} />)}
      {user?.undo?.kind === 'meal' && user.undo.record.localDate === date ? (
        <GoalButton label="Restore removed meal" onPress={undo} />
      ) : null}
    </MealScreen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  weekButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 14, backgroundColor: palette.surfaceContainer },
  search: { minHeight: 48, borderRadius: 14, backgroundColor: palette.surfaceContainerLow, color: palette.onSurface, paddingHorizontal: spacing.md },
  stack: { gap: 10 },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
});
