import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { MealScreen } from '@/components/meals/MealScreen';
import { Icon } from '@/components/ui/Icon';
import { NumberField, SelectField } from '@/components/ui';
import { localDateKey, mealWindowFor } from '@/lib/meals/dates';
import { parseOptionalNonnegative, parseRequiredNumber } from '@/lib/meals/formNumbers';
import { makeUuid } from '@/lib/meals/state';
import type { MealSource, MealType } from '@/lib/meals/types';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

const servingUnits = ['serving', 'g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp', 'piece', 'slice'];

export default function ManualMealScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id?: string;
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
  const [name, setName] = useState(existing?.name ?? params.name ?? '');
  const [calories, setCalories] = useState(
    existing?.nutrition.calories?.toString() ?? params.calories ?? '',
  );
  const [protein, setProtein] = useState(
    existing?.nutrition.proteinG?.toString() ?? params.protein ?? '',
  );
  const [carbs, setCarbs] = useState(existing?.nutrition.carbsG?.toString() ?? params.carbs ?? '');
  const [fat, setFat] = useState(existing?.nutrition.fatG?.toString() ?? params.fat ?? '');
  const [quantity, setQuantity] = useState(
    existing?.servingQuantity?.toString() ?? params.quantity ?? '1',
  );
  const previousQuantity = useRef(Number(existing?.servingQuantity ?? params.quantity ?? 1) || 1);
  const [unit, setUnit] = useState(existing?.servingUnit ?? params.unit ?? 'serving');
  const [notes, setNotes] = useState(existing?.notes ?? params.notes ?? '');
  const [mealType, setMealType] = useState<MealType>(
    existing?.mealType ??
      (isMealType(params.mealType) ? params.mealType : mealWindowFor(new Date())),
  );
  const imageUri = existing?.imageUri ?? params.imageUri;
  const [imageFailed, setImageFailed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => setImageFailed(false), [imageUri]);

  const updateQuantity = (next: string) => {
    const parsed = Number(next);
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

  const save = () => {
    const calorieValue = parseRequiredNumber(calories, 0, 100000);
    const quantityValue = parseRequiredNumber(quantity, 0.001, 100000);
    const macros = [
      parseOptionalNonnegative(protein),
      parseOptionalNonnegative(carbs),
      parseOptionalNonnegative(fat),
    ];
    if (!name.trim()) {
      setSaveError('Enter a food or meal name.');
      return;
    }
    if (!calorieValue.valid) {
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
      title={existing ? 'Edit meal' : 'Manual entry'}
      subtitle="Add as much detail as you know"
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
      {!existing ? (
        <Pressable
          onPress={() => router.push('/meals/describe')}
          style={styles.partsButton}
          accessibilityRole="button"
          accessibilityLabel="Describe a meal"
        >
          <View style={styles.partsIcon}>
            <Icon name="sparkles" size={20} color={palette.primary} />
          </View>
          <View style={styles.partsCopy}>
            <Text style={[type.titleMd, { color: palette.onSurface }]}>Describe meal</Text>
            <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
              Type it naturally, then review the foods, amounts, and nutrition before saving.
            </Text>
          </View>
          <Icon name="back" size={18} color={palette.primary} />
        </Pressable>
      ) : null}
      {!existing ? (
        <Pressable
          onPress={() => router.push('/meals/manual-parts')}
          style={styles.partsButton}
          accessibilityRole="button"
          accessibilityLabel="Build meal from ingredients"
        >
          <View style={styles.partsIcon}>
            <Icon name="meals" size={20} color={palette.primary} />
          </View>
          <View style={styles.partsCopy}>
            <Text style={[type.titleMd, { color: palette.onSurface }]}>Build from ingredients</Text>
            <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
              Add rice, chicken, broccoli, and each measured part. Luminary calculates the combined
              total.
            </Text>
          </View>
          <Icon name="back" size={18} color={palette.primary} />
        </Pressable>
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
          >
            <Text
              style={[
                type.labelSm,
                { color: mealType === item ? palette.onPrimary : palette.onSurfaceVariant },
              ]}
            >
              {item}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.twoColumns}>
        <View style={styles.quantityColumn}>
          <NumberField
            label="Quantity"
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
            onChange={setUnit}
            allowCustom
          />
        </View>
      </View>
      <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Macros (optional)</Text>
      <View style={styles.threeColumns}>
        <View style={styles.flex}>
          <Field
            label="Protein g"
            value={protein}
            onChangeText={setProtein}
            placeholder="--"
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.flex}>
          <Field
            label="Carbs g"
            value={carbs}
            onChangeText={setCarbs}
            placeholder="--"
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.flex}>
          <Field
            label="Fat g"
            value={fat}
            onChangeText={setFat}
            placeholder="--"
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
                returnNotes: notes,
                returnProviderId: params.providerId,
                returnSource: params.source,
              },
            })
          }
          style={styles.cameraButton}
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

function scaleNumberText(value: string, scale: number) {
  if (!value.trim()) return value;
  const parsed = Number(value);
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
  partsButton: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: palette.primaryContainer,
  },
  partsIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainerHigh,
  },
  partsCopy: { flex: 1, gap: spacing.xs },
});
