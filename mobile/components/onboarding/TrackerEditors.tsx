import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { Icon, MultiChoiceField } from '@/components/ui';
import { SelectField } from './SelectField';
import { MealTimesEditor } from './MealTimesEditor';
import { Hours } from './TimeFields';
import { NutritionTargets } from './NutritionTargets';
import { GoalButton } from '@/components/growth/GoalButton';
import { emptyFood, emptyWork, emptyWorkout, reviewedFoodExclusions,
  type PreferenceKey, type TrackerPreferences, type WorkHours } from '@/lib/trackerPreferences';

const week = [1, 2, 3, 4, 5, 6, 0].map((value, index) => ({ value, label: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index] }));

export function ToggleChoice({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onPress}
    style={[styles.choice, checked && styles.checked]}>
     {checked && <Icon name="check" size={16} color={palette.onPrimary} />}
    <Text style={[type.titleMd, { fontSize: 14 }, checked ? styles.checkedCopy : styles.copy]}>{label.charAt(0).toUpperCase() + label.slice(1)}</Text>
  </Pressable>;
}
export function PreferenceField({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.field}><Text style={[type.titleLg, styles.copy]}>{title}</Text>{children}</View>;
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
  return <View style={styles.days}>{week.map(({ value, label }) => {
    const checked = selected.includes(value);
    return <Pressable key={label} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }}
      style={[styles.day, checked && styles.checked]}
      onPress={() => onChange(checked ? selected.filter((day) => day !== value) : [...selected, value])}>
      <Text style={[type.titleMd, { fontSize: 14 }, checked ? styles.checkedCopy : styles.copy]}>{label.slice(0, 2)}</Text>
    </Pressable>;
  })}</View>;
}


