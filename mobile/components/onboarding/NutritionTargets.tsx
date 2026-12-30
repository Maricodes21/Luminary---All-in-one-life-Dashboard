import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import type { NutritionProfile } from '@/lib/meals/types';
import { ageOnDate } from '@/lib/meals/state';
import { estimateDailyTargets } from '@/lib/targetEstimate';
import type { BodyProfile, EstimateGoal } from '@/lib/nutrition';
import type { FoodPreferences } from '@/lib/trackerPreferences';
import { DateField, NumberField, Icon } from '@/components/ui';
import { GoalButton } from '@/components/growth/GoalButton';
import { BodyField, weightGoals as goals } from './BodyFields';
import { SelectField } from './SelectField';

const fields = [['calories', 'Energy (kcal)'], ['proteinG', 'Protein (g)'], ['carbsG', 'Carbohydrate (g)'], ['fatG', 'Fat (g)']] as const;
const activities = [{ value: 'low', label: 'Lightly active' }, { value: 'moderate', label: 'Moderately active' }, { value: 'high', label: 'Very active' }] as const;
const sexes = [{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }] as const;

export function NutritionTargets({ targets, targetGoal, onChange, editor }: {
  editor?: { expanded: boolean; profile?: NutritionProfile | null; onApply: (profile: NutritionProfile) => void };
  targetGoal?: EstimateGoal;
  targets: FoodPreferences['targets']; onChange: (targets: FoodPreferences['targets'], goal?: EstimateGoal) => void;
}) {
  const user = useMealsStore(activeMealsUser);
  const profile = editor?.profile ?? user?.profile;
  const [mode, setMode] = useState<'closed' | 'estimate' | 'manual'>(editor?.expanded ? 'estimate' : 'closed');
  const [birthDate, setBirthDate] = useState(profile?.dateOfBirth ?? '');
  const [height, setHeight] = useState(String(profile?.heightCm ?? ''));
  const [weight, setWeight] = useState(String(profile?.weightKg ?? ''));
  const [years, setYears] = useState(profile ? String(ageOnDate(profile.dateOfBirth, new Date())) : '');
  const age = editor ? (birthDate ? String(ageOnDate(birthDate, new Date())) : '') : years;
  const [sex, setSex] = useState<BodyProfile['sex'] | undefined>(profile?.biologicalSex);
  const [activityLevel, setActivity] = useState<BodyProfile['activityLevel'] | undefined>(profile?.activityLevel);
  const [goal, setGoal] = useState<EstimateGoal | undefined>(targetGoal ?? profile?.goal);
  const heightCm = Number(height.replace(',', '.'));
  const weightKg = Number(weight.replace(',', '.'));
  const estimate = height && weight && age && sex && activityLevel && goal
    ? estimateDailyTargets({ heightCm, weightKg, age: Number(age), sex, activityLevel, goal }) : null;
  const changed = estimate?.targets && fields.some(([key]) => estimate.targets[key] !== targets?.[key]);
  const chosen = targets ? 'Daily targets' + (targetGoal ? ' · ' + goals.find((item) => item.value === targetGoal)?.label : '') : targets === undefined && profile ? 'Profile' : 'Totals only';
  return <View style={styles.block}>
    <Pressable style={styles.row} accessibilityRole="button" accessibilityState={{ expanded: mode !== 'closed' }}
      onPress={() => setMode(mode === 'closed' ? 'estimate' : 'closed')}>
      <Text style={[type.titleLg, styles.label]}>{editor ? 'Edit nutrition profile' : 'Calorie & macro targets'}</Text>
      <Text style={[type.titleMd, styles.ink, { maxWidth: "50%" }]}>{chosen}</Text>
      <View style={{ transform: [{ rotate: mode === 'closed' ? '180deg' : '-90deg' }] }}><Icon name="back" size={16} /></View>
    </Pressable>
    <Text style={[type.bodySm, styles.note]}>{targets ? fields.map(([key], i) => targets[key] ? targets[key] + [' kcal', ' g protein', ' g carbs', ' g fat'][i] : '').filter(Boolean).join(' · ') + ' per day'
      : 'Optional. Tap to estimate daily targets or enter your own.'}</Text>
    {mode !== 'closed' ? <>
      <View style={styles.row}>
        {(['estimate', 'manual'] as const).map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: mode === item }}
          style={[styles.tab, mode === item && styles.active]} onPress={() => setMode(item)}>
          <Text style={[type.titleMd, { color: mode === item ? palette.onPrimary : palette.primary }]}>{item === 'estimate' ? 'Estimate' : 'Enter targets'}</Text>
        </Pressable>)}
      </View>
      {mode === 'estimate' ? <>
        <Text style={[type.bodySm, styles.note]}>For adults 20+ outside pregnancy and breastfeeding. {editor ? 'Saving your profile adds your weight to measurement history.' : 'Only the chosen goal and daily totals are saved here.'}</Text>
        <View style={styles.row}>
          <View style={styles.flex}><BodyField field="height" value={height} onChange={setHeight} /></View>
          <View style={styles.flex}><BodyField field="weight" value={weight} onChange={setWeight} /></View>
        </View>
        {editor ? <DateField label="Date of birth" value={birthDate} onChange={setBirthDate} maximumDate={new Date()} />
          : <BodyField field="age" value={age} onChange={setYears} />}
        <SelectField label="Sex for calculation" options={sexes} value={sex} onChange={setSex} />
        <SelectField label="Activity" options={activities} value={activityLevel} onChange={setActivity} />
        <SelectField label="Weight goal" options={goals} value={goal} onChange={setGoal} />
        <Text style={[type.bodySm, styles.note]}>{goal === 'lean' ? 'Lean bulk adds 5% to maintenance, up to 200 kcal a day. Pair it with strength training.'
          : goal === 'gain' ? 'Bulk adds 300 kcal a day. A larger surplus can increase fat gain as well as muscle.'
          : goal === 'maintain' ? 'Aim for your estimated daily energy use.'
          : goal === 'lose' ? 'Aim for up to 350 kcal below maintenance each day.'
          : 'Choose a goal to see your estimated deficit, maintenance or surplus.'}</Text>
        {estimate ? <View style={styles.result} accessibilityLiveRegion="polite">
          {estimate.targets ? <>
            <Text style={[type.bodyMd, styles.ink]}>Maintenance · {estimate.maintenanceCalories} kcal/day</Text>
            <Text style={[type.headlineMd, styles.ink]}>{estimate.targets.calories} kcal/day</Text>
            <Text style={[type.bodyMd, styles.ink]}>{estimate.adjustment === 0 ? 'Maintenance' : Math.abs(estimate.adjustment) + ' kcal daily ' + (estimate.adjustment > 0 ? 'surplus' : 'deficit')}</Text>
            <Text style={[type.bodyMd, styles.ink]}>{estimate.targets.proteinG} g protein · {estimate.targets.carbsG} g carbs · {estimate.targets.fatG} g fat</Text>
            <Text style={[type.bodySm, styles.note]}>Maintenance uses the 2023 Dietary Reference Intakes energy equations. Your actual needs may vary.</Text>
            {changed && targets ? <Text style={[type.bodySm, styles.note]}>Your saved targets stay active until you apply this estimate.</Text> : null}
            <GoalButton label="Use these targets" primary onPress={() => {
              if (editor && activityLevel && sex && goal) {
                editor.onApply({ ...profile, dateOfBirth: birthDate, biologicalSex: sex, activityLevel, heightCm, weightKg,
                  goal: goal === 'lean' ? 'gain' : goal, updatedAt: new Date().toISOString() });
              }
              onChange(estimate.targets, goal);
              setMode('closed');
            }} />
          </> : <Text accessibilityRole="alert" style={[type.bodyMd, styles.ink]}>{estimate.error}</Text>}
        </View> : <Text style={[type.bodySm, styles.note]}>Complete your stats and goal to preview your daily targets.</Text>}
      </> : fields.map(([key, label]) => <NumberField key={key} label={label} value={targets?.[key]?.toString() ?? ''}
        onChangeText={(text) => {
          const next = { ...targets };
          const numeric = Number(text.replace(',', '.'));
          if (Number.isFinite(numeric) && numeric > 0) next[key] = numeric; else delete next[key];
          onChange(Object.keys(next).length ? next : null);
        }} showStepper={false} />)}
      {profile && targets !== undefined && targetGoal !== 'lean' && <GoalButton label="Use saved profile" onPress={() => { onChange(undefined); setMode('closed'); }} />}
      <GoalButton label="Track totals only" onPress={() => { onChange(null); setMode('closed'); }} />
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  block: { gap: 12, paddingVertical: 16, borderTopWidth: 1, borderColor: palette.outlineVariant },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  flex: { flex: 1, minWidth: 0 },
  label: { flex: 1, color: palette.primary },
  ink: { color: palette.primary },
  note: { color: palette.onSurfaceVariant },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radii.sm, backgroundColor: palette.surfaceContainer },
  active: { backgroundColor: palette.primary },
  result: { backgroundColor: palette.surfaceContainer, padding: 16, borderRadius: radii.md, gap: 8 },
});
