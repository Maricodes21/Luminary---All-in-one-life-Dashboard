import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { MealScreen } from '@/components/meals/MealScreen';
import {
  AutocompleteField,
  ChoiceGroup,
  DateField,
  MultiChoiceField,
} from '@/components/ui';
import { BodyField, weightGoals } from '@/components/onboarding/BodyFields';
import { SelectField } from '@/components/onboarding/SelectField';
import { ageOnDate } from '@/lib/meals/state';
import type { EstimateGoal } from '@/lib/nutrition';
import { estimateDailyTargets } from '@/lib/targetEstimate';
import { emptyFood } from '@/lib/trackerPreferences';
import { parseRequiredNumber } from '@/lib/meals/formNumbers';
import type { NutritionProfile } from '@/lib/meals/types';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

const activities: NutritionProfile['activityLevel'][] = ['low', 'moderate', 'high'];
const sexes: NutritionProfile['biologicalSex'][] = ['female', 'male'];
const activityOptions = activities.map((value) => ({ value, label: value }));
const sexOptions = sexes.map((value) => ({ value, label: value }));
const dietChoices = ['vegetarian', 'vegan', 'pescatarian', 'gluten-free', 'dairy-free', 'halal'];
const allergyChoices = [
  'fish',
  'shellfish',
  'peanut',
  'tree nuts',
  'dairy',
  'egg',
  'soy',
  'wheat/gluten',
  'sesame',
];
const ingredientSuggestions = [
  'mushroom',
  'coriander',
  'onion',
  'garlic',
  'tomato',
  'chili',
  'sesame',
];
const countryOptions = [
  { value: 'ZA', label: 'South Africa' },
  { value: 'GB', label: 'United Kingdom' },
  { value: 'US', label: 'United States' },
  { value: 'CA', label: 'Canada' },
];

