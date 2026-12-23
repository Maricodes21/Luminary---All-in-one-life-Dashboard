import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { ChoiceGroup, NumberField } from '@/components/ui';
import { GoalButton } from '@/components/growth/GoalButton';
import { emptyFood, emptyWork, emptyWorkout, reviewedFoodExclusions,
  type PreferenceKey, type TrackerPreferences, type WorkHours } from '@/lib/trackerPreferences';

const week = [1, 2, 3, 4, 5, 6, 0].map((value, index) => ({ value, label: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index] }));

export function ToggleChoice({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress}
    style={[styles.choice, checked && styles.checked]}>
    <Text style={[type.labelMd, checked ? styles.checkedCopy : styles.copy]}>{label}</Text>
  </Pressable>;
}
export function PreferenceField({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.field}><Text style={[type.titleMd, styles.copy]}>{title}</Text>{children}</View>;
}
export function PreferenceText({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (text: string) => void; placeholder?: string }) {
  return <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder ?? label}
    placeholderTextColor={palette.onSurfaceVariant} style={[type.bodyMd, styles.input]} />;
}
export function ChoiceRow({ children }: { children: ReactNode }) { return <View style={styles.row}>{children}</View>; }
export function PreferenceNote({ children }: { children: ReactNode }) {
  return <Text style={[type.bodySm, styles.note]}>{children}</Text>;
}
export function WeekdayChoices({ selected, onChange }: { selected: readonly number[]; onChange: (selected: number[]) => void }) {
  return <ChoiceRow>{week.map(({ value, label }) => <ToggleChoice key={label} label={label} checked={selected.includes(value)}
    onPress={() => onChange(selected.includes(value) ? selected.filter((day) => day !== value) : [...selected, value])} />)}</ChoiceRow>;
}

function Hours({ value, change }: { value: WorkHours; change: (hours: WorkHours) => void }) {
  return <>
    <PreferenceText label="Start time" value={value.start} onChange={(start) => change({ ...value, start })} />
    <PreferenceText label="End time" value={value.end} onChange={(end) => change({ ...value, end })} />
    <PreferenceNote>{value.start > value.end ? 'Ends the next day.' : 'Use 24-hour times, for example 09:00.'}</PreferenceNote>
  </>;
}

export const sectionTitle: Record<PreferenceKey, string> = { work: 'Your usual week', meals: 'Food & nutrition', workouts: 'Workout preferences' };
const diets = ['vegetarian', 'vegan', 'dairy-free', 'gluten-free'] as const;
const targetLabels = [['calories', 'Energy (kcal)'], ['proteinG', 'Protein (g)'], ['carbsG', 'Carbohydrate (g)'], ['fatG', 'Fat (g)']] as const;

