import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, type } from '@luminary/design-system';
import { WeekDateStrip } from '@/components/meals/WeekDateStrip';
import { ActionSheet, DateField, Icon } from '@/components/ui';
import { useLocalClock } from '@/components/ui/DayArc';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { useGrowth } from '@/hooks/useGrowth';
import { dayAgenda, type AgendaRow } from '@/lib/agenda';
import { windowAt, windowTime } from '@/lib/dayWindows';
import { shiftDay, weekStart } from '@/lib/growth';
import { localDateKey } from '@/lib/meals/dates';
import { getRecipeVisualSource } from '@/lib/meals/recipeVisuals';
import { workHoursOn } from '@/lib/trackerPreferences';
import { useAuthStore } from '@/stores/useAuthStore';
import { useGrowthStore } from '@/stores/useGrowthStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useProductionStore } from '@/stores/useProductionStore';

export default function PlanScreen() {
  const router = useRouter();
  const now = useLocalClock();
  const today = localDateKey(now);
  const [selection, selectDate] = useState('');
  const date = selection || today;
  const [weekView, setWeekView] = useState(false);
  const [sheet, setSheet] = useState<'add' | 'date' | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const user = useMealsStore(activeMealsUser);
  const name = useAuthStore((s) => s.displayName);
  const habits = useProductionStore((s) => s.habits);
  const tasks = useProductionStore((s) => s.dailyTasks);
  const toggleTask = useProductionStore((s) => s.toggleDailyTask);
  const toggleHabit = useProductionStore((s) => s.toggleHabitCompletion);
  const workouts = useProductionStore((s) => s.workoutPlans);
  const adjustments = useProductionStore((s) => s.workoutAdjustments);
  const localLogs = useProductionStore((s) => s.workoutLogs);
  const bills = useProductionStore((s) => s.monthlyBills);
  const payments = useProductionStore((s) => s.billPayments);
  const mealTimes = useTrackerPreferences((s) => s.values.meals?.mealTimes);
  const schedule = useTrackerPreferences((s) => s.values.work);
  const { progress, remoteWorkouts } = useGrowth();
  const localIds = new Set(localLogs.map((item) => item.id));
  const logs = [...localLogs, ...remoteWorkouts.filter((item) => !localIds.has(item.id)).map((item) => ({
    id: item.id, workoutDate: item.workout_date, workoutType: item.workout_type,
    title: item.workout_type, durationMinutes: item.duration_minutes ?? 0,
  }))];
  const checkToday = useGrowthStore((s) => s.checkToday);
  const goals = progress.filter(({ plan }) => plan.source === 'manual' && !plan.habitId && !plan.paused && plan.action)
    .map(({ goal, plan, completed }): AgendaRow => ({ id: goal.id, kind: 'goal', title: plan.action, done: completed.includes(today) }));
  const data = { today, schedule, mealTimes, habits, tasks, workouts, logs, adjustments, bills, payments, goals,
    meals: user?.meals ?? [], plans: user?.plans ?? [] };
  const parsed = new Date(date + 'T12:00:00');
  const monday = weekStart(parsed);
  const agenda = dayAgenda(date, data);
  const active = date === today ? windowAt(agenda.sections, now.toTimeString().slice(0, 5)) : null;
  const work = workHoursOn(schedule, date);
  const go = (key: string) => {
    if (!key) return;
    selectDate(key === today ? '' : key);
    setWeekView(false);
    setSheet(null);
    setExpanded({});
  };
  const hours = () => { setSheet(null); router.push({ pathname: '/tracker-preferences', params: { section: 'work', date } }); };
  const addHabit = (windowId?: string) => {
    setSheet(null);
    router.push({ pathname: '/habits/new', params: { effectiveDate: date, from: 'plan', ...(windowId && { windowId }) } });
  };
  const mealPlan = () => { setSheet(null); router.navigate({ pathname: '/(tabs)/meals', params: { mode: 'plan', selectedDate: date } }); };
  function open(row: AgendaRow) {
    if (row.kind === 'task') router.push({ pathname: '/tasks-notes', params: { taskId: row.id } });
    else if (row.kind === 'habit') router.push({ pathname: '/habits/[id]', params: { id: row.id } });
    else if (row.kind === 'goal') router.push('/habits');
    else if (row.kind === 'bill') router.navigate('/(tabs)/money');
    else if (row.done) router.push({ pathname: '/history', params: { date, filter: row.kind === 'meal' ? 'meals' : 'workouts' } });
    else if (row.kind === 'workout') router.navigate({ pathname: '/(tabs)/health', params: { session: row.id, date } });
    else router.push({ pathname: '/meals/recipe', params: { id: row.recipeId ?? 'missing', entryId: row.id } });
  }
  return <WorkspaceScreen title="Plan" masthead={<View style={styles.row}>
    <Icon name="sun" size={24} /><Text style={[type.headlineLg, styles.ink]}>Luminary</Text>
  </View>} action={<Pressable accessibilityRole="button" accessibilityLabel="Profile" style={styles.avatar}
      onPress={() => router.push('/(tabs)/profile')}>
    <Text style={[type.headlineSm, styles.ink]}>{name?.trim()[0]?.toUpperCase() ?? '•'}</Text>
  </Pressable>}>
    <View style={[styles.row, { marginTop: -12 }]}>
      <Pressable style={[styles.row, styles.fill]} accessibilityRole="button" accessibilityLabel="Change date" onPress={() => setSheet('date')}>
        <Text style={[type.titleLg, styles.ink]}>{parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: parsed.getFullYear() !== now.getFullYear() ? 'numeric' : undefined })}</Text>
        <View style={styles.down}><Icon name="chevron" size={15} /></View>
      </Pressable>
      <Pressable style={styles.row} accessibilityRole="button" onPress={() => setWeekView(!weekView)}>
        <Icon name="calendar" size={22} /><Text style={[type.titleMd, styles.ink]}>{weekView ? 'Day view' : 'Week view'}</Text>
      </Pressable>
    </View>
    {weekView ? <>
      <View style={styles.row}>
        <Pressable style={styles.hit} accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => selectDate(localDateKey(shiftDay(parsed,-7)))}><Icon name="back" /></Pressable>
        <Pressable style={[styles.hit, styles.fill]} accessibilityRole="button" onPress={() => go(today)}><Text style={[type.titleMd, styles.ink]}>Today</Text></Pressable>
        <Pressable style={[styles.hit, styles.right]} accessibilityRole="button" accessibilityLabel="Next week" onPress={() => selectDate(localDateKey(shiftDay(parsed,7)))}><Icon name="back" /></Pressable>
      </View>
      {Array.from({ length: 7 }, (_, index) => {
        const day = shiftDay(monday, index);
        const key = localDateKey(day);
        const summary = dayAgenda(key, data);
        const shift = workHoursOn(schedule, key);
        return <QuickActionTile key={key} icon="calendar"
          label={day.toLocaleDateString(undefined, { weekday: 'long' }) + ', ' + day.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          detail={[summary.total ? summary.done + ' of ' + summary.total + ' done' : 'No activities',
            shift ? 'Work ' + shift.start + '–' + shift.end : shift === null ? 'Off' : ''].filter(Boolean).join(' · ')}
          onPress={() => go(key)} />;
      })}
    </> : <>
      <WeekDateStrip date={date} onChange={go} />
      {date !== today && <Pressable style={styles.row} accessibilityRole="button" onPress={() => go(today)}>
        <Text style={[type.titleMd, styles.ink]}>Return to today</Text></Pressable>}
      {agenda.sections.map((group) => {
        const key = date + group.id;
        const isOpen = expanded[key] ?? (!group.total || group.total !== group.done);
        const isWork = group.id === 'work';
        const summary = group.total ? group.done + ' of ' + group.total + ' done' : '';
        return <View key={key} style={[styles.group, group.id === active && active !== 'anytime' && styles.current]}>
          <Pressable style={styles.row} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
            onPress={() => setExpanded({ ...expanded, [key]: !isOpen })}>
            <View style={styles.hit}><Icon name={group.icon} size={29} /></View>
            <View style={styles.fill}>
              <Text style={[type.headlineLg, styles.ink]}>{group.name}</Text>
              <Text style={[type.bodyMd, styles.muted]}>{!isOpen && summary ? summary : windowTime(group) || summary || 'Unscheduled'}</Text>
            </View>
            <View style={isOpen ? styles.up : styles.down}><Icon name="chevron" size={19} /></View>
          </Pressable>
          {isOpen && group.entries.map((item) => {
            const canCheck = ['task','habit','goal'].includes(item.kind);
            const disabled = item.kind === 'habit' && (date > today || !!item.skipped);
            const meal = item.kind === 'meal';
            const source = meal && (getRecipeVisualSource(item.recipeId) ?? (item.imageUri ? { uri: item.imageUri } : null));
            return <View key={item.kind + item.id} style={styles.row}>
              {canCheck ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.done, disabled }} disabled={disabled}
                accessibilityLabel={'Mark ' + item.title + (item.done ? ' incomplete' : ' done')} style={styles.hit}
                onPress={() => {
                  setExpanded({ ...expanded, [key]: true });
                  if (item.kind === 'task') toggleTask(item.id, today);
                  else if (item.kind === 'goal') checkToday(item.id, !item.done);
                  else toggleHabit(item.id, date);
                }}>
                <View style={[styles.circle, item.done && styles.checked, disabled && { opacity: 0.4 }]}>
                  {item.done && <Icon name="check" color={palette.onPrimary} size={16} />}
                </View>
              </Pressable> : source ? <Image source={source} style={styles.photo} /> :
                <View style={styles.hit}><Icon name={item.done ? 'check' : meal ? 'meals' : item.kind === 'bill' ? 'receipt' : 'gym'} /></View>}
              <Pressable style={styles.body} accessibilityRole="button" onPress={() => open(item)}>
                <Text style={[type.titleLg, styles.ink, item.done && canCheck && styles.strike]}>{item.title}</Text>
                {item.detail && <Text style={[type.bodyMd, styles.muted]}>{meal && !item.done ? item.time + ' · ' : ''}{item.detail}</Text>}
              </Pressable>
              {meal && !item.done ? <Pressable style={styles.log} accessibilityRole="button" accessibilityLabel={(date > today ? 'View ' : 'Log ') + item.title} onPress={() => open(item)}>
                <Text style={[type.titleLg, styles.ink]}>{date > today ? 'View' : 'Log'}</Text></Pressable>
                : !meal && item.time ? <Text style={[type.bodyMd, styles.muted]}>{item.time}</Text> : null}
            </View>;
          })}
          {isOpen && !group.entries.length && !isWork && group.id !== 'carry' && date >= today && (
            <Pressable accessibilityRole="button" accessibilityLabel={'Add habit to ' + group.name}
              style={styles.row} onPress={() => addHabit(group.id)}>
              <Icon name="plus" size={17} /><Text style={[type.titleMd, styles.ink]}>Add habit</Text>
            </Pressable>
          )}
          {isWork && isOpen && <Pressable accessibilityRole="button" accessibilityLabel={'Work hours ' + group.start + ' ' + group.end} style={styles.row} onPress={hours}>
            <Icon name="edit" size={16} /><Text style={[type.titleMd, styles.ink]}>Edit work hours</Text>
          </Pressable>}
        </View>;
      })}
      {!work && (work === null || schedule?.mode === 'shifts') && <QuickActionTile icon="briefcase" label={work === null ? 'Day off' : 'Shift unassigned'} onPress={hours} />}
      {!agenda.sections.length && <Text style={[type.bodyMd, styles.muted]}>Nothing planned for this day.</Text>}
      <Pressable style={[styles.row, styles.add]} accessibilityRole="button" onPress={() => setSheet('add')}>
        <Icon name="plus" size={22} /><Text style={[type.titleLg, styles.ink]}>Add to plan</Text>
      </Pressable>
    </>}
    {sheet && <ActionSheet visible title={sheet === 'date' ? 'Change date' : 'Add to plan'} onClose={() => setSheet(null)}>
      {sheet === 'date' ? <>
        <DateField label="Plan date" value={date} onChange={go} />
        <QuickActionTile icon="calendar" label="Today" onPress={() => go(today)} />
      </> : <>
        <QuickActionTile icon="tasks" label="Add task" detail={date} onPress={() => { setSheet(null); router.push({ pathname: '/tasks-notes', params: { capture: 'task', date } }); }} />
        <QuickActionTile icon="meals" label="Meal plan" onPress={mealPlan} />
        <QuickActionTile icon="clock" label="Meal times" onPress={() => { setSheet(null); router.push('/tracker-preferences?section=meals&times=1'); }} />
        <QuickActionTile icon="gym" label="Workout plan" onPress={() => { setSheet(null); router.navigate('/(tabs)/health'); }} />
        {date >= today && <QuickActionTile icon="check" label="Add habit" onPress={() => addHabit()} />}
        <QuickActionTile icon="briefcase" label="Work hours" detail={date} onPress={hours} />
        <QuickActionTile icon="clock" label="Edit windows" onPress={() => { setSheet(null); router.push('/tracker-preferences?section=work&windows=1'); }} />
      </>}
    </ActionSheet>}
  </WorkspaceScreen>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, minHeight: 44, alignItems: 'center' },
  ink: { color: palette.primary, flexShrink: 1 },
  muted: { color: palette.onSurfaceVariant },
  fill: { flex: 1 },
  avatar: { width: 44, height: 44, backgroundColor: palette.surfaceContainer, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 6, paddingHorizontal: 10, paddingVertical: 12, marginHorizontal: -10, borderRadius: 18 },
  current: { backgroundColor: palette.surfaceContainer },
  body: { flex: 1, justifyContent: 'center', minHeight: 44 },
  hit: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 23, height: 23, borderRadius: 12, borderWidth: 1.5, borderColor: palette.primary, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: palette.primary },
  strike: { textDecorationLine: 'line-through' },
  photo: { width: 55, height: 55, borderRadius: 13 },
  log: { backgroundColor: palette.action, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 24 },
  add: { backgroundColor: palette.surfaceContainer, minHeight: 54, borderRadius: 16, justifyContent: 'center' },
  right: { transform: [{ rotate: '180deg' }] },
  up: { transform: [{ rotate: '90deg' }] },
  down: { transform: [{ rotate: '-90deg' }] },
});
