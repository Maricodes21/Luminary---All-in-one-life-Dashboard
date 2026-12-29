import { useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { SetupFrame } from '@/components/onboarding/SetupFrame';
import { SelectField } from '@/components/onboarding/SelectField';
import { GoalButton } from '@/components/growth/GoalButton';
import { NumberField, Icon } from '@/components/ui';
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
import { BillFields } from '@/components/onboarding/BillFields';
import { WindowEditor } from '@/components/onboarding/WindowEditor';
import { habitCategories, habitPresets } from '@/lib/habitPresets';
import { windowGroups, usualWorkdays, windowTime } from '@/lib/dayWindows';
import { setupBills, type BillType, type BudgetSetup, type StarterHabit } from '@/lib/budgetLedger';

const steps = ['work', 'meals', 'workouts', 'habits', 'budget', 'review'] as const;
const headings = { ...sectionTitle, meals: 'Meals & nutrition', workouts: 'Workouts', habits: 'Habits', budget: 'Plan your month', review: 'Review your setup' };
const defaults = { work: emptyWork, meals: { ...emptyFood, targets: null }, workouts: emptyWorkout };
const starterHabits = ['Drink water', 'Take a walk', 'Read', 'Journal', 'Stretch', 'Read 10 pages', 'Take a screen break'];
function budgetFields(source?: BudgetSetup) {
  return {
    income: source?.incomeCents == null ? '' : String(source.incomeCents / 100),
    bills: setupBills(source).map((bill) => ({ id: bill.id, name: bill.name, amount: String(bill.amountCents / 100),
      dueDay: bill.dueDay, category: (bill.category ?? 'Other') as BillType })),
    goalName: source?.goal?.name ?? '', goalTarget: source?.goal ? String(source.goal.targetCents / 100) : '',
    goalMonthly: source?.goal?.monthlyCents == null ? '' : String(source.goal.monthlyCents / 100),
  };
}
const intro = {
  work: 'Your usual week', meals: 'Meals & Nutrition', workouts: 'How do you like to train?',
  habits: 'Make room for your habits', budget: 'Plan your month', review: 'Review your setup',
};
const subtitles = {
  work: 'Choose your workdays and hours. Plan shows a Work window on those days.', meals: 'Tell us what works for your kitchen.',
  workouts: 'We’ll use this when you create a plan.', habits: 'Set your daily windows for Habits and Plan. You can add habits later.',
  budget: 'Add the amounts you know. You can fill in the rest later.', review: '',
};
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
  const [habits, setHabits] = useState(() => draft.habits.map((item) => item.window === 'afternoon' ? { ...item, window: 'day' } : item));
  const [panel, setPanel] = useState('');
  const [habitName, setHabitName] = useState('');
  const [habitDays, setHabitDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [window, setWindow] = useState<StarterHabit['window']>('evening');
  const [budget, setBudget] = useState(() => budgetFields(draft.budget));
  const updateBill = (id: string, change: Partial<typeof budget.bills[number]>) => setBudget({
    ...budget, bills: budget.bills.map((bill) => bill.id === id ? { ...bill, ...change } : bill),
  });
  const [error, setError] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [fromReview, setFromReview] = useState(false);
  const lock = useRef(false);
  const section = steps[step];

  function visit(next: number) {
    setError('');
    setPanel('');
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
        if (!parsed.success) {
          setError(section === 'workouts' ? 'Choose at least one workout type.' :
            section === 'meals' ? 'Review the targets and foods to avoid.' : 'Check your selections and use valid 24-hour times.');
          return;
        }
        if (section === 'work') {
          const work = preferenceSchemas.work.parse(tracker.work ?? defaults.work);
          confirmed.preferences.work = work;
          if (window === 'work') {
            const days = usualWorkdays(work);
            if (days.length) setHabitDays(days); else setWindow('morning');
          }
        } else if (section === 'meals') confirmed.preferences.meals = preferenceSchemas.meals.parse(tracker.meals ?? defaults.meals);
        else confirmed.preferences.workouts = preferenceSchemas.workouts.parse(tracker.workouts ?? defaults.workouts);
      } else if (!fromReview) {
        delete confirmed.preferences[section];
        setTracker(confirmed.preferences);
      } else setTracker(draft.preferences);
    } else if (section === 'habits' && save) {
      if (tracker.work) {
        const parsed = preferenceSchemas.work.safeParse(tracker.work);
        if (!parsed.success) { setError('Check the start and end times in Edit windows.'); return; }
        confirmed.preferences.work = parsed.data;
      }
      if (panel === 'custom' && habitName.trim()) { setError('Choose Add habit to include your new habit.'); return; }
      if (editing) { setError('Save the schedule or cancel the edit before continuing.'); return; }
      confirmed.habits = habits;
    } else if (section === 'budget' && save) {
      const incomeCents = cents(budget.income);
      for (const bill of budget.bills) {
        const amountCents = cents(bill.amount);
        if (!amountCents || !bill.name.trim()) { setError('Add a name and amount for each bill, or remove the empty one.'); return; }
      }
      const targetCents = cents(budget.goalTarget);
      const monthlyCents = cents(budget.goalMonthly);
      const result: BudgetSetup = {};
      if (incomeCents === null || targetCents === null || monthlyCents === null ||
        ((budget.goalName || targetCents != null || monthlyCents != null) && (!budget.goalName.trim() || !targetCents))) {
        setError('Check the amounts and add a name for each bill or savings goal.'); return;
      }
      if (incomeCents != null) result.incomeCents = incomeCents;
      if (budget.bills.length) result.bills = budget.bills.map((bill) => ({
        id: bill.id, category: bill.category, dueDay: bill.dueDay, name: bill.name.trim(), amountCents: cents(bill.amount)!,
      }));
      if (targetCents && budget.goalName.trim()) result.goal = {
        id: draft.budget?.goal?.id ?? makeUuid(), name: budget.goalName.trim(), targetCents, monthlyCents: monthlyCents ?? undefined,
      };
      confirmed.budget = Object.keys(result).length ? result : undefined;
    } else if (!save) {
      if (section === 'habits') {
        if (!fromReview) confirmed.habits = [];
        setHabits(confirmed.habits);
        setTracker(confirmed.preferences);
        setHabitName('');
      }
      if (section === 'budget') {
        if (!fromReview) delete confirmed.budget;
        setBudget(budgetFields(confirmed.budget));
      }
    }
    const next = fromReview ? 5 : Math.min(5, step + 1);
    updateDraft({ ...confirmed, step: next });
    setFromReview(false);
    setError('');
    if (next === 5 && !Object.keys(confirmed.preferences).length && !confirmed.habits.length && !confirmed.budget) void finish(confirmed);
    else { setPanel(''); setStep(next); }
  }

  const addHabit = (name: string) => {
    const title = name.trim();
    if (habits.some((habit) => habit.name.toLowerCase() === title.toLowerCase())) { setError('This habit is already in your week. Choose Move to change it.'); return; }
    setError('');
    if (!title || !habitDays.length) return;
    setHabits([...habits, { id: makeUuid(), name: title, days: habitDays, window }]);
    setHabitName('');
  };

  const editing = habits.find((habit) => habit.id === panel);
  const work = tracker.work;
  const workdays = usualWorkdays(work);
  const windows = windowGroups(work).filter((item) => item.id !== 'anytime' || habits.some((h) =>
    h.window === 'anytime' || (h.window === 'work' && !workdays.length))).map((item) => ({ ...item, value: item.id, label: item.name }));
  const chooseWindow = (id: string) => {
    setWindow(id);
    if (!editing || id === 'work') setHabitDays(id === 'work' ? workdays : [1,2,3,4,5,6,0]);
  };
  const back = fromReview ? () => advance(false) : step > 0 ? () => visit(step - 1) : router.canGoBack() ? () => router.back() : undefined;
  return <SetupFrame step={step} title={intro[section]} subtitle={subtitles[section]} onBack={back}
    skip={section !== 'review' ? <Pressable style={{ minHeight: 44, justifyContent: 'center' }} accessibilityRole="button"
      disabled={finishing} onPress={() => advance(false)}>
      <Text style={[type.titleMd, { color: palette.primary }]}>{fromReview ? 'Cancel' : 'Do this later'}</Text>
    </Pressable> : null}
    footer={<>
      {error ? <Text accessibilityRole="alert" style={[type.bodySm, { color: palette.error }]}>{error}</Text> : null}
      {section === 'review' ? <GoalButton label={finishing ? 'Opening Today' : 'Open Today'} primary disabled={finishing} onPress={() => void finish(draft)} />
        : <GoalButton label={fromReview ? 'Save changes' : ['Next: Meals', 'Next: Workouts', 'Next: Habits', 'Next: Budget', 'Review setup'][step]}
            primary disabled={finishing} onPress={() => advance(true)} />}
    </>}>
    {section === 'work' || section === 'meals' || section === 'workouts' ? (
      <TrackerEditor key={section} section={section as PreferenceKey} values={tracker} onChange={setTracker} />
    ) : null}
    {section === 'work' && <PreferenceField title="Your daily windows">
      <PreferenceNote>These times also appear in Habits and Plan. Edit them in the Habits step.</PreferenceNote>
      {windows.map((item) => <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
        <Icon name={item.icon} size={19} />
        <Text style={[type.titleMd, { color: palette.primary, flex: 1 }]}>{item.name}</Text>
        <PreferenceNote>{windowTime(item) || 'Varies by day'}</PreferenceNote>
      </View>)}
    </PreferenceField>}
    {section === 'habits' ? <>
      <GoalButton label={panel === 'windows' ? 'Done editing windows' : 'Edit windows'} onPress={() => setPanel(panel === 'windows' ? '' : 'windows')} />
      {panel === 'windows' && <WindowEditor values={tracker} onChange={(next) => {
        setTracker(next);
        if (!windowGroups(next.work).some((group) => group.id === window)) setWindow('morning');
      }} used={habits.map((habit) => habit.window)} />}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {(['pick', 'custom'] as const).map((item) => <Pressable key={item} accessibilityRole="button"
          style={{ flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', minHeight: 46,
            borderColor: palette.primary, borderWidth: 1, borderRadius: radii.sm, backgroundColor: panel === item ? palette.surfaceContainer : palette.surface }}
          onPress={() => setPanel(panel === item ? '' : item)}>
          <Icon name="plus" size={18} /><Text style={[type.titleMd, { color: palette.primary, flexShrink: 1 }]}>{item === 'pick' ? 'Pick habits' : 'Add your own'}</Text>
        </Pressable>)}
      </View>
      {panel && panel !== 'windows' ? <PreferenceField title={editing?.name ?? 'When does it fit?'}>
        <SelectField label="Time window" value={window} options={windows} onChange={chooseWindow} />
        <WeekdayChoices selected={habitDays} onChange={setHabitDays} />
        {!habitDays.length && <PreferenceNote>Choose at least one day.</PreferenceNote>}
        {panel === 'pick' ? <ChoiceRow>{[...new Set([...habitCategories.flatMap((category) => {
          const group = habitPresets[category];
          return group.timeWindow === window ? group.names.slice(0, 4) : [];
        }), ...starterHabits])].map((name) => <GoalButton key={name} label={name}
          disabled={!habitDays.length || habits.some((habit) => habit.name.toLowerCase() === name.toLowerCase())}
          onPress={() => addHabit(name)} />)}</ChoiceRow> : panel === 'custom' ? <>
          <PreferenceText label="Custom habit" value={habitName} onChange={setHabitName} />
          <GoalButton label="Add habit" disabled={!habitName.trim() || !habitDays.length} onPress={() => addHabit(habitName)} />
        </> : editing ? <>
          <GoalButton label="Save schedule" disabled={!habitDays.length} onPress={() => {
            setHabits(habits.map((habit) => habit.id === panel ? { ...habit, days: habitDays, window } : habit)); setPanel('');
          }} />
          <GoalButton label={'Remove ' + editing.name} onPress={() => { setHabits(habits.filter((habit) => habit.id !== panel)); setPanel(''); }} />
        </> : null}
        <GoalButton label={editing ? "Cancel edit" : "Done"} onPress={() => setPanel('')} />
      </PreferenceField> : null}
      {windows.map((item) => {
        const { value, label, icon } = item;
        const group = habits.filter((habit) => habit.window === value || (value === 'anytime' && habit.window === 'work' && !workdays.length));
        return <View key={value} style={{ backgroundColor: palette.surfaceContainer, borderRadius: radii.md, paddingHorizontal: 14, paddingVertical: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
            <Icon name={icon} /><Text style={[type.headlineMd, { color: palette.primary, flex: 1 }]}>{label}</Text>
            {item.start ? <PreferenceNote>{windowTime(item)}</PreferenceNote> : null}
          </View>
          {group.map((habit) => <Pressable key={habit.id} accessibilityRole="button" accessibilityLabel={'Move ' + habit.name}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8, borderTopWidth: 1, borderColor: palette.outlineVariant }}
            onPress={() => { setPanel(habit.id); setWindow(value); setHabitDays(habit.days); }}>
            <Text style={[type.titleMd, { flex: 1, color: palette.primary }]}>{habit.name}</Text>
            <PreferenceNote>Move  ›</PreferenceNote>
          </Pressable>)}
          {!group.length && <Pressable accessibilityRole="button" accessibilityLabel={'Add to ' + label}
            style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => {
              chooseWindow(value); setPanel('pick');
            }}><PreferenceNote>＋ Add habit</PreferenceNote></Pressable>}
        </View>;
      })}
    </> : null}
    {section === 'budget' ? <>
      <PreferenceField title="Expected income"><NumberField label="Monthly income" unit="R" showStepper={false} value={budget.income} onChangeText={(income) => setBudget({ ...budget, income })} /></PreferenceField>
      <PreferenceField title="Monthly bills">
        {budget.bills.map((bill, i) => <View key={bill.id} style={{ gap: 10, borderTopWidth: 1, borderColor: palette.outlineVariant, paddingTop: 12 }}>
          <PreferenceText label="Bill name" value={bill.name} onChange={(name) => updateBill(bill.id, { name })} />
          <NumberField label="Bill amount" unit="R" showStepper={false} value={bill.amount} onChangeText={(amount) => updateBill(bill.id, { amount })} />
          <BillFields category={bill.category} day={bill.dueDay} setCategory={(category) => updateBill(bill.id, { category })}
            setDay={(dueDay) => updateBill(bill.id, { dueDay })} />
          <GoalButton label={'Remove ' + (bill.name || 'bill ' + (i + 1))}
            onPress={() => setBudget({ ...budget, bills: budget.bills.filter((item) => item.id !== bill.id) })} />
        </View>)}
        <GoalButton label={budget.bills.length ? 'Add another bill' : 'Add bill'} onPress={() => setBudget({ ...budget,
          bills: [...budget.bills, { id: makeUuid(), name: '', amount: '', dueDay: 1, category: 'Other' }] })} />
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
        const isSet = index < 3 ? draft.preferences[item as PreferenceKey] : item === 'habits' ? draft.habits.length || draft.preferences.work?.windows : draft.budget;
        if (!isSet || item === 'review') return null;
        const { meals, workouts, work } = draft.preferences;
        const summary = {
          work: work?.mode === 'shifts' ? 'Shift schedule' : work?.days.length ? work.days.length + (work.days.length === 1 ? ' workday' : ' workdays') : 'No usual workdays',
          meals: meals ? [meals.servings + (meals.servings === 1 ? ' serving per meal' : ' servings per meal'),
            meals.minutes + ' min', meals.targets?.calories ? meals.targets.calories + ' kcal/day' : ''].filter(Boolean).join(' · ') : '',
          workouts: workouts ? (workouts.weekdays.length ? workouts.weekdays.length + (workouts.weekdays.length === 1 ? ' day' : ' days') : 'Flexible days') + ' · ' + workouts.minutes + ' min' : '',
          habits: [windows.map((w) => w.name).join(', '), ...draft.habits.map((habit) => habit.name)].join(' · '),
          budget: [draft.budget?.incomeCents != null && 'Income', ...setupBills(draft.budget).map((bill) => bill.name), draft.budget?.goal?.name].filter(Boolean).join(' · '),
        };
        return <Pressable key={item} accessibilityRole="button" onPress={() => { setFromReview(true); visit(index); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 15, borderRadius: radii.md, backgroundColor: palette.surfaceContainer }}>
          <View style={{ flex: 1, gap: 5 }}><Text style={[type.titleLg, { color: palette.primary }]}>{headings[item]}</Text>
            <PreferenceNote>{summary[item]}</PreferenceNote></View>
          <Text style={[type.titleMd, { color: palette.primary }]}>Edit  ›</Text>
        </Pressable>;
      })}
    </> : null}
  </SetupFrame>;
}
