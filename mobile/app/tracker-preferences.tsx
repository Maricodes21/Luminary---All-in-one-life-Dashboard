import { useState } from 'react';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { WindowEditor } from '@/components/onboarding/WindowEditor';
import { useProductionStore } from '@/stores/useProductionStore';
import { GoalButton } from '@/components/growth/GoalButton';
import { MealScreen } from '@/components/meals/MealScreen';
import { TrackerEditor, PreferenceNote, sectionTitle } from '@/components/onboarding/TrackerEditors';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { emptyWork, emptyWorkout, preferenceSchemas, type PreferenceKey } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';

const fallback = { work: emptyWork, workouts: emptyWorkout };

export default function TrackerPreferencesScreen() {
  const router = useRouter();
  const { section, date, windows, times } = useLocalSearchParams<{ section?: string; date?: string; windows?: string; times?: string }>();
  const habits = useProductionStore((state) => state.habits);
  const editingWindows = section === 'work' && windows === '1';
  const current = useTrackerPreferences((s) => s.values);
  const apply = useTrackerPreferences((s) => s.apply);
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState('');
  if (section === 'meals') return <Redirect href={{ pathname: '/meals/plan-builder', params: { times } }} />;
  if (section !== 'work' && section !== 'workouts') {
    return <MealScreen title="Tracker preferences">
      {(['work', 'meals', 'workouts'] as const).map((item) => <QuickActionTile key={item}
        icon={item === 'work' ? 'calendar' : item === 'meals' ? 'meals' : 'health'} label={sectionTitle[item]}
        onPress={() => item === 'meals' ? router.push('/meals/plan-builder') : router.push({ pathname: '/tracker-preferences', params: { section: item } })} />)}
      <QuickActionTile icon="check" label="Habits" onPress={() => router.push('/habits')} />
      <QuickActionTile icon="money" label="Budget" onPress={() => router.push('/(tabs)/money')} />
    </MealScreen>;
  }
  const key: PreferenceKey = section;
  const onSave = () => {
    const parsed = preferenceSchemas[key].safeParse(draft[key] ?? fallback[key]);
    if (!parsed.success) {
      setError(key === 'work' ? 'Check the start and end times in each window.' :
        'Choose a workout type and review your session length.');
      return;
    }
    if (key === 'work') apply({ work: preferenceSchemas.work.parse(draft.work ?? fallback.work) });
    else apply({ workouts: preferenceSchemas.workouts.parse(draft.workouts ?? fallback.workouts) });
    if (router.canGoBack()) router.back();
    else router.replace(key === 'workouts' ? '/(tabs)/health' : '/(tabs)/plan');
  };
  return <MealScreen title={editingWindows ? 'Edit windows' : date && key === 'work' ? 'Work hours' : sectionTitle[key]} subtitle={date}
    footer={<GoalButton label="Save preferences" onPress={onSave} primary />}>
    {editingWindows ? <WindowEditor values={draft} onChange={setDraft} used={habits.map((h) => h.schedule?.timeWindow ?? '')} />
      : <TrackerEditor key={key} section={key} values={draft} onChange={setDraft} date={date} />}
    {error ? <PreferenceNote>{error}</PreferenceNote> : null}
  </MealScreen>;
}
