import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { GrowthOverview } from '@/components/growth/GrowthOverview';
import { Icon } from '@/components/ui/Icon';
import { GoalButton } from '@/components/growth/GoalButton';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AutocompleteField } from '@/components/ui/AutocompleteField';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { useGrowth } from '@/hooks/useGrowth';
import { goalChangeDate, goalPlanOn, goalSources, shiftDay, weekStart, type Goal, type GoalPlan } from '@/lib/growth';
import { starterHabitsForGoal } from '@/lib/habitPresets';
import { DEFAULT_HABIT_SCHEDULE, habitAndReplacements, isHabitActiveOn } from '@/lib/habits';
import { localDateKey } from '@/lib/meals/dates';
import { useGrowthStore } from '@/stores/useGrowthStore';
import { useProductionStore } from '@/stores/useProductionStore';

const shortDate = (date: Date) => date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const dateLabel = (day: string) => shortDate(new Date(`${day}T12:00:00`));
const daysLabel = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

export default function GrowthScreen() {
  const router = useRouter();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [compare, setCompare] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [weeksBack, setWeeksBack] = useState(0);
  const { date, today, week, progress, habitProgress, goals, habits, pending, records } = useGrowth(edit ? 0 : weeksBack);
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const nextWeek = localDateKey(shiftDay(weekStart(date), 7));
  const selected = edit === 'new' ? 'new' : goals.find((goal) => goal.id === edit) ?? editing;
  const editorPlan = selected && selected !== 'new' ? goalPlanOn(selected, nextWeek) : undefined;
  const currentWeek = edit ? true : weeksBack === 0;
  const weekEnd = shiftDay(week, 6);
  const weekKey = localDateKey(week);
  const olderAvailable = [...records.meals].some((day) => day < weekKey) || goals.some((goal) => goal.plans.some((plan) => plan.action.trim() && plan.from < weekKey)) ||
    habits.some((habit) => (habit.activeFrom && habit.activeFrom < weekKey) || habit.completedOn.some((day) => day < weekKey));
  const activeGoals = progress.filter(({ plan }) => plan.action.trim());
  const tracked = new Map(activeGoals.filter(({ target }) => target > 0)
    .map((item) => [item.habit?.id ?? item.goal.id, item]));
  const paused = goals.filter((goal) => goalPlanOn(goal, today)?.paused);
  const upcoming = currentWeek ? goals.filter((goal) => goal.plans.some((plan) => plan.from === nextWeek)) : [];
  const reached = [...tracked.values()].filter(({ completed, target }) => completed.length >= target).length +
    habitProgress.filter(({ completed, target }) => completed >= target).length;
  const targetCount = tracked.size + habitProgress.length;

  const close = () => {
    setEditing(null);
    if (edit) router.setParams({ edit: undefined });
  };

  return (
    <WorkspaceScreen key={compare ? 'compare' : 'report'} compact title={compare ? 'Compare periods' : 'Growth'}
      masthead={compare ? <Pressable accessibilityRole="button" accessibilityLabel="Back to Growth" style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }} onPress={() => setCompare(false)}>
        <Icon name="chevron" size={20} />
      </Pressable> : null}>
      <GrowthOverview today={today} compare={compare} onCompare={() => setCompare(true)} />
      {!compare && <GoalButton label={goalsOpen ? 'Hide weekly goals' : 'Weekly goals'} onPress={() => setGoalsOpen(!goalsOpen)} />}
      {!compare && (goalsOpen || edit) ? <>
      <View style={styles.weekNav}>
        <GoalButton label="Earlier" onPress={() => setWeeksBack((back) => back + 1)} disabled={!olderAvailable} />
        <View style={styles.range}>
          <Text style={[type.titleMd, styles.title]}>{currentWeek ? 'This week' : 'Past week'}</Text>
          <Text style={[type.bodySm, styles.muted]}>{shortDate(week)} – {shortDate(weekEnd)}</Text>
        </View>
        <GoalButton label="Later" onPress={() => setWeeksBack((back) => Math.max(0, back - 1))} disabled={currentWeek} />
      </View>
      <Card variant="featured" style={styles.stack}>
        <Text accessibilityRole="header" style={[type.headlineMd, styles.title]}>Weekly summary</Text>
        <Text accessibilityLiveRegion="polite" style={[type.bodyMd, styles.muted]}>
          {targetCount ? `${reached} of ${targetCount} weekly targets reached${currentWeek ? ' so far' : ''}.` : 'Add a habit to start tracking your week.'}
        </Text>
      </Card>
      <View style={styles.stack}>
        {activeGoals.map(({ goal, plan, habit, completed, target, partial }) => (
          <Card key={goal.id} style={styles.stack}>
            <View style={styles.spread}>
              <Text accessibilityRole="header" style={[type.headlineSm, styles.goalTitle]}>{plan.title}</Text>
              {target > 0 ? <Text style={[type.titleMd, completed.length >= target ? styles.complete : styles.muted]}>
                {completed.length} of {daysLabel(target)}
              </Text> : null}
            </View>
            {habit?.name !== plan.title ? <Text style={[type.bodyMd, styles.muted]}>{habit?.name ?? plan.action}</Text> : null}
            {target > 0 ? <ProgressBar value={completed.length} max={target} color={completed.length >= target ? palette.tertiary : palette.primary} /> :
              <Text style={[type.bodySm, styles.muted]}>No days scheduled this week.</Text>}
            {partial ? <Text style={[type.bodySm, styles.muted]}>Started {dateLabel(plan.from)}.</Text> : null}
            <View style={styles.goalActions}>
              <Pressable
                style={styles.detailButton}
                accessibilityRole="button"
                accessibilityLabel={expanded === goal.id ? 'Hide recorded days' : 'See recorded days'}
                accessibilityState={{ expanded: expanded === goal.id }}
                onPress={() => setExpanded((id) => id === goal.id ? null : goal.id)}
              >
                <Text style={[type.titleMd, styles.link]}>{expanded === goal.id ? 'Hide records' : 'Records'}</Text>
              </Pressable>
              {currentWeek ? <GoalButton label="Edit" onPress={() => setEditing(goal)} /> : null}
            </View>
            {expanded === goal.id ? <View style={styles.stack}>
                <Text style={[type.bodySm, styles.muted]}>{plan.habitId ? 'Habit check-offs' : goalSources[plan.source].label}</Text>
                {completed.length ? completed.map((day) => (
                  <Text key={day} style={[type.bodyMd, styles.title]}>{dateLabel(day)} · {goalSources[plan.source].record}</Text>
                )) : <Text style={[type.bodyMd, styles.muted]}>{pending[plan.source] ? 'Loading records…' : 'No days recorded.'}</Text>}
                {goalSources[plan.source].route ? <GoalButton label="Open log" onPress={() => {
                  const route = goalSources[plan.source].route;
                  if (route) router.navigate(route);
                }} /> : null}
            </View> : null}
          </Card>
        ))}
        {habitProgress.map(({ habit, completed, target }) => (
          <Card key={habit.id} style={styles.stack}>
            <View style={styles.spread}>
              <Text accessibilityRole="header" style={[type.titleMd, styles.goalTitle]}>{habit.name}</Text>
              <Text style={[type.bodyMd, completed >= target ? styles.complete : styles.muted]}>{completed} of {daysLabel(target)}</Text>
            </View>
            <ProgressBar value={completed} max={target} color={completed >= target ? palette.tertiary : palette.primary} />
          </Card>
        ))}
        {currentWeek ? <GoalButton label="Add a goal" onPress={() => setEditing('new')} primary /> : null}
        {currentWeek && paused.length ? <Text accessibilityRole="header" style={[type.headlineSm, styles.title]}>Paused goals</Text> : null}
        {currentWeek ? paused.map((goal) => <Card key={goal.id} style={styles.spread}>
          <Text style={[type.titleMd, styles.goalTitle]}>{goalPlanOn(goal, today)?.title}</Text>
          <GoalButton label="Edit goal" onPress={() => setEditing(goal)} />
        </Card>) : null}
        {upcoming.length ? <Text style={[type.bodySm, styles.muted]}>Changes for {upcoming.map((goal) => goalPlanOn(goal, nextWeek)?.title).join(', ')} start {dateLabel(nextWeek)}.</Text> : null}
      </View>
      </> : null}
      {selected ? <GoalEditor
        key={selected === 'new' ? 'new' : selected.id}
        goal={selected}
        initial={editorPlan}
        onClose={close}
        today={today}
      /> : null}
    </WorkspaceScreen>
  );
}