export const sectionTitle: Record<PreferenceKey, string> = { work: 'Your usual week', meals: 'Food & nutrition', workouts: 'Workout preferences' };
const diets = ['vegetarian', 'vegan', 'pescatarian', 'dairy-free', 'gluten-free', 'halal'];
const allergyChoices = ['fish', 'shellfish', 'peanut', 'tree nuts', 'dairy', 'egg', 'soy', 'wheat/gluten', 'sesame'];
export function TrackerEditor({ section, values, onChange, date, nutritionEditor, expandTimes, onMealTimesLayout }: {
  nutritionEditor?: ReactNode; expandTimes?: boolean; onMealTimesLayout?: (y: number) => void;
  section: PreferenceKey; values: TrackerPreferences; onChange: (values: TrackerPreferences) => void; date?: string;
}) {
  const [overridesOpen, setOverridesOpen] = useState(false);
  const [weekday, setWeekday] = useState(1);
  const [custom, setCustom] = useState('');
  const [customDiet, setCustomDiet] = useState('');
  const [showDietInput, setShowDietInput] = useState(false);
  const [showAllergies, setShowAllergies] = useState(false);
  const [addingFood, setAddingFood] = useState(false);
  const [lastDays, setLastDays] = useState([1, 3, 5]);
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
        <SelectField label="Work pattern" value={work.mode} onChange={(mode) => update({ mode, shared: mode === 'regular' ? shared : work.shared })}
          options={[{ value: 'regular', label: 'Regular hours' }, { value: 'shifts', label: 'Shifts' }, { value: 'flexible', label: 'Flexible' }]} />
        {work.mode !== 'shifts' ? <PreferenceField title="Usual workdays">
          <WeekdayChoices selected={work.days} onChange={(days) => update({ days })} />
          {work.shared ? <Hours value={shared} change={(next) => update({ shared: next })} /> : <PreferenceNote>Hours vary.</PreferenceNote>}
          {work.mode === 'flexible' ? <GoalButton label={work.shared ? 'Leave times open' : 'Set times'}
            onPress={() => update({ shared: work.shared ? null : shared })} /> : null}
        </PreferenceField> : null}
      </> : null}
      {!date && work.mode !== 'shifts' && <GoalButton label={overridesOpen ? 'Close weekday hours' : 'Customise hours by weekday'} onPress={() => setOverridesOpen(!overridesOpen)} />}
      {(date || work.mode === 'shifts' || overridesOpen) && <PreferenceField title={date ? 'Work hours for this date' : 'Hours by weekday'}>
        {!date ? <SelectField label="Weekday" value={weekday} options={week} onChange={setWeekday} /> : null}
        <Hours value={hours ?? shared} change={assign} />
        <ChoiceRow><GoalButton label="Use these hours" onPress={() => assign(hours ?? shared)} />
          <GoalButton label="Off" onPress={() => assign(null)} /><GoalButton label="Clear override" onPress={() => assign(undefined)} /></ChoiceRow>
        <PreferenceNote>{hours === null ? 'Off' : hours ? 'Custom hours' : work.mode === 'shifts' ? 'Shift unassigned' : 'Usual hours'}</PreferenceNote>
      </PreferenceField>}
    </>;
  }
  if (section === 'meals') {
    const meals = values.meals ?? emptyFood;
    const update = (change: Partial<typeof meals>) => onChange({ ...values, meals: { ...meals, ...(Object.hasOwn(change, 'mealTimes') ? {} : { timesOnly: undefined }), ...change } });
    const exclusions = meals.exclusions ?? [];
    const dislikes = meals.dislikes ?? [];
    const avoid = (name: string) => update({ exclusions: exclusions.includes(name) ? exclusions.filter((item) => item !== name) : [...exclusions, name] });
    return <>
      <PreferenceField title="Dietary preferences">
        <ChoiceRow>{[...new Set([...diets, ...meals.diet])].map((diet) => <ToggleChoice key={diet} label={diet}
          checked={meals.diet.includes(diet)} onPress={() => update({
            diet: meals.diet.includes(diet) ? meals.diet.filter((item) => item !== diet) : [...meals.diet, diet],
            replacesProfileDiet: true,
          })} />)}
          <Pressable style={styles.choice} accessibilityRole="button" accessibilityState={{ expanded: showDietInput }}
            onPress={() => setShowDietInput(!showDietInput)}>
            <Icon name={showDietInput ? 'close' : 'plus'} size={16} />
            <Text style={[type.titleMd, styles.copy]}>{showDietInput ? 'Close' : 'Add preference'}</Text>
          </Pressable>
        </ChoiceRow>
        {showDietInput && <PreferenceText label="Other dietary preference" value={customDiet} onChange={setCustomDiet} />}
        {showDietInput && !!customDiet.trim() && <GoalButton label="Add to preferences" onPress={() => {
          update({ diet: [...new Set([...meals.diet, customDiet.trim().toLowerCase()])], replacesProfileDiet: true });
          setCustomDiet('');
          setShowDietInput(false);
        }} />}
      </PreferenceField>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAllergies }} style={styles.foodToggle}
        onPress={() => setShowAllergies(!showAllergies)}>
        <Text style={[type.titleLg, styles.copy]}>Allergies</Text>
        <Text style={[type.bodyMd, styles.note, { flex: 1, textAlign: 'right' }]}>
          {showAllergies ? 'Done' : meals.allergies?.join(', ') || 'Add allergies'}
        </Text>
        <Icon name={showAllergies ? 'close' : 'plus'} size={16} />
      </Pressable>
      {showAllergies && <MultiChoiceField label="Food allergies" value={meals.allergies ?? []} suggestions={allergyChoices} allowCustom
        customPlaceholder="Add allergy" onChange={(allergies) => update({ allergies })} />}
      <PreferenceField title="Foods to avoid">
        <ChoiceRow>
          {dislikes.map((name) => <Pressable key={'dislike-' + name} accessibilityLabel={'Remove ingredient ' + name} accessibilityRole="button"
            style={[styles.choice, styles.filled]} onPress={() => update({ dislikes: dislikes.filter((item) => item !== name) })}>
            <Text style={[type.titleMd, styles.copy]}>{name}</Text><Icon name="close" size={16} />
          </Pressable>)}
          {exclusions.map((food) => <Pressable key={food} accessibilityLabel={'Remove ' + food} accessibilityRole="button"
            style={[styles.choice, styles.filled]} onPress={() => avoid(food)}>
            <Text style={[type.titleMd, styles.copy]}>{food}</Text><Icon name="close" size={16} />
          </Pressable>)}
          {!exclusions.length && <ToggleChoice label={dislikes.length ? 'No other foods' : 'None'} checked={meals.exclusions?.length === 0} onPress={() => update({ exclusions: [] })} />}
          <Pressable style={styles.choice} accessibilityRole="button" onPress={() => setAddingFood(!addingFood)}>
            <Icon name={addingFood ? 'close' : 'plus'} size={16} /><Text style={[type.titleMd, styles.copy]}>{addingFood ? 'Close' : 'Add food'}</Text>
          </Pressable>
        </ChoiceRow>
        {addingFood ? <>
          <ChoiceRow>{reviewedFoodExclusions.slice(0, 10).map((food) => <ToggleChoice key={food} label={food}
            checked={exclusions.includes(food)} onPress={() => avoid(food)} />)}</ChoiceRow>
          <PreferenceText label="Other food to avoid" value={custom} onChange={setCustom} />
          <GoalButton label="Add to list" disabled={!custom.trim()} onPress={() => {
            update({ exclusions: [...new Set([...exclusions, custom.trim().toLowerCase()])] }); setCustom(''); setAddingFood(false);
          }} />
        </> : null}
      </PreferenceField>
      <View style={styles.split}>
        <View style={styles.column}>
          <Text style={[type.titleLg, styles.copy]}>Servings per meal</Text>
          <View style={styles.stepper}>
            {[-1, 0, 1].map((step) => step === 0 ?
              <Text key={step} style={[type.headlineLg, styles.copy]}>{meals.servings}</Text> :
              <Pressable key={step} accessibilityRole="button" accessibilityLabel={step > 0 ? 'Increase servings' : 'Decrease servings'}
                disabled={step > 0 ? meals.servings >= 12 : meals.servings <= 1} style={styles.step}
                onPress={() => update({ servings: meals.servings + step })}>
                <Text style={[type.headlineLg, styles.copy]}>{step > 0 ? '+' : '−'}</Text>
              </Pressable>)}
          </View>
        </View>
        <View style={styles.column}>
          <SelectField stacked label="Cooking time" value={meals.minutes} onChange={(minutes) => update({ minutes })}
            options={[...new Set([15, 20, 30, 45, 60, 90, meals.minutes])].sort((a,b) => a - b).map((value) => ({ value, label: 'Up to ' + value + ' min' }))} />
        </View>
      </View>
      <PreferenceNote>Each recipe makes {meals.servings} {meals.servings === 1 ? 'portion' : 'portions'}. Groceries cover the whole batch. Your diary counts only what you eat.</PreferenceNote>
      <View onLayout={onMealTimesLayout && ((event) => onMealTimesLayout(event.nativeEvent.layout.y))}>
        <MealTimesEditor expanded={expandTimes} times={meals.mealTimes} onChange={(mealTimes) => update({ mealTimes })} />
      </View>
      {nutritionEditor ?? <NutritionTargets targets={meals.targets} targetGoal={meals.targetGoal} onChange={(targets, targetGoal) => update({ targets, targetGoal })} />}
    </>;
  }
  const workout = values.workouts ?? emptyWorkout;
  const update = (change: Partial<typeof workout>) => onChange({ ...values, workouts: { ...workout, ...change } });
  const types = [{ key: 'gym', label: 'Gym', icon: 'gym' }, { key: 'calisthenics', label: 'Home', icon: 'home' },
    { key: 'cardio', label: 'Cardio', icon: 'pulse' }, { key: 'cycling', label: 'Cycling', icon: 'bike' },
    { key: 'yoga', label: 'Yoga', icon: 'yoga' }] as const;
  const varies = !workout.weekdays.length;
  return <>
    <SelectField label="Main goal" value={workout.goal} onChange={(goal) => update({ goal })}
      options={[{ value: 'strength', label: 'Build strength' }, { value: 'endurance', label: 'Improve endurance' }, { value: 'momentum', label: 'Stay consistent' }]} />
    <PreferenceField title="Workout types">
      <View style={styles.days}>{types.map(({ key, label, icon }) => {
        const selected = workout.categories.includes(key);
        return <Pressable key={key} style={[styles.tile, selected && styles.filled]} accessibilityRole="checkbox"
          accessibilityState={{ checked: selected }} accessibilityLabel={label} onPress={() => update({ categories: selected
            ? workout.categories.filter((item) => item !== key) : [...workout.categories, key] })}>
          <View style={styles.tickRow}><View style={[styles.tick, selected && styles.checked]}>
            {selected ? <Icon name="check" size={14} color={palette.onPrimary} /> : null}
          </View></View>
          <Icon name={icon} size={26} />
          <Text style={[type.titleMd, styles.copy, { fontSize: 13, letterSpacing: -0.4 }]}>{label}</Text>
        </Pressable>;
      })}</View>
      {!workout.categories.length && <PreferenceNote>Choose at least one workout type.</PreferenceNote>}
    </PreferenceField>
    <PreferenceField title="Usual days">
      <WeekdayChoices selected={workout.weekdays} onChange={(weekdays) => update({ weekdays })} />
      <Pressable style={styles.variable} accessibilityRole="checkbox" accessibilityState={{ checked: varies }}
        onPress={() => { if (!varies) setLastDays(workout.weekdays); update({ weekdays: varies ? lastDays : [] }); }}>
        <View style={[styles.tick, varies && styles.checked]}>{varies && <Icon name="check" size={16} color={palette.onPrimary} />}</View>
        <Text style={[type.bodyMd, styles.note]}>My days vary</Text>
      </Pressable>
    </PreferenceField>
    <SelectField label="Time per session" value={workout.minutes} onChange={(minutes) => update({ minutes })}
      options={[15, 20, 25, 30, 35, 40, 45, 60].map((value) => ({ value, label: value + ' min' }))} />
  </>;
}

