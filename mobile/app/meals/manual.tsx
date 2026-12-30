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
  const [calories, setCalories] = useState(
    params.calories ?? existing?.nutrition.calories?.toString() ?? '',
  );
  const [protein, setProtein] = useState(
    params.protein ?? existing?.nutrition.proteinG?.toString() ?? '',
  );
  const [carbs, setCarbs] = useState(params.carbs ?? existing?.nutrition.carbsG?.toString() ?? '');
  const [fat, setFat] = useState(params.fat ?? existing?.nutrition.fatG?.toString() ?? '');
  const [quantity, setQuantity] = useState(
    params.quantity ?? existing?.servingQuantity?.toString() ?? '1',
  );
  const previousQuantity = useRef(Number(params.quantity ?? existing?.servingQuantity ?? 1) || 1);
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

  const updateQuantity = (next: string) => {
    portionEdited.current = true;
    const parsed = Number(next.replace(',', '.'));
    const previous = previousQuantity.current;
    if (Number.isFinite(parsed) && parsed > 0 && Number.isFinite(previous) && previous > 0) {
      const scale = parsed / previous;
      setCalories((value) => scaleNumberText(value, scale));
      setProtein((value) => scaleNumberText(value, scale));
      setCarbs((value) => scaleNumberText(value, scale));
      setFat((value) => scaleNumberText(value, scale));
      previousQuantity.current = parsed;
    }
    setQuantity(next);
  };

  const fill = (details: DescribedMealDetails) => {
    const previous = lastFill.current;
    lastFill.current = details;
    setName((value) => filledValue(value, previous?.name, details.name));
    setSaveError(null);
    if (!portionEdited.current) {
      setQuantity(details.quantity);
      setUnit(details.unit);
      previousQuantity.current = Number(details.quantity.replace(',', '.')) || 1;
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
      setSaveError('Enter calories as a number between 0 and 100,000.');
      return;
    }
    if (!quantityValue.valid || !unit.trim()) {
      setSaveError('Enter a positive quantity and choose a unit.');
      return;
    }
    if (macros.some((macro) => !macro.valid)) {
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
      title={existing ? 'Edit meal' : 'Enter meal details'}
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
      <Field
        label="Calories"
        value={calories}
        onChangeText={setCalories}
        placeholder="420"
        keyboardType="decimal-pad"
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
      <View style={styles.twoColumns}>
        <View style={styles.quantityColumn}>
          <NumberField
            label="Portion"
            value={quantity}
            onChangeText={updateQuantity}
            min={0.001}
            max={100000}
            step={0.25}
            placeholder="1"
          />
        </View>
        <View style={styles.unitColumn}>
          <SelectField
            label="Unit"
            value={unit}
            options={servingUnits}
            onChange={(value) => {
              portionEdited.current = true;
              setUnit(value);
            }}
            allowCustom
          />
        </View>
      </View>
      <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Nutrition (optional)</Text>
      <View style={styles.threeColumns}>
        <View style={styles.flex}>
          <Field
            label="Protein (g)"
            value={protein}
            onChangeText={setProtein}
            placeholder="Unknown"
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.flex}>
          <Field
            label="Carbs (g)"
            value={carbs}
            onChangeText={setCarbs}
            placeholder="Unknown"
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.flex}>
          <Field
            label="Fat (g)"
            value={fat}
            onChangeText={setFat}
            placeholder="Unknown"
            keyboardType="decimal-pad"
          />
        </View>
      </View>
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

function scaleNumberText(value: string, scale: number) {
  if (!value.trim()) return value;
  const parsed = Number(value.replace(',', '.'));
  if (!Number.isFinite(parsed)) return value;
  return String(Math.round(parsed * scale * 10) / 10);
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
  twoColumns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quantityColumn: { flexGrow: 2, flexBasis: 180, minWidth: 0 },
  unitColumn: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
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
