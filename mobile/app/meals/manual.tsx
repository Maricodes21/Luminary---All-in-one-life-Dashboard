import { compatibleUnits, gramsInUnit, portionFactor, portionWeights } from '@/lib/meals/foodPortions';
import { foodRegion } from '@/lib/meals/foodRegion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { MealScreen } from '@/components/meals/MealScreen';
import { MealDescriptionAssist } from '@/components/meals/MealDescriptionAssist';
import { Icon } from '@/components/ui/Icon';
import { NumberField, SelectField } from '@/components/ui';
import { localDateKey, mealWindowFor } from '@/lib/meals/dates';
import type { DescribedMealDetails } from '@/lib/meals/descriptionNutrition';
import { parseOptionalNonnegative, parseRequiredNumber } from '@/lib/meals/formNumbers';
import { makeUuid } from '@/lib/meals/state';
import type { MealSource, MealType } from '@/lib/meals/types';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

const servingUnits = ['serving', 'meal', 'g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp', 'piece', 'slice'];

export default function ManualMealScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id?: string;
    describe?: string;
    name?: string;
    imageUri?: string;
    calories?: string;
    protein?: string;
    carbs?: string;
    fat?: string;
    providerId?: string;
    source?: string;
    sourceUrl?: string;
    retrievedAt?: string;
    notes?: string;
    quantity?: string;
    weights?: string;
    unit?: string;
    mealType?: string;
  }>();
  const user = useMealsStore(activeMealsUser);
  const existing = useMemo(
    () => user?.meals.find((meal) => meal.id === params.id),
    [params.id, user?.meals],
  );
  const addMeal = useMealsStore((state) => state.addMeal);
  const updateMeal = useMealsStore((state) => state.updateMeal);
  const [name, setName] = useState(params.name ?? existing?.name ?? '');
  const initialValues = [
    params.calories ?? existing?.nutrition.calories?.toString() ?? '',
    params.protein ?? existing?.nutrition.proteinG?.toString() ?? '',
    params.carbs ?? existing?.nutrition.carbsG?.toString() ?? '',
    params.fat ?? existing?.nutrition.fatG?.toString() ?? '',
  ];
  const [calories, setCalories] = useState(() => scaleNumberText(initialValues[0], 1));
  const [protein, setProtein] = useState(() => scaleNumberText(initialValues[1], 1));
  const [carbs, setCarbs] = useState(() => scaleNumberText(initialValues[2], 1));
  const [fat, setFat] = useState(() => scaleNumberText(initialValues[3], 1));
  const [quantity, setQuantity] = useState(
    params.quantity ?? existing?.servingQuantity?.toString() ?? '1',
  );
  const portionEdited = useRef(!!params.quantity || !!params.unit);
  const lastFill = useRef<DescribedMealDetails | null>(null);
  const [unit, setUnit] = useState(params.unit ?? existing?.servingUnit ?? 'serving');
  const [notes, setNotes] = useState(params.notes ?? existing?.notes ?? '');
  const [descriptionNotes, setDescriptionNotes] = useState('');
  const [mealType, setMealType] = useState<MealType>(
    isMealType(params.mealType) ? params.mealType : existing?.mealType ?? mealWindowFor(new Date()),
  );
  const imageUri = params.imageUri ?? existing?.imageUri;
  const [imageFailed, setImageFailed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => setImageFailed(false), [imageUri]);

  const weights = useMemo(
    () => portionWeights(params.providerId ?? existing?.providerId, params.weights),
    [params.providerId, params.weights, existing?.providerId],
  );
  const sourced = Boolean((params.source && params.source !== 'manual') || existing?.providerId || Object.keys(weights).length);
  const [editValues, setEditValues] = useState(!calories.trim());
  const units = compatibleUnits(params.unit ?? existing?.servingUnit ?? unit, weights);
  const amount = Number(quantity.replace(',', '.'));
  const grams = gramsInUnit(unit, weights);
  const equivalent = grams && amount > 0 && Number.isFinite(amount) ? amount * grams : null;
  const original = useRef<{
    size: number;
    values: string[];
  } | null>(amount > 0 ? { size: amount * portionFactor(unit, weights), values: initialValues } : null);

  // Keep the unrounded input as the reference until a nutrition field is edited.
  const changePortion = (next: string, nextUnit: string) => {
    portionEdited.current = true;
    if (!original.current && amount > 0 && Number.isFinite(amount)) {
      original.current = {
        size: amount * portionFactor(unit, weights),
        values: [calories, protein, carbs, fat],
      };
    }
    const nextAmount = Number(next.replace(',', '.'));
    if (original.current && nextAmount > 0 && Number.isFinite(nextAmount)) {
      const scale = nextAmount * portionFactor(nextUnit, weights) / original.current.size;
      const [energy, p, c, f] = original.current.values.map((value) => scaleNumberText(value, scale));
      setCalories(energy);
      setProtein(p);
      setCarbs(c);
      setFat(f);
    }
    setQuantity(next);
    setUnit(nextUnit);
  };

  const fill = (details: DescribedMealDetails) => {
    const previous = lastFill.current;
    lastFill.current = details;
    setName((value) => filledValue(value, previous?.name, details.name));
    setSaveError(null);
    if (!portionEdited.current) {
      setQuantity(details.quantity);
      setUnit(details.unit);
      original.current = null;
      setCalories((value) => filledNumber(value, previous?.nutrition?.calories, details.nutrition?.calories));
      setProtein((value) => filledNumber(value, previous?.nutrition?.proteinG, details.nutrition?.proteinG));
      setCarbs((value) => filledNumber(value, previous?.nutrition?.carbsG, details.nutrition?.carbsG));
      setFat((value) => filledNumber(value, previous?.nutrition?.fatG, details.nutrition?.fatG));
    }
    setDescriptionNotes([
      details.exclusions.length ? `Excluded: ${details.exclusions.join(', ')}` : '',
      details.sources.length ? `Catalogue matches: ${details.sources.join('; ')}` : '',
    ].filter(Boolean).join('\n'));
  };

  const save = () => {
    const calorieValue = parseRequiredNumber(calories.replace(',', '.'), 0, 100000);
    const quantityValue = parseRequiredNumber(quantity.replace(',', '.'), 0.001, 100000);
    const macros = [
      parseOptionalNonnegative(protein.replace(',', '.')),
      parseOptionalNonnegative(carbs.replace(',', '.')),
      parseOptionalNonnegative(fat.replace(',', '.')),
    ];
    if (!name.trim()) {
      setSaveError('Enter a food or meal name.');
      return;
    }
    if (!calories.trim() || !calorieValue.valid) {
      setEditValues(true);
      setSaveError('Enter calories as a number between 0 and 100,000.');
      return;
    }
    if (!quantityValue.valid || !unit.trim()) {
      setSaveError('Enter a positive quantity and choose a unit.');
      return;
    }
    if (macros.some((macro) => !macro.valid)) {
      setEditValues(true);
      setSaveError('Enter macros as zero or greater. Leave any unknown value blank.');
      return;
    }
    const now = new Date();
    const record = {
      name: name.trim(),
      localDate: existing?.localDate ?? localDateKey(now),
      consumedAt: existing?.consumedAt ?? now.toISOString(),
      timezone: existing?.timezone ?? currentTimezone(),
      mealType,
      servingQuantity: quantityValue.value,
      servingUnit: unit.trim(),
      nutrition: {
        calories: calorieValue.value,
        proteinG: macros[0].value,
        carbsG: macros[1].value,
        fatG: macros[2].value,
      },
      source: (existing?.source ??
        (isMealSource(params.source) ? params.source : 'manual')) as MealSource,
      providerId: existing?.providerId ?? params.providerId,
      notes:
        [
          notes.trim(),
          descriptionNotes,
          params.source === 'grounded_web' && params.sourceUrl
            ? `Nutrition source: ${params.sourceUrl}${params.retrievedAt ? ` (retrieved ${params.retrievedAt})` : ''}`
            : '',
        ]
          .filter(Boolean)
          .join('\n') || undefined,
      imageUri,
    };
    if (existing) updateMeal(existing.id, record);
    else addMeal({ id: makeUuid(), ...record });
    router.replace('/(tabs)/meals');
  };

  return (
    <MealScreen
      title={existing ? 'Edit meal' : sourced ? 'Review portion' : 'Enter meal details'}
      action={
        <Pressable onPress={save} style={styles.save} accessibilityRole="button">
          <Text style={[type.labelSm, { color: palette.onPrimary }]}>Save</Text>
        </Pressable>
      }
    >
      {saveError ? (
        <Text accessibilityRole="alert" style={[type.bodyMd, { color: palette.error }]}>
          {saveError}
        </Text>
      ) : null}
      {!params.id && !params.source ? (
        <MealDescriptionAssist locale={`en-${foodRegion()}`} initialOpen={params.describe === '1'} onFill={fill} />
      ) : null}
      {params.source === 'grounded_web' ? (
        <View style={styles.sourceBanner}>
          <Text style={[type.labelMd, { color: palette.onSurface }]}>
            Check this sourced estimate
          </Text>
          <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
            Nutrition was extracted from an online source, not invented by the model. Confirm the
            serving and values before saving.
          </Text>
          {params.sourceUrl ? (
            <Text style={[type.bodySm, { color: palette.primary }]} numberOfLines={2}>
              {params.sourceUrl}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Field
        label="Food or meal name"
        value={name}
        onChangeText={setName}
        placeholder="Chicken wrap"
      />
      <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Meal</Text>
      <View style={styles.typeRow}>
        {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((item) => (
          <Pressable
            key={item}
            onPress={() => setMealType(item)}
            style={[styles.typeButton, mealType === item && styles.active]}
            accessibilityRole="button"
            accessibilityState={{ selected: mealType === item }}
          >
            <Text
              style={[
                type.labelSm,
                { color: mealType === item ? palette.onPrimary : palette.onSurfaceVariant },
              ]}
            >
              {item[0].toUpperCase() + item.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>
      <NumberField
        label="Portion"
        value={quantity}
        onChangeText={(next) => changePortion(next, unit)}
        min={0.001}
        max={100000}
        step={unit === 'g' || unit === 'ml' ? 1 : unit === 'kg' || unit === 'l' ? 0.01 : 0.25}
        placeholder="1"
      />
      {sourced ? (
        <>
          <View style={styles.unitRow}>
            {units.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{ selected: option === unit }}
                onPress={() => changePortion(quantity, option)}
                style={[styles.unitButton, option === unit && styles.active]}
              >
                <Text style={[type.labelMd, { color: option === unit ? palette.onPrimary : palette.onSurface }]}>
                  {option === 'serving' && weights.serving ? 'Serving (' + weights.serving + ' g)' : option}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.portionSummary} accessibilityLiveRegion="polite">
            <Text style={[type.bodyMd, { color: palette.onSurface }]}>
              {amount > 0 ? quantity + ' ' + unit : 'Enter a portion'}
              {equivalent && unit !== 'g' ? ' ≈ ' + Number(equivalent.toFixed(2)) + ' g' : ''}
            </Text>
            <Text style={[type.headlineMd, { color: palette.onSurface }]}>
              {amount > 0 && calories.trim() && Number.isFinite(Number(calories.replace(',', '.'))) ? Math.round(Number(calories.replace(',', '.'))) + ' kcal' : '—'}
            </Text>
            <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
              {amount > 0 && [protein && macroLabel(protein, 'protein'), carbs && macroLabel(carbs, 'carbs'), fat && macroLabel(fat, 'fat')].filter(Boolean).join(' · ')}
            </Text>
            {equivalent && unit !== 'g' && equivalent >= 0.001 && equivalent <= 100000 ? (
              <Pressable
                onPress={() => changePortion(String(Number(equivalent.toFixed(6))), 'g')}
                accessibilityRole="button"
                style={{ minHeight: 44, justifyContent: 'center' }}
              >
                <Text style={[type.labelMd, { color: palette.primary }]}>Show same amount in grams</Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : (
        <SelectField
          label="Unit"
          value={unit}
          options={servingUnits}
          onChange={(value) => {
            portionEdited.current = true;
            original.current = null;
            setUnit(value);
          }}
          allowCustom
        />
      )}
      {sourced && (
        <Pressable
          onPress={() => setEditValues(!editValues)}
          accessibilityRole="button"
          accessibilityState={{ expanded: editValues }}
          style={styles.editValues}
        >
          <Text style={[type.labelMd, { color: palette.primary }]}>
            {editValues ? 'Hide nutrition fields' : 'Edit nutrition'}
          </Text>
        </Pressable>
      )}
      {(!sourced || editValues) && (
        <>
          <Field
            label="Calories"
            value={calories}
            onChangeText={(value) => { original.current = null; setCalories(value); }}
            placeholder="420"
            keyboardType="decimal-pad"
          />
          <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Nutrition (optional)</Text>
          <View style={styles.threeColumns}>
            <View style={styles.flex}>
              <Field
                label="Protein (g)"
                value={protein}
                onChangeText={(value) => { original.current = null; setProtein(value); }}
                placeholder="Unknown"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.flex}>
              <Field
                label="Carbs (g)"
                value={carbs}
                onChangeText={(value) => { original.current = null; setCarbs(value); }}
                placeholder="Unknown"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.flex}>
              <Field
                label="Fat (g)"
                value={fat}
                onChangeText={(value) => { original.current = null; setFat(value); }}
                placeholder="Unknown"
                keyboardType="decimal-pad"
              />
            </View>
          </View>
        </>
      )}
      <Field
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        placeholder="Sauce on the side, half portion..."
        multiline
      />
      {imageUri && !imageFailed ? (
        <Image
          source={{ uri: imageUri }}
          style={styles.photo}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/meals/camera',
              params: {
                purpose: 'attachment',
                returnId: params.id,
                returnName: name,
                returnCalories: calories,
                returnProtein: protein,
                returnCarbs: carbs,
                returnFat: fat,
                returnQuantity: quantity,
                returnUnit: unit,
                returnWeights: params.weights,
                returnMealType: mealType,
                returnNotes: [notes.trim(), descriptionNotes].filter(Boolean).join('\n'),
                returnProviderId: params.providerId,
                returnSource: params.source,
              },
            })
          }
          style={styles.cameraButton}
          accessibilityRole="button"
        >
          <Icon name="camera" size={20} color={palette.primary} />
          <Text style={[type.labelMd, { color: palette.onSurface }]}>
            {imageFailed ? 'Take another photo' : 'Take a photo'}
          </Text>
        </Pressable>
      )}
    </MealScreen>
  );
}

function Field({
  label,
  multiline,
  ...props
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'decimal-pad';
  multiline?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        multiline={multiline}
        style={[styles.input, multiline && styles.notes]}
        placeholderTextColor={palette.onSurfaceVariant}
      />
    </View>
  );
}

function isMealSource(value?: string): value is MealSource {
  return (
    value === 'manual' ||
    value === 'curated' ||
    value === 'usda' ||
    value === 'cofid' ||
    value === 'open_food_facts' ||
    value === 'community' ||
    value === 'commercial' ||
    value === 'ai_vision' ||
    value === 'grounded_web'
  );
}
function isMealType(value?: string): value is MealType {
  return value === 'breakfast' || value === 'lunch' || value === 'dinner' || value === 'snack';
}
function currentTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function filledValue(value: string, previous: string | undefined, next: string) {
  return !value.trim() || value === previous ? next : value;
}

function filledNumber(value: string, previous: number | null | undefined, next: number | null | undefined) {
  return filledValue(value, nutritionText(previous), nutritionText(next));
}

function nutritionText(value: number | null | undefined) {
  return value == null ? '' : String(Math.round(value * 10) / 10);
}

function macroLabel(value: string, nutrient: string) {
  const number = Number(value.replace(',', '.'));
  if (!Number.isFinite(number) || number < 0) return '';
  return (number > 0 && number < 0.1 ? '<0.1' : Number(number.toFixed(1))) + ' g ' + nutrient;
}

function scaleNumberText(value: string, scale: number) {
  if (!value.trim()) return value;
  const parsed = Number(value.replace(',', '.'));
  if (!Number.isFinite(parsed)) return value;
  return String(Math.round(parsed * scale * 1000) / 1000);
}

const styles = StyleSheet.create({
  portionSummary: { padding: spacing.md, borderRadius: radii.sm, backgroundColor: palette.surfaceContainer, gap: spacing.xs },
  save: {
    height: 38,
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.primary,
    borderRadius: radii.sm,
  },
  field: { gap: spacing.xs },
  input: {
    minHeight: 50,
    backgroundColor: palette.surfaceContainer,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    color: palette.onSurface,
    fontSize: 16,
  },
  notes: { minHeight: 96, paddingTop: spacing.md, textAlignVertical: 'top' },
  editValues: { minHeight: 44, justifyContent: 'center' },
  unitRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  unitButton: {
    minWidth: 48, minHeight: 44, paddingHorizontal: spacing.sm, alignItems: 'center',
    justifyContent: 'center', borderRadius: radii.sm, backgroundColor: palette.surfaceContainer,
  },
  typeRow: { flexDirection: 'row', gap: spacing.xs },
  typeButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainer,
  },
  active: { backgroundColor: palette.primary },
  threeColumns: { flexDirection: 'row', gap: spacing.xs },
  flex: { flex: 1, minWidth: 0 },
  cameraButton: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainer,
  },
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: radii.sm },
  sourceBanner: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainerHigh,
  },
});