const styles = StyleSheet.create({
  field: { gap: 12, paddingVertical: 14, borderTopWidth: 1, borderColor: palette.outlineVariant },
  days: { flexDirection: 'row', gap: 5, flexWrap: 'wrap' },
  day: { flex: 1, minWidth: 32, minHeight: 46, justifyContent: 'center', alignItems: 'center', backgroundColor: palette.surfaceContainer, borderRadius: radii.sm },
  tile: { flexGrow: 1, flexBasis: 50, gap: 5, paddingVertical: 5, paddingHorizontal: 2, paddingBottom: 12, borderRadius: radii.sm, borderWidth: 1, borderColor: palette.outlineVariant },
  tickRow: { alignItems: 'flex-end' },
  variable: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  tick: { width: 18, height: 18, borderRadius: 5, borderWidth: 1, borderColor: palette.primary, alignItems: 'center', justifyContent: 'center' },
  filled: { backgroundColor: palette.surfaceContainer, borderColor: palette.surfaceContainer },
  foodToggle: { flexDirection: 'row', minHeight: 48, gap: spacing.sm, alignItems: 'center' },
  split: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 14, borderTopWidth: 1, borderColor: palette.outlineVariant },
  column: { flex: 1, justifyContent: 'space-between', gap: 10 },
  stepper: { flexDirection: 'row', borderWidth: 1, borderColor: palette.primary, borderRadius: radii.pill, justifyContent: 'space-between', alignItems: 'center' },
  step: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 10, minHeight: 42, justifyContent: 'center',
    borderRadius: radii.pill, borderColor: palette.primary, borderWidth: 1 },
  checked: { backgroundColor: palette.primary, borderColor: palette.primary },
  checkedCopy: { color: palette.onPrimary },
  copy: { color: palette.onSurface },
  note: { color: palette.onSurfaceVariant },
  input: { minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radii.md, backgroundColor: palette.surfaceContainerLow, color: palette.onSurface },
});