export function TrackerEditor({ section, values, onChange, date, estimate }: {
  section: PreferenceKey; values: TrackerPreferences; onChange: (values: TrackerPreferences) => void; date?: string; estimate?: () => void;
}) {
  const [weekday, setWeekday] = useState(1);
  const [custom, setCustom] = useState('');
  const [targetOpen, toggleTarget] = useState(values.meals?.targets != null);
  if (section === 'work') {
    const work = values.work ?? emptyWork;
    const shared = work.shared ?? { start: '09:00', end: '17:00' };
    const update = (change: Partial<typeof work>) => onChange({ ...values, work: { ...work, ...change } });
    const hours = date ? work.overrides[date] : work.weekdays[weekday];
    const assign = (value: WorkHours | null | undefined) => {
      const next = { ...(date ? work.overrides : work.weekdays) };
      const key = date ?? String(weekday);
      if (value === undefined) delete next[key]; else next[key] = value;
      update(date ? { overrides: next } : { weekdays: next });
    };
    return <>
      {!date ? <>
        <ChoiceGroup label="Work pattern" value={work.mode} onChange={(mode) => update({ mode })}
          options={[{ value: 'regular', label: 'Regular hours' }, { value: 'shifts', label: 'Shifts' }, { value: 'flexible', label: 'Flexible' }]} />
        {work.mode !== 'shifts' ? <PreferenceField title="Usual workdays">
          <WeekdayChoices selected={work.days} onChange={(days) => update({ days })} />
          {work.shared ? <Hours value={shared} change={(next) => update({ shared: next })} /> : <PreferenceNote>Hours vary.</PreferenceNote>}
          {work.mode === 'flexible' ? <GoalButton label={work.shared ? 'Leave times open' : 'Set times'}
            onPress={() => update({ shared: work.shared ? null : shared })} /> : null}
        </PreferenceField> : null}
      </> : null}
      <PreferenceField title={date ? 'Work hours for this date' : 'Hours by weekday'}>
        {!date ? <ChoiceGroup label="Weekday" value={weekday} options={week} onChange={setWeekday} /> : null}
        <Hours value={hours ?? shared} change={assign} />
        <ChoiceRow><GoalButton label="Use these hours" onPress={() => assign(hours ?? shared)} />
          <GoalButton label="Off" onPress={() => assign(null)} /><GoalButton label="Clear override" onPress={() => assign(undefined)} /></ChoiceRow>
        <PreferenceNote>{hours === null ? 'Off' : hours ? 'Custom hours' : work.mode === 'shifts' ? 'Shift unassigned' : 'Usual hours'}</PreferenceNote>
      </PreferenceField>
    </>;
  }
  if (section === 'meals') {
    const meals = values.meals ?? emptyFood;
    const update = (change: Partial<typeof meals>) => onChange({ ...values, meals: { ...meals, ...change } });
    const exclusions = meals.exclusions ?? [];
    const avoid = (name: string) => update({ exclusions: exclusions.includes(name) ? exclusions.filter((item) => item !== name) : [...exclusions, name] });
    return <>
      <PreferenceField title="Dietary preferences"><ChoiceRow>{diets.map((diet) => <ToggleChoice key={diet} label={diet}
        checked={meals.diet.includes(diet)} onPress={() => update({ diet: meals.diet.includes(diet) ? meals.diet.filter((item) => item !== diet) : [...meals.diet, diet] })} />)}</ChoiceRow></PreferenceField>
      <PreferenceField title="Foods to avoid"><ChoiceRow>
        <ToggleChoice label="None" checked={meals.exclusions?.length === 0} onPress={() => update({ exclusions: [] })} />
        {[...new Set([...reviewedFoodExclusions.slice(0, 10), ...exclusions])].map((food) => <ToggleChoice key={food}
          label={food} checked={exclusions.includes(food)} onPress={() => avoid(food)} />)}
      </ChoiceRow>
        <PreferenceText label="Other food to avoid" value={custom} onChange={setCustom} />
        <GoalButton label="Add food" disabled={!custom.trim()} onPress={() => { avoid(custom.trim().toLowerCase()); setCustom(''); }} />
      </PreferenceField>
      <ChoiceGroup label="Servings to cook" value={meals.servings} onChange={(servings) => update({ servings })}
        options={[1, 2, 3, 4, 6].map((item) => ({ value: item, label: String(item) }))} />
      <ChoiceGroup label="Time available" value={meals.minutes} onChange={(minutes) => update({ minutes })}
        options={[15, 20, 30, 45, 60].map((item) => ({ value: item, label: item + ' min' }))} />
      <PreferenceField title="Nutrition targets">
        <PreferenceNote>{meals.targets ? 'Your chosen daily targets' : 'Totals only until you choose targets'}</PreferenceNote>
        <ChoiceRow><GoalButton label="Totals only" onPress={() => { update({ targets: null }); toggleTarget(false); }} />
          <GoalButton label="Enter targets" onPress={() => toggleTarget(!targetOpen)} />
          {estimate ? <GoalButton label="Estimate targets" onPress={estimate} /> : null}</ChoiceRow>
        {targetOpen ? targetLabels.map(([key, label]) => <NumberField key={key} label={label} value={meals.targets?.[key]?.toString() ?? ''}
          onChangeText={(text) => {
            const targets = { ...meals.targets };
            const numeric = Number(text.replace(',', '.'));
            if (Number.isFinite(numeric) && numeric > 0) targets[key] = numeric; else delete targets[key];
            update({ targets: Object.keys(targets).length ? targets : null });
          }} showStepper={false} />) : null}
      </PreferenceField>
    </>;
  }
  const workout = values.workouts ?? emptyWorkout;
  const update = (change: Partial<typeof workout>) => onChange({ ...values, workouts: { ...workout, ...change } });
  const types = [{ key: 'gym', label: 'Gym' }, { key: 'calisthenics', label: 'Home' }, { key: 'cardio', label: 'Cardio' },
    { key: 'cycling', label: 'Cycling' }, { key: 'yoga', label: 'Yoga' }] as const;
  return <>
    <PreferenceField title="Workout types"><ChoiceRow>{types.map(({ key, label }) => <ToggleChoice key={key} label={label}
      checked={workout.categories.includes(key)} onPress={() => update({ categories: workout.categories.includes(key)
        ? workout.categories.filter((item) => item !== key) : [...workout.categories, key] })} />)}</ChoiceRow></PreferenceField>
    <ChoiceGroup label="Main goal" value={workout.goal} onChange={(goal) => update({ goal })}
      options={[{ value: 'strength', label: 'Build strength' }, { value: 'endurance', label: 'Improve endurance' }, { value: 'momentum', label: 'Stay consistent' }]} />
    <PreferenceField title="Usual days"><WeekdayChoices selected={workout.weekdays} onChange={(weekdays) => update({ weekdays })} />
      <ToggleChoice label="My days vary" checked={!workout.weekdays.length} onPress={() => update({ weekdays: [] })} />
    </PreferenceField>
    <ChoiceGroup label="Time per session" value={workout.minutes} onChange={(minutes) => update({ minutes })}
      options={[20, 30, 35, 45].map((item) => ({ value: item, label: item + ' min' }))} />
  </>;
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: { paddingHorizontal: spacing.md, minHeight: 44, justifyContent: 'center',
    borderRadius: radii.pill, backgroundColor: palette.surfaceContainer },
  checked: { backgroundColor: palette.primary },
  checkedCopy: { color: palette.onPrimary },
  copy: { color: palette.onSurface },
  note: { color: palette.onSurfaceVariant },
  input: { minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radii.md, backgroundColor: palette.surfaceContainerLow, color: palette.onSurface },
});