function GoalEditor({ goal, initial, onClose, today }: {
  goal: Goal | 'new';
  initial?: GoalPlan;
  onClose: () => void;
  today: string;
}) {
  const habits = useProductionStore((state) => state.habits);
  const addHabit = useProductionStore((state) => state.addHabit);
  const [useHabit, setUseHabit] = useState(!initial || initial.source === 'manual');
  const [title, setTitle] = useState(initial?.title ?? '');
  const linked = initial?.habitId ? habitAndReplacements(habits, initial.habitId) : [];
  const [action, setAction] = useState(linked.find((habit) => isHabitActiveOn(habit, today))?.name ?? initial?.action ?? '');
  const [target, setTarget] = useState(String(initial?.target ?? 3));
  const add = useGrowthStore((state) => state.add);
  const revise = useGrowthStore((state) => state.revise);
  const actionName = action.trim();
  const effectiveDate = goal === 'new' ? today : goalChangeDate(goal, today, { action: actionName }, useHabit);
  const activeHabits = habits.filter((habit) => isHabitActiveOn(habit, effectiveDate));
  const namedHabits = activeHabits.filter((habit) => habit.name.trim().toLowerCase() === actionName.toLowerCase());
  const existingHabit = useHabit ? namedHabits.find(({ id }) => id === initial?.habitId) ?? namedHabits[0] : undefined;
  const existingTarget = existingHabit ? (existingHabit.schedule ?? DEFAULT_HABIT_SCHEDULE).weeklyTarget : undefined;
  const valid = actionName.length > 0 && actionName.length <= 100 && (existingTarget !== undefined || /^[1-7]$/.test(target));

  function save() {
    if (!valid) return;
    const weeklyTarget = existingTarget ?? Number(target);
    const habitId = useHabit ? existingHabit?.id ?? addHabit(actionName, {
      activeFrom: effectiveDate,
      schedule: { ...DEFAULT_HABIT_SCHEDULE, weeklyTarget },
    }) : undefined;
    const plan = {
      title: title.trim() || actionName, action: actionName, target: weeklyTarget,
      source: useHabit ? 'manual' as const : initial?.source ?? 'manual',
      habitId,
    };
    if (goal === 'new') add(plan);
    else revise(goal.id, plan);
    onClose();
  }

  return (
    <ActionSheet visible onClose={onClose} title={goal === 'new' ? 'New goal' : 'Edit goal'}>
      {actionName && effectiveDate !== today ? <Text style={[type.bodySm, styles.muted]}>Changes start {dateLabel(effectiveDate)}.</Text> : null}
      {useHabit ? <AutocompleteField label="Habit" value={action} onChangeText={setAction}
        suggestions={[...starterHabitsForGoal(title), ...activeHabits.map((habit) => habit.name)]}
        placeholder="Pick a habit or type your own" /> : (
        <View style={styles.stack}>
          <Text style={[type.bodyMd, styles.muted]}>{initial ? goalSources[initial.source].label : 'Activity log'}</Text>
          <TextInput accessibilityLabel="Action" style={styles.input} value={action} onChangeText={setAction} maxLength={100} />
          <GoalButton label="Track a habit instead" onPress={() => setUseHabit(true)} />
        </View>
      )}
      <Text style={[type.titleMd, styles.title]}>Goal name (optional)</Text>
      <TextInput accessibilityLabel="Goal name (optional)" style={styles.input} value={title} onChangeText={setTitle} maxLength={80} />
      {existingTarget === undefined ? <>
        <Text style={[type.titleMd, styles.title]}>Days per week</Text>
        <TextInput accessibilityLabel="Days per week" style={styles.input} value={target} onChangeText={setTarget} keyboardType="number-pad" maxLength={1} />
      </> : <Text style={[type.bodySm, styles.muted]}>Habit target · {daysLabel(existingTarget)} a week</Text>}
      <GoalButton label={initial?.paused ? 'Resume goal' : 'Save goal'} onPress={save} primary disabled={!valid} />
      {goal !== 'new' && initial?.action && !initial.paused ? <GoalButton label="Pause from next week" onPress={() => {
        revise(goal.id, { ...initial, paused: true });
        onClose();
      }} /> : null}
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  title: { color: palette.onSurface },
  goalTitle: { color: palette.onSurface, flex: 1 },
  muted: { color: palette.onSurfaceVariant },
  link: { color: palette.primary },
  complete: { color: palette.tertiary },
  stack: { gap: spacing.sm },
  spread: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  weekNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  range: { alignItems: 'center', flexShrink: 1 },
  detailButton: { minHeight: spacing['2xl'], justifyContent: 'center', alignSelf: 'flex-start', paddingRight: spacing.md },
  input: { ...type.bodyMd, minHeight: spacing['2xl'], backgroundColor: palette.surfaceContainerHigh, color: palette.onSurface, borderRadius: radii.sm, paddingHorizontal: spacing.md },
});
