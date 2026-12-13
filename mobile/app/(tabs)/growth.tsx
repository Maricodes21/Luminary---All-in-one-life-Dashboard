import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SelectField } from '@/components/ui/SelectField';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { useGrowth } from '@/hooks/useGrowth';
import { goalPlanOn, goalSources, shiftDay, weekStart, type Goal, type GoalPlan, type GoalSource } from '@/lib/growth';
import { localDateKey } from '@/lib/meals/dates';
import { useGrowthStore } from '@/stores/useGrowthStore';

const shortDate = (date: Date) => date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const dateLabel = (day: string) => shortDate(new Date(`${day}T12:00:00`));
const sources = Object.values(goalSources).map(({ label }) => label);

export default function GrowthScreen() {
  const router = useRouter();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [weeksBack, setWeeksBack] = useState(0);
  const { date, today, week, progress, goals, pending } = useGrowth(edit ? 0 : weeksBack);
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const checkToday = useGrowthStore((state) => state.checkToday);
  const nextWeek = localDateKey(shiftDay(weekStart(date), 7));
  const selected = edit === 'new' ? 'new' : goals.find((goal) => goal.id === edit) ?? editing;
  const editorPlan = selected && selected !== 'new' ? goalPlanOn(selected, nextWeek) : undefined;
  const currentWeek = edit ? true : weeksBack === 0;
  const weekEnd = shiftDay(week, 6);
  const olderAvailable = goals.some((goal) => goal.plans[0]?.from < localDateKey(week));
  const tracked = progress.filter(({ plan }) => plan.action);
  const paused = goals.filter((goal) => goalPlanOn(goal, today)?.paused);
  const upcoming = currentWeek ? goals.filter((goal) => goal.plans.some((plan) => plan.from === nextWeek)) : [];
  const reached = tracked.filter(({ completed, target }) => completed.length >= target).length;

  const close = () => {
    setEditing(null);
    if (edit) router.setParams({ edit: undefined });
  };

  return (
    <WorkspaceScreen title="Growth">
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
          {tracked.length ? `${reached} of ${tracked.length} goals reached${currentWeek ? ' so far' : ''}.` : 'A weekly summary appears once you set up a goal.'}
        </Text>
      </Card>
      <View style={styles.stack}>
        {progress.map(({ goal, plan, completed, target, partial }) => (
          <Card key={goal.id} style={styles.stack}>
            <View style={styles.spread}>
              <Text accessibilityRole="header" style={[type.headlineSm, styles.goalTitle]}>{plan.title}</Text>
              {plan.action ? <Text style={[type.titleMd, completed.length >= target ? styles.complete : styles.muted]}>
                {completed.length} of {target} days
              </Text> : null}
            </View>
            {plan.action ? <>
              <Text style={[type.bodyMd, styles.muted]}>{plan.action}</Text>
              <ProgressBar value={completed.length} max={target} color={completed.length >= target ? palette.tertiary : palette.primary} />
              {partial ? <Text style={[type.bodySm, styles.muted]}>Started {dateLabel(plan.from)}.</Text> : null}
            </> : <Text style={[type.bodyMd, styles.muted]}>Choose one action to start.</Text>}
            <View style={styles.goalActions}>
              {plan.action ? <Pressable
                style={styles.detailButton}
                accessibilityRole="button"
                accessibilityLabel={expanded === goal.id ? 'Hide recorded days' : 'See recorded days'}
                accessibilityState={{ expanded: expanded === goal.id }}
                onPress={() => setExpanded((id) => id === goal.id ? null : goal.id)}
              >
                <Text style={[type.titleMd, styles.link]}>{expanded === goal.id ? 'Hide records' : 'Records'}</Text>
              </Pressable> : null}
              {currentWeek && plan.action && plan.source === 'manual' ? <GoalButton
                label={completed.includes(today) ? 'Undo today' : 'Mark done today'}
                onPress={() => checkToday(goal.id, !completed.includes(today))}
              /> : null}
              {currentWeek ? <GoalButton label={plan.action ? 'Edit' : 'Choose an action'} onPress={() => setEditing(goal)} /> : null}
            </View>
            {plan.action && expanded === goal.id ? <View style={styles.stack}>
                <Text style={[type.bodySm, styles.muted]}>{goalSources[plan.source].label}</Text>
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
        {currentWeek ? <GoalButton label="Add a goal" onPress={() => setEditing('new')} primary /> : null}
        {currentWeek && paused.length ? <Text accessibilityRole="header" style={[type.headlineSm, styles.title]}>Paused goals</Text> : null}
        {currentWeek ? paused.map((goal) => <Card key={goal.id} style={styles.spread}>
          <Text style={[type.titleMd, styles.goalTitle]}>{goalPlanOn(goal, today)?.title}</Text>
          <GoalButton label="Edit goal" onPress={() => setEditing(goal)} />
        </Card>) : null}
        {upcoming.length ? <Text style={[type.bodySm, styles.muted]}>Changes for {upcoming.map((goal) => goalPlanOn(goal, nextWeek)?.title).join(', ')} start {dateLabel(nextWeek)}.</Text> : null}
      </View>
      {selected ? <GoalEditor
        key={selected === 'new' ? 'new' : selected.id}
        goal={selected}
        initial={editorPlan}
        onClose={close}
        nextWeek={dateLabel(nextWeek)}
      /> : null}
    </WorkspaceScreen>
  );
}

function GoalEditor({ goal, initial, onClose, nextWeek }: {
  goal: Goal | 'new';
  initial?: GoalPlan;
  onClose: () => void;
  nextWeek: string;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [action, setAction] = useState(initial?.action ?? '');
  const [target, setTarget] = useState(String(initial?.target ?? 3));
  const [source, setSource] = useState<GoalSource>(initial?.source ?? 'manual');
  const add = useGrowthStore((state) => state.add);
  const revise = useGrowthStore((state) => state.revise);
  const valid = Boolean(title.trim() && action.trim()) && /^[1-7]$/.test(target);

  function save() {
    if (!valid) return;
    const plan = { title: title.trim(), action: action.trim(), target: Number(target), source };
    if (goal === 'new') add(plan);
    else revise(goal.id, plan);
    onClose();
  }

  return (
    <ActionSheet visible onClose={onClose} title={goal === 'new' ? 'New goal' : 'Edit goal'}>
      <Text style={[type.bodySm, styles.muted]}>{initial?.action || initial?.paused ? `Changes start ${nextWeek}.` : 'Start with one action you can repeat.'}</Text>
      <Text style={[type.titleMd, styles.title]}>Goal</Text>
      <TextInput accessibilityLabel="Goal" style={styles.input} value={title} onChangeText={setTitle} maxLength={80} />
      <Text style={[type.titleMd, styles.title]}>Action</Text>
      <TextInput accessibilityLabel="Action" style={styles.input} value={action} onChangeText={setAction} maxLength={100} />
      <Text style={[type.titleMd, styles.title]}>Days per week</Text>
      <TextInput accessibilityLabel="Days per week" style={styles.input} value={target} onChangeText={setTarget} keyboardType="number-pad" maxLength={1} />
      <SelectField
        label="What counts"
        value={goalSources[source].label}
        options={sources}
        onChange={(label) => {
          const key = (Object.keys(goalSources) as GoalSource[]).find((item) => goalSources[item].label === label);
          if (key) setSource(key);
        }}
      />
      {source !== 'manual' ? <Text style={[type.bodySm, styles.muted]}>Any record in this log counts once per day. For a specific activity, check it off yourself.</Text> : null}
      <GoalButton label={initial?.paused ? 'Resume goal' : 'Save goal'} onPress={save} primary disabled={!valid} />
      {goal !== 'new' && initial?.action && !initial.paused ? <GoalButton label="Pause from next week" onPress={() => {
        revise(goal.id, { ...initial, paused: true });
        onClose();
      }} /> : null}
      <Text style={[type.bodySm, styles.muted]}>Goal settings and manual check-offs are saved on this device.</Text>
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