export default function NutritionProfileScreen() {
  const router = useRouter();
  const user = useMealsStore(activeMealsUser);
  const updateProfile = useMealsStore((state) => state.updateProfile);
  const current = user?.profile;
  const [dateOfBirth, setDateOfBirth] = useState(current?.dateOfBirth ?? '');
  const [weight, setWeight] = useState(current?.weightKg?.toString() ?? '');
  const [height, setHeight] = useState(current?.heightCm?.toString() ?? '');
  const [sex, setSex] = useState<NutritionProfile['biologicalSex']>(
    current?.biologicalSex ?? 'female',
  );
  const [activity, setActivity] = useState<NutritionProfile['activityLevel']>(
    current?.activityLevel ?? 'moderate',
  );
  const savedGoal = useTrackerPreferences((s) => s.values.meals?.targetGoal);
  const [goal, setGoal] = useState<EstimateGoal>(savedGoal ?? current?.goal ?? 'maintain');
  const [diet, setDiet] = useState(current?.dietaryPreferences ?? []);
  const [allergies, setAllergies] = useState(current?.foodAllergies ?? []);
  const [dislikes, setDislikes] = useState((current?.dislikedIngredients ?? []).join(', '));
  const savedMinutes = useTrackerPreferences((s) => s.values.meals?.minutes);
  const [maxPrep, setMaxPrep] = useState(savedMinutes ?? current?.maxPrepMinutes ?? 60);
  const prepTimeOptions = [...new Set([15, 20, 30, 45, 60, 90, maxPrep])].sort((a,b) => a - b)
    .map((value) => ({ value, label: value + ' min' }));
  const [countryCode, setCountryCode] = useState(current?.countryCode ?? deviceCountry());
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!current) return;
    setDateOfBirth(current.dateOfBirth);
    setWeight(String(current.weightKg));
    setHeight(String(current.heightCm));
    setSex(current.biologicalSex);
    setActivity(current.activityLevel);
    setGoal(savedGoal ?? current.goal);
    setDiet(current.dietaryPreferences ?? []);
    setAllergies(current.foodAllergies ?? []);
    setDislikes((current.dislikedIngredients ?? []).join(', '));
    setMaxPrep(savedMinutes ?? current.maxPrepMinutes ?? 60);
    setCountryCode(current.countryCode ?? deviceCountry());
  }, [current, savedGoal, savedMinutes]);

  const estimate = dateOfBirth && height && weight ? estimateDailyTargets({
    weightKg: Number(weight), heightCm: Number(height), age: ageOnDate(dateOfBirth, new Date()), sex, activityLevel: activity, goal,
  }) : null;
  const save = () => {
    const weightKg = parseRequiredNumber(weight, 20, 500);
    const heightCm = parseRequiredNumber(height, 80, 260);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
      Number.isNaN(new Date(`${dateOfBirth}T12:00:00`).getTime())
    ) {
      setSaveError('Select your date of birth.');
      return;
    }
    if (!weightKg.valid || !heightCm.valid) {
      setSaveError('Enter a weight from 20 to 500 kg and a height from 80 to 260 cm.');
      return;
    }
    const maxPrepMinutes = maxPrep;
    if (!Number.isFinite(maxPrepMinutes) || maxPrepMinutes < 5 || maxPrepMinutes > 240) {
      setSaveError('Choose a maximum prep time from 5 to 240 minutes.');
      return;
    }
    const preferences = useTrackerPreferences.getState();
    if (!estimate?.targets) { setSaveError(estimate?.error ?? 'Check the measurements and goal.'); return; }
    // The existing profile API accepts only lose, maintain or gain. The exact
    // lean-bulk estimate and intent live in the same preferences as onboarding.
    if (preferences.values.meals || goal === 'lean') preferences.apply({ meals: {
      ...(preferences.values.meals ?? { ...emptyFood, exclusions: [] }), minutes: maxPrepMinutes, timesOnly: undefined,
      targets: goal === 'lean' ? estimate.targets : undefined, targetGoal: goal,
    } });
    updateProfile({
      dateOfBirth,
      biologicalSex: sex,
      activityLevel: activity,
      goal: goal === 'lean' ? 'gain' : goal,
      heightCm: heightCm.value,
      weightKg: weightKg.value,
      updatedAt: new Date().toISOString(),
      dietaryPreferences: diet,
      foodAllergies: allergies,
      dislikedIngredients: csv(dislikes),
      maxPrepMinutes,
      countryCode,
    });
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/meals');
  };

  return (
    <MealScreen
      title="Nutrition profile"
      subtitle="Your targets change when you do"
      action={
        <Pressable onPress={save} accessibilityRole="button" style={styles.save}>
          <Text style={[type.labelSm, { color: palette.onPrimary }]}>Save</Text>
        </Pressable>
      }
    >
      {saveError ? (
        <Text accessibilityRole="alert" style={[type.bodyMd, { color: palette.error }]}>
          {saveError}
        </Text>
      ) : null}
      <View style={styles.intro}>
        <Text style={[type.bodyMd, { color: palette.onSurfaceVariant }]}>
          Your current weight updates future targets and is added to your private measurement
          history. Saving replaces your current daily targets. Estimates are for adults aged 20+ outside pregnancy and breastfeeding.
        </Text>
      </View>

      <DateField
        label="Date of birth"
        value={dateOfBirth}
        onChange={setDateOfBirth}
        maximumDate={new Date()}
      />
      <View style={styles.measurementFields}>
        <BodyField field="weight" value={weight} onChange={setWeight} />
        <BodyField field="height" value={height} onChange={setHeight} />
      </View>
      <ChoiceGroup label="Biological sex" value={sex} options={sexOptions} onChange={setSex} />
      <ChoiceGroup
        label="Activity"
        value={activity}
        options={activityOptions}
        onChange={setActivity}
      />
      <SelectField label="Weight goal" value={goal} options={weightGoals} onChange={setGoal} />
      {estimate && <Text accessibilityLiveRegion="polite" style={[type.bodyMd, { color: palette.primary }]}>
        {estimate.targets ? 'BMI ' + estimate.bmi.toFixed(1) + ' · ' + estimate.targets.calories + ' kcal/day · ' +
          (estimate.adjustment ? Math.abs(estimate.adjustment) + (estimate.adjustment > 0 ? ' kcal surplus' : ' kcal deficit') : 'Maintenance') : estimate.error}
      </Text>}
      <ChoiceGroup
        label="Food region"
        value={countryCode}
        options={countryOptions}
        onChange={setCountryCode}
      />
      <MultiChoiceField
        label="Dietary preferences"
        value={diet}
        suggestions={dietChoices}
        onChange={setDiet}
        allowCustom
        customPlaceholder="Add dietary preference"
      />
      <MultiChoiceField
        label="Allergies"
        value={allergies}
        suggestions={allergyChoices}
        onChange={setAllergies}
        allowCustom
        customPlaceholder="Add allergy"
      />
      <AutocompleteField
        label="Ingredients to avoid"
        value={dislikes}
        onChangeText={setDislikes}
        suggestions={ingredientSuggestions}
        placeholder="mushroom, coriander"
      />
      <ChoiceGroup
        label="Maximum prep time (minutes)"
        value={maxPrep}
        options={prepTimeOptions}
        onChange={setMaxPrep}
      />

      {user?.measurements.length ? (
        <View style={styles.history}>
          <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Recent updates</Text>
          {user.measurements
            .slice(-3)
            .reverse()
            .map((measurement) => (
              <View key={measurement.id} style={styles.historyRow}>
                <Text style={[type.bodyMd, { color: palette.onSurface }]}>
                  {measurement.weightKg} kg
                </Text>
                <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
                  {new Date(measurement.measuredAt).toLocaleDateString()}
                </Text>
              </View>
            ))}
        </View>
      ) : null}
    </MealScreen>
  );
}

function csv(value: string) {
  return value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function deviceCountry() {
  return Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1]?.toUpperCase() ?? 'ZA';
}

const styles = StyleSheet.create({
  save: {
    height: 38,
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.primary,
    borderRadius: radii.sm,
  },
  intro: {
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  measurementFields: { gap: spacing.md },
  history: {
    gap: spacing.sm,
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
