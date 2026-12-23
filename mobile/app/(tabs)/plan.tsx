import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { WeekDateStrip } from '@/components/meals/WeekDateStrip';
import { Card } from '@/components/ui/Card';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { shiftDay, weekStart } from '@/lib/growth';
import { habitDayLog } from '@/lib/habits';
import { localDateKey } from '@/lib/meals/dates';
import { loggedMealForEntry } from '@/lib/meals/planPresentation';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { workHoursOn } from '@/lib/trackerPreferences';
import { useProductionStore } from '@/stores/useProductionStore';

const mealWindows = [
  { label: 'Morning', slots: ['breakfast'] },
  { label: 'Afternoon', slots: ['lunch'] },
  { label: 'Evening', slots: ['dinner', 'snack'] },
];

export default function PlanScreen() {
  const router = useRouter();
  const today = localDateKey(new Date());
  const [date, selectDate] = useState(today);
  const [weekView, setWeekView] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const user = useMealsStore(activeMealsUser);
  const meals = user?.meals ?? [];
  const entries = user?.plans.flatMap((plan) => plan.entries) ?? [];
  const scheduled = entries.filter((entry) => entry.localDate === date);
  const habits = useProductionStore((state) => state.habits);
  const tasks = useProductionStore((state) => state.dailyTasks).filter((task) => task.dueDate === date);
  const toggleTask = useProductionStore((state) => state.toggleDailyTask);
  const workoutPlans = useProductionStore((state) => state.workoutPlans);
  const workoutLogs = useProductionStore((state) => state.workoutLogs);
  const parsedDate = new Date(date + 'T12:00:00');
  const workSchedule = useTrackerPreferences((state) => state.values.work);
  const work = workHoursOn(workSchedule, date);
  const previousShift = workHoursOn(workSchedule, localDateKey(shiftDay(parsedDate, -1)));
  const carryover = previousShift && previousShift.end < previousShift.start ? previousShift.end : null;
  const monday = weekStart(parsedDate);
  const habitSummary = habitDayLog(habits, date);
  const workout = date === today ? workoutPlans[0] : undefined;
  const workoutIndex = workout?.scheduledWeekdays?.indexOf(parsedDate.getDay()) ?? -1;
  const session = workout?.sessions?.[workoutIndex];
  const hasWorkout = workoutLogs.some((entry) => entry.workoutDate === date);

  return (
    <WorkspaceScreen title="Plan" description={parsedDate.toLocaleDateString(undefined, { dateStyle: 'full' })}>
      <View style={styles.actions}>
        <GoalButton label="Previous week" onPress={() => selectDate(localDateKey(shiftDay(parsedDate, -7)))} />
        <GoalButton label={weekView ? 'Day' : 'Week'} onPress={() => setWeekView(!weekView)} />
        <GoalButton label="Next week" onPress={() => selectDate(localDateKey(shiftDay(parsedDate, 7)))} />
      </View>
      <WeekDateStrip date={date} onChange={(key) => { selectDate(key); setWeekView(false); }} />
      {weekView ? Array.from({ length: 7 }, (_, index) => {
        const day = shiftDay(monday, index);
        const key = localDateKey(day);
        const planned = entries.filter((entry) => entry.localDate === key);
        const done = planned.filter((entry) => loggedMealForEntry(entry, meals)).length;
        return <QuickActionTile key={key} icon="calendar"
          label={day.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric' })}
          detail={planned.length ? done + ' of ' + planned.length + ' planned meals logged' : 'No meals planned'}
          onPress={() => { selectDate(key); setWeekView(false); }} />;
      }) : (
        <>
          {workSchedule ? (
            <QuickActionTile icon="clock" label="Work hours"
              detail={[carryover ? 'Previous shift until ' + carryover : null,
                work ? work.start + '–' + work.end + (work.end < work.start ? ' next day' : '') : work === null ? 'Off' : 'Hours unassigned']
                .filter(Boolean).join(' · ')}
              onPress={() => router.push({ pathname: '/tracker-preferences', params: { section: 'work', date } })} />
          ) : null}
          {mealWindows.map(({ label, slots }) => {
            const items = scheduled.filter((entry) => slots.includes(entry.mealType));
            if (!items.length) return null;
            const expanded = !closed.includes(label);
            return (
              <Card key={label} style={styles.stack}>
                <GoalButton label={label} onPress={() => setClosed(expanded ? [...closed, label] : closed.filter((name) => name !== label))} />
                {expanded ? items.map((entry) => {
                  const logged = loggedMealForEntry(entry, meals);
                  return <QuickActionTile key={entry.id} icon={logged ? 'check' : 'meals'} label={logged?.name ?? entry.name}
                    detail={logged ? 'Logged · ' + Math.round(logged.nutrition.calories) + ' kcal' : entry.mealType + ' · Review portion'}
                    onPress={() => logged
                      ? router.push({ pathname: '/history', params: { date: logged.localDate } })
                      : router.push({ pathname: '/meals/recipe', params: { id: entry.recipeId ?? 'missing', entryId: entry.id } })} />;
                }) : null}
              </Card>
            );
          })}
          {!scheduled.length ? <QuickActionTile icon="meals" label="Meal plan" detail="No meals scheduled for this day"
            onPress={() => router.navigate({ pathname: '/(tabs)/meals', params: { mode: 'plan', selectedDate: date } })} /> : null}
          {session || hasWorkout ? <QuickActionTile icon="health" label={session?.title ?? 'Workout'} detail={hasWorkout ? 'Workout logged' : 'View workout'}
            onPress={() => router.navigate('/(tabs)/health')} /> : null}
          {habitSummary.total ? <QuickActionTile icon="check" label="Habits"
            detail={habitSummary.completed + ' of ' + habitSummary.total + ' done'}
            onPress={() => router.push('/habits')} /> : null}
          {tasks.length ? (
            <Card style={styles.stack}>
              <Text accessibilityRole="header" style={[type.titleMd, styles.title]}>To-dos</Text>
              {tasks.map((task) => <QuickActionTile key={task.id} icon={task.completedOn ? 'check' : 'calendar'}
                label={task.title} detail={task.completedOn ? 'Done' : ['Mark done', task.reminderTime].filter(Boolean).join(' · ')}
                onPress={() => toggleTask(task.id, today)} />)}
            </Card>
          ) : null}
          {!scheduled.length && !session && !hasWorkout && !habitSummary.total && !tasks.length
            ? <Text style={[type.bodySm, styles.muted]}>Your schedule is clear.</Text> : null}
        </>
      )}
    </WorkspaceScreen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.xs },
  stack: { gap: spacing.sm },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
});
