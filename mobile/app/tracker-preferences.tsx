import { useEffect, useRef, useState } from 'react';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MealTimesEditor } from '@/components/onboarding/MealTimesEditor';
import { WindowEditor } from '@/components/onboarding/WindowEditor';
import { useProductionStore } from '@/stores/useProductionStore';
import { GoalButton } from '@/components/growth/GoalButton';
import { MealScreen } from '@/components/meals/MealScreen';
import { TrackerEditor, PreferenceNote, sectionTitle } from '@/components/onboarding/TrackerEditors';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { emptyFood, emptyWork, emptyWorkout, preferenceSchemas, type PreferenceKey } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';

const fallback = { work: emptyWork, meals: emptyFood, workouts: emptyWorkout };

export default function TrackerPreferencesScreen() {
  const router = useRouter();
  const { section, date, windows, times } = useLocalSearchParams<{ section?: string; date?: string; windows?: string; times?: string }>();
  const habits = useProductionStore((state) => state.habits);
  const editingTimes = section === 'meals' && times === '1';
  const editingWindows = section === 'work' && windows === '1';
  const current = useTrackerPreferences((s) => s.values);
  const apply = useTrackerPreferences((s) => s.apply);
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState('');
  const profile = useMealsStore((s) => activeMealsUser(s)?.profile);
  const previousProfile = useRef(profile?.updatedAt);
  // The nested profile saves independently. Keep unsaved servings and exclusions
  // while adopting the new estimate before this form can save an older one.
  useEffect(() => {
    if (section !== 'meals' || !profile || previousProfile.current === profile.updatedAt) return;
    previousProfile.current = profile.updatedAt;
    const saved = useTrackerPreferences.getState().values.meals;
    setDraft((prior) => ({ ...prior, meals: {
      ...(prior.meals ?? saved ?? emptyFood),
      minutes: saved?.minutes ?? profile.maxPrepMinutes ?? emptyFood.minutes,
      targetGoal: saved?.targetGoal ?? profile.goal,
      targets: saved?.targets,
    } }));
  }, [section, profile]);
  if (section !== 'work' && section !== 'meals' && section !== 'workouts') {
    return <MealScreen title="Tracker preferences">
      {(['work', 'meals', 'workouts'] as const).map((item) => <QuickActionTile key={item}
        icon={item === 'work' ? 'calendar' : item === 'meals' ? 'meals' : 'health'} label={sectionTitle[item]}
        onPress={() => router.push({ pathname: '/tracker-preferences', params: { section: item } })} />)}
      <QuickActionTile icon="check" label="Habits" onPress={() => router.push('/habits')} />
      <QuickActionTile icon="money" label="Budget" onPress={() => router.push('/(tabs)/money')} />
    </MealScreen>;
  }
  const key: PreferenceKey = section;
  const onSave = () => {
    if (editingTimes) {
      const latest = useTrackerPreferences.getState().values.meals ?? { ...emptyFood, timesOnly: true };
      apply({ meals: { ...latest, mealTimes: draft.meals?.mealTimes } });
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/plan');
      return;
    }
    const parsed = preferenceSchemas[key].safeParse(draft[key] ?? fallback[key]);
    if (!parsed.success) {
      setError(key === 'work' ? 'Check the start and end times in each window.' :
        key === 'workouts' ? 'Choose a workout type and review your session length.' : 'Review your daily targets and foods to avoid.');
      return;
    }
    if (key === 'work') apply({ work: preferenceSchemas.work.parse(draft.work ?? fallback.work) });
    else if (key === 'meals') apply({ meals: preferenceSchemas.meals.parse(draft.meals ?? fallback.meals) });
    else apply({ workouts: preferenceSchemas.workouts.parse(draft.workouts ?? fallback.workouts) });
    if (router.canGoBack()) router.back();
    else router.replace(key === 'meals' ? '/(tabs)/meals' : key === 'workouts' ? '/(tabs)/health' : '/(tabs)/plan');
  };
  return <MealScreen title={editingTimes ? 'Meal times' : editingWindows ? 'Edit windows' : date && key === 'work' ? 'Work hours' : sectionTitle[key]} subtitle={date}
    footer={<GoalButton label="Save preferences" onPress={onSave} primary />}>
    {editingTimes ? <MealTimesEditor expanded times={draft.meals?.mealTimes}
      onChange={(mealTimes) => setDraft({ ...draft, meals: { ...(draft.meals ?? emptyFood), mealTimes } })} />
      : editingWindows ? <WindowEditor values={draft} onChange={setDraft} used={habits.map((h) => h.schedule?.timeWindow ?? '')} />
      : <TrackerEditor key={key === 'meals' ? profile?.updatedAt : key} section={key} values={draft} onChange={setDraft} date={date} />}
    {key === 'meals' && !editingTimes ? <GoalButton label="Edit nutrition profile" onPress={() => router.push('/meals/profile')} /> : null}
    {error ? <PreferenceNote>{error}</PreferenceNote> : null}
  </MealScreen>;
}
