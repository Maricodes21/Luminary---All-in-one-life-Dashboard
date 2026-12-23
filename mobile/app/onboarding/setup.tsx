import { useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { palette, spacing } from '@luminary/design-system';
import { MealScreen } from '@/components/meals/MealScreen';
import { GoalButton } from '@/components/growth/GoalButton';
import { NumberField, ChoiceGroup } from '@/components/ui';
import {
  ChoiceRow, PreferenceField, PreferenceNote, PreferenceText, TrackerEditor, WeekdayChoices, sectionTitle,
} from '@/components/onboarding/TrackerEditors';
import { supabase } from '@/lib/supabase';
import { saveCachedOnboardingStatus } from '@/lib/authProfileCache';
import { useAuthStore } from '@/stores/useAuthStore';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useProductionStore } from '@/stores/useProductionStore';
import { makeUuid } from '@/lib/meals/state';
import { emptyFood, emptyWork, emptyWorkout, preferenceSchemas, type PreferenceKey } from '@/lib/trackerPreferences';
import type { BudgetSetup, StarterHabit } from '@/lib/budgetLedger';

const steps = ['work', 'meals', 'workouts', 'habits', 'budget', 'review'] as const;
const headings = { ...sectionTitle, meals: 'Meals & nutrition', workouts: 'Workouts', habits: 'Habits', budget: 'Plan your month', review: 'Review your setup' };
const defaults = { work: emptyWork, meals: { ...emptyFood, targets: null }, workouts: emptyWorkout };
const starterHabits = ['Drink water', 'Take a walk', 'Read', 'Journal', 'Stretch'];
function cents(text: string) {
  if (!text.trim()) return undefined;
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 && value <= 1000000 ? Math.round(value * 100) : null;
}
export default function SetupScreen() {
  const router = useRouter();
  const draft = useOnboardingStore((s) => s.routineDraft);
  const updateDraft = useOnboardingStore((s) => s.setRoutineDraft);
  const account = useAuthStore((s) => s.user);
  const [step, setStep] = useState(() => Math.max(0, Math.min(5, draft.step)));
  const [tracker, setTracker] = useState(draft.preferences);
  const [habits, setHabits] = useState(draft.habits);
  const [habitName, setHabitName] = useState('');
  const [habitDays, setHabitDays] = useState<number[]>(draft.preferences.work?.days.length ? draft.preferences.work.days : [1, 2, 3, 4, 5]);
  const [window, setWindow] = useState<StarterHabit['window']>('evening');
  const [budget, setBudget] = useState({
    income: draft.budget?.incomeCents == null ? '' : String(draft.budget.incomeCents / 100),
    billName: draft.budget?.bill?.name ?? '', billAmount: draft.budget?.bill ? String(draft.budget.bill.amountCents / 100) : '',
    billDay: String(draft.budget?.bill?.dueDay ?? 1),
    goalName: draft.budget?.goal?.name ?? '', goalTarget: draft.budget?.goal ? String(draft.budget.goal.targetCents / 100) : '',
    goalMonthly: draft.budget?.goal?.monthlyCents == null ? '' : String(draft.budget.goal.monthlyCents / 100),
  });
  const [error, setError] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [fromReview, setFromReview] = useState(false);
  const lock = useRef(false);
  const section = steps[step];

  function visit(next: number) {
    setError('');
    setStep(next);
    const saved = useOnboardingStore.getState().routineDraft;
    updateDraft({ ...saved, step: next });
  }

  async function finish(confirmed: typeof draft) {
    if (lock.current || !account) return;
    lock.current = true;
    setFinishing(true);
    setError('');
    const preferred = typeof account.user_metadata?.display_name === 'string'
      ? account.user_metadata.display_name.trim().slice(0, 80)
      : useOnboardingStore.getState().displayName?.trim();
    try {
      const { error: failure } = await supabase.from('profiles').upsert({
        user_id: account.id, ...(preferred ? { display_name: preferred } : {}), onboarding_complete: true,
      });
      if (failure) throw failure;
      if (useAuthStore.getState().user?.id !== account.id) return;
      useTrackerPreferences.getState().apply(confirmed.preferences);
      useProductionStore.getState().applyStarterSetup(confirmed.habits, confirmed.budget);
      await saveCachedOnboardingStatus(account.id, 'complete');
      if (useAuthStore.getState().user?.id !== account.id) return;
      useAuthStore.getState().setDisplayName(preferred ?? null);
      useAuthStore.getState().setOnboardingComplete(true);
      router.replace('/(tabs)');
    } catch {
      setError('Couldn’t finish setup. Your answers are saved here. Try again when you’re online.');
    } finally { setFinishing(false); lock.current = false; }
  }

  function advance(save: boolean) {
    const confirmed = { ...draft, preferences: { ...draft.preferences } };
    if (section === 'work' || section === 'meals' || section === 'workouts') {
      if (save) {
        const parsed = preferenceSchemas[section].safeParse(tracker[section] ?? defaults[section]);
        if (!parsed.success) { setError('Check your selections and use valid 24-hour times.'); return; }
        if (section === 'work') {
          const work = preferenceSchemas.work.parse(tracker.work ?? defaults.work);
          confirmed.preferences.work = work;
          if (work.days.length) setHabitDays(work.days);
        } else if (section === 'meals') confirmed.preferences.meals = preferenceSchemas.meals.parse(tracker.meals ?? defaults.meals);
        else confirmed.preferences.workouts = preferenceSchemas.workouts.parse(tracker.workouts ?? defaults.workouts);
      } else if (!fromReview) {
        delete confirmed.preferences[section];
        setTracker(confirmed.preferences);
      } else setTracker(draft.preferences);
    } else if (section === 'habits' && save) confirmed.habits = habits;
    else if (section === 'budget' && save) {
      const incomeCents = cents(budget.income);
      const amountCents = cents(budget.billAmount);
      const targetCents = cents(budget.goalTarget);
      const monthlyCents = cents(budget.goalMonthly);
      const dueDay = Number(budget.billDay);
      const result: BudgetSetup = {};
      if (incomeCents === null || amountCents === null || targetCents === null || monthlyCents === null ||
        ((budget.billName || amountCents != null) && (!budget.billName.trim() || !amountCents || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) ||
        ((budget.goalName || targetCents != null || monthlyCents != null) && (!budget.goalName.trim() || !targetCents))) {
        setError('Check the amounts and add a name for each bill or savings goal.'); return;
      }
      if (incomeCents != null) result.incomeCents = incomeCents;
      if (amountCents && budget.billName.trim()) result.bill = {
        id: draft.budget?.bill?.id ?? makeUuid(), name: budget.billName.trim(), amountCents, dueDay,
      };
      if (targetCents && budget.goalName.trim()) result.goal = {
        id: draft.budget?.goal?.id ?? makeUuid(), name: budget.goalName.trim(), targetCents, monthlyCents: monthlyCents ?? undefined,
      };
      confirmed.budget = Object.keys(result).length ? result : undefined;
    } else if (!save && !fromReview) {
      if (section === 'habits') { confirmed.habits = []; setHabits([]); }
      if (section === 'budget') delete confirmed.budget;
    }
    const next = fromReview ? 5 : Math.min(5, step + 1);
    updateDraft({ ...confirmed, step: next });
    setFromReview(false);
    setError('');
    if (next === 5 && !Object.keys(confirmed.preferences).length && !confirmed.habits.length && !confirmed.budget) void finish(confirmed);
    else setStep(next);
  }

  const addHabit = (name: string) => {
    const title = name.trim();
    if (!title || habits.some((habit) => habit.name.toLowerCase() === title.toLowerCase()) || !habitDays.length) return;
    setHabits([...habits, { id: makeUuid(), name: title, days: habitDays, window }]);
    setHabitName('');
  };

  return <MealScreen title={headings[section]} subtitle={section === 'review' ? undefined : 'Setup · ' + (step + 1) + ' of 5'}>
    {section === 'work' || section === 'meals' || section === 'workouts' ? (
      <TrackerEditor key={section} section={section as PreferenceKey} values={tracker} onChange={setTracker} />
    ) : null}
    {section === 'habits' ? <>
      <PreferenceField title="Choose a window"><ChoiceGroup label="Time of day" value={window}
        options={[{value:'morning',label:'Morning'}, {value:'afternoon',label:'Afternoon'}, {value:'evening',label:'Evening'}]} onChange={setWindow} />
        <WeekdayChoices selected={habitDays} onChange={setHabitDays} />
      </PreferenceField>
      <ChoiceRow>{starterHabits.map((name) => <GoalButton key={name} label={name} disabled={habits.some((habit) => habit.name === name)}
        onPress={() => addHabit(name)} />)}</ChoiceRow>
      <PreferenceText label="Custom habit" value={habitName} onChange={setHabitName} />
      <GoalButton label="Add habit" disabled={!habitName.trim()} onPress={() => addHabit(habitName)} />
      {habits.map((habit) => <PreferenceField key={habit.id} title={habit.name}>
        <PreferenceNote>{habit.window} · {habit.days.length} days</PreferenceNote>
        <GoalButton label={'Remove ' + habit.name} onPress={() => setHabits(habits.filter((item) => item.id !== habit.id))} />
      </PreferenceField>)}
    </> : null}
    {section === 'budget' ? <>
      <PreferenceField title="Expected income"><NumberField label="Monthly income" unit="R" showStepper={false} value={budget.income} onChangeText={(income) => setBudget({ ...budget, income })} /></PreferenceField>
      <PreferenceField title="Upcoming bill">
        <PreferenceText label="Bill name" value={budget.billName} onChange={(billName) => setBudget({ ...budget, billName })} />
        <NumberField label="Bill amount" unit="R" showStepper={false} value={budget.billAmount} onChangeText={(billAmount) => setBudget({ ...budget, billAmount })} />
        <NumberField label="Day of the month" value={budget.billDay} onChangeText={(billDay) => setBudget({ ...budget, billDay })} min={1} max={31} />
      </PreferenceField>
      <PreferenceField title="Savings goal">
        <PreferenceText label="Goal name" value={budget.goalName} onChange={(goalName) => setBudget({ ...budget, goalName })} />
        <NumberField label="Target amount" unit="R" showStepper={false} value={budget.goalTarget} onChangeText={(goalTarget) => setBudget({ ...budget, goalTarget })} />
        <NumberField label="Monthly contribution" unit="R" showStepper={false} value={budget.goalMonthly} onChangeText={(goalMonthly) => setBudget({ ...budget, goalMonthly })} />
      </PreferenceField>
    </> : null}
    {section === 'review' ? <>
      <PreferenceNote>Choose a section to review it. You can change these settings later.</PreferenceNote>
      {steps.slice(0, 5).map((item, index) => {
        const isSet = index < 3 ? draft.preferences[item as PreferenceKey] : item === 'habits' ? draft.habits.length : draft.budget;
        return isSet ? <GoalButton key={item} label={headings[item]} onPress={() => { setFromReview(true); visit(index); }} /> : null;
      })}
    </> : null}
    {error ? <PreferenceNote>{error}</PreferenceNote> : null}
    <View style={{ gap: spacing.sm, paddingBottom: spacing.md, backgroundColor: palette.surface }}>
      {section === 'review' ? <GoalButton label={finishing ? 'Opening Today' : 'Open Today'} primary disabled={finishing} onPress={() => void finish(draft)} />
        : <>
          <GoalButton label={fromReview ? 'Save changes' : section === 'budget' ? 'Review setup' : 'Continue'} primary disabled={finishing} onPress={() => advance(true)} />
          <GoalButton label={fromReview ? 'Cancel' : 'Do this later'} disabled={finishing} onPress={() => advance(false)} />
        </>}
      {step > 0 && !fromReview ? <GoalButton label="Previous step" disabled={finishing} onPress={() => visit(step - 1)} /> : null}
    </View>
  </MealScreen>;
}
