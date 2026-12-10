import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { MealScreen } from '@/components/meals/MealScreen';
import { Icon } from '@/components/ui/Icon';
import { NumberField, SelectField } from '@/components/ui';
import { localDateKey, mealWindowFor } from '@/lib/meals/dates';
import { componentBasisForFood, componentNutritionAt, totalComponentNutrition, type ComponentBasis } from '@/lib/meals/componentNutrition';
import type { ParsedMealPart } from '@/lib/meals/descriptionParser';
import { useAuthStore } from '@/stores/useAuthStore';
import { useMealDescriptionDraft } from '@/stores/useMealDescriptionDraft';
import { searchFoods } from '@/lib/meals/search';
import { makeUuid } from '@/lib/meals/state';
import type {
  FoodSearchResult,
  MealLogComponent,
  MealSource,
  MealType,
  NutritionValues,
  PhotoIngredientResolution,
} from '@/lib/meals/types';
import { useCameraReviewStore } from '@/stores/useCameraReviewStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

const units = ['g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp', 'piece', 'slice', 'serving', 'bowl', 'handful'];

type Part = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  source?: MealSource;
  providerId?: string;
  sourceUrls?: string[];
  sourceVersion?: string;
  nutritionBasis?: FoodSearchResult['nutritionBasis'];
  basis?: ComponentBasis;
  gramsPerUnit?: string;
  candidateId?: string;
  searchNote?: string;
  candidates: FoodSearchResult[];
};

const blank = (name = ''): Part => ({
  id: makeUuid(),
  name,
  quantity: '',
  unit: 'g',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
  candidates: [],
});

export default function ManualMealPartsScreen() {
  const router = useRouter();
  const { id, fromDescription, fromScan } = useLocalSearchParams<{ id?: string; fromDescription?: string; fromScan?: string }>();
  const scanResolutions = useCameraReviewStore((state) => state.resolutions);
  const clearScan = useCameraReviewStore((state) => state.clear);
  const addMeal = useMealsStore((state) => state.addMeal);
  const updateMeal = useMealsStore((state) => state.updateMeal);
  const user = useMealsStore(activeMealsUser);
  const owner = useAuthStore((state) => state.user?.id);
  const staged = useMealDescriptionDraft((state) => state.draft);
  const described = fromDescription === '1' && staged?.owner === owner ? staged?.value : undefined;
  const existing = id ? user?.meals.find((meal) => meal.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [mealType, setMealType] = useState<MealType>(existing?.mealType ?? mealWindowFor(new Date()));
  const [parts, setParts] = useState<Part[]>(() =>
    partsFromDraft(described?.items, fromScan === '1' ? scanResolutions : [], existing?.components),
  );
  const [searchingIds, setSearchingIds] = useState<string[]>([]);
  const [saveError, setSaveError] = useState('');
  const requests = useRef(new Set<string>());
  const totals = useMemo(() => nutritionTotals(parts), [parts]);
  const pendingAmounts = parts.filter((part) => positiveNumber(part.quantity) == null || !part.unit.trim() || nonnegativeNumber(part.calories) == null).length;

  useEffect(() => {
    if (fromScan === '1') clearScan();
  }, [clearScan, fromScan]);

  const renamePart = (id: string, value: string) =>
    setParts((current) =>
      current.map((part) =>
        part.id === id
          ? {
              ...part,
              name: value,
              source: undefined,
              providerId: undefined,
              sourceUrls: undefined,
              sourceVersion: undefined,
              nutritionBasis: undefined,
              ...emptyNutrition,
              basis: undefined,
              gramsPerUnit: undefined,
              candidateId: undefined,
              searchNote: undefined,
              candidates: [],
            }
          : part,
      ),
    );

  const updateQuantity = (id: string, value: string) =>
    setParts((current) =>
      current.map((part) => {
        if (part.id !== id) return part;
        return withPortion(part, value, part.unit);
      }),
    );

  const updateUnit = (id: string, value: string) =>
    setParts((current) =>
      current.map((part) => {
        if (part.id !== id) return part;
        if (value === part.unit) return { ...part, unit: value };
        return withPortion({ ...part, gramsPerUnit: undefined }, part.quantity, value);
      }),
    );

  const updateNutrition = (
    id: string,
    field: 'calories' | 'protein' | 'carbs' | 'fat',
    value: string,
  ) =>
    setParts((current) =>
      current.map((part) =>
        part.id === id ? {
          ...part, [field]: value, basis: undefined, candidateId: undefined, gramsPerUnit: undefined,
          source: 'manual', providerId: undefined, sourceUrls: undefined,
          sourceVersion: undefined, nutritionBasis: undefined,
        } : part,
      ),
    );

  const selectCandidate = (id: string, result: FoodSearchResult) =>
    setParts((current) =>
      current.map((part) => (part.id === id ? applyCandidate(part, result) : part)),
    );

  async function findNutrition(part: Part) {
    if (!owner || part.name.trim().length < 2 || requests.current.has(part.id)) return;
    requests.current.add(part.id);
    setSearchingIds((ids) => [...ids, part.id]);
    try {
      const locale = `en-${user?.profile?.countryCode ?? 'ZA'}`;
      const results = (await searchFoods(part.name, locale, [], { catalogueOnly: true }))
        .filter((result) => result.source !== 'grounded_web' && result.verificationStatus !== 'sourced_unverified' && !!componentBasisForFood(result, part.unit))
        .slice(0, 4);
      if (useAuthStore.getState().user?.id !== owner) return;
      setParts((current) =>
        current.map((item) =>
          item.id === part.id && item.name === part.name
            ? { ...item, candidates: results, searchNote: results.length
              ? 'Choose the food that matches what you ate.'
              : 'No matching food record. Try a more specific name or use the food label.' }
            : item,
        ),
      );
    } finally {
      requests.current.delete(part.id);
      setSearchingIds((ids) => ids.filter((id) => id !== part.id));
    }
  }

  async function findAllNutrition() {
    const unresolved = parts.filter((part) => !part.basis && part.name.trim().length >= 2);
    for (let start = 0; start < unresolved.length; start += 3) {
      if (useAuthStore.getState().user?.id !== owner) break;
      await Promise.all(unresolved.slice(start, start + 3).map(findNutrition));
    }
  }

  function save() {
    if (!owner || useAuthStore.getState().user?.id !== owner || (id && !existing)) return;
    const incomplete = parts.findIndex((part) => !part.name.trim() || positiveNumber(part.quantity) == null ||
      !part.unit.trim() || nonnegativeNumber(part.calories) == null);
    if (incomplete !== -1) {
      setSaveError(`Ingredient ${incomplete + 1} needs a food, a positive amount, a unit and calories.`);
      return;
    }
    const invalidMacros = parts.findIndex((part) => [part.protein, part.carbs, part.fat].some((value) => value.trim() && nonnegativeNumber(value) == null));
    if (invalidMacros !== -1) {
      setSaveError(`Enter non-negative macros for ingredient ${invalidMacros + 1}, or leave unknown macros blank.`);
      return;
    }
    const now = new Date();
    const record = {
      name: name.trim() || parts.map((part) => part.name.trim()).join(', '),
      localDate: existing?.localDate ?? localDateKey(now),
      consumedAt: existing?.consumedAt ?? now.toISOString(),
      timezone: existing?.timezone ?? timezone(),
      mealType,
      servingQuantity: 1,
      servingUnit: 'meal',
      source: 'manual' as const,
      nutrition: totals,
      notes: `Ingredients: ${parts
        .map((part) => `${part.name.trim()} ${part.quantity} ${part.unit}`)
        .join('; ')}`,
      components: parts.map((part) => ({
        name: part.name.trim(),
        quantity: positiveNumber(part.quantity)!,
        unit: part.unit,
        nutrition: nutritionForPart(part),
        source: part.source ?? 'manual',
        providerId: part.providerId,
        sourceUrls: part.sourceUrls,
        sourceVersion: part.sourceVersion,
        nutritionBasis: part.nutritionBasis,
        gramsPerUnit: positiveNumber(part.gramsPerUnit ?? '') ?? undefined,
      })),
    };
    if (existing) updateMeal(existing.id, record);
    else addMeal({ id: makeUuid(), ...record });
    useMealDescriptionDraft.getState().clear();
    router.replace('/(tabs)/meals');
  }

  return (
    <MealScreen
      title={existing ? 'Edit ingredients' : 'Review ingredients'}
      subtitle="Transparent portions and totals"
      action={
        <Pressable onPress={save} disabled={!!id && !existing} style={styles.save} accessibilityRole="button">
          <Text style={[type.labelSm, styles.saveText]}>Save</Text>
        </Pressable>
      }
    >
      {id && !existing ? <Text style={[type.bodyMd, styles.muted]}>This meal is unavailable.</Text> : null}
      {saveError ? <Text accessibilityRole="alert" style={[type.bodyMd, { color: palette.error }]}>{saveError}</Text> : null}
      {described?.exclusions.length ? (
        <Text style={[type.bodyMd, styles.muted]}>Excluded · {described.exclusions.join(', ')}</Text>
      ) : null}
      {fromScan === '1' ? (
        <View style={styles.scanNotice}>
          <Icon name="sparkles" size={17} color={palette.primary} />
          <Text style={[type.bodySm, styles.noticeCopy]}>
            We matched the visible foods. Check each match and portion, then add oils, sauces, or
            fillings the photo could not show.
          </Text>
        </View>
      ) : null}
      <Text style={[type.bodySm, styles.muted]}>
        Choose a food record, then enter the portion you ate. Luminary scales the record when its unit matches or can be converted.
      </Text>
      <Field
        label="Meal name (optional)"
        value={name}
        onChangeText={setName}
        placeholder="Chicken, rice and broccoli"
      />
      <View style={styles.typeRow}>
        {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((value) => (
          <Pressable
            key={value}
            onPress={() => setMealType(value)}
            style={[styles.typeButton, mealType === value && styles.active]}
            accessibilityRole="button"
            accessibilityState={{ selected: mealType === value }}
          >
            <Text
              style={[
                type.labelSm,
                { color: mealType === value ? palette.onPrimary : palette.onSurfaceVariant },
              ]}
            >
              {value}
            </Text>
          </Pressable>
        ))}
      </View>
      {parts.some((part) => part.name.trim().length >= 2 && !part.basis) ? (
        <Pressable onPress={() => void findAllNutrition()} disabled={searchingIds.length > 0} accessibilityRole="button" style={styles.add}>
          <Text style={[type.labelMd, { color: palette.primary }]}>
            {searchingIds.length ? 'Searching food records…' : 'Find matches for all foods'}
          </Text>
        </Pressable>
      ) : null}
      {parts.map((part, index) => (
        <View key={part.id} style={styles.partCard}>
          <View style={styles.partHeader}>
            <Text style={[type.titleMd, styles.title]}>Ingredient {index + 1}</Text>
            {parts.length > 1 ? (
              <Pressable
                onPress={() => setParts((current) => current.filter((item) => item.id !== part.id))}
                style={styles.remove}
                accessibilityRole="button"
                accessibilityLabel={`Remove ingredient ${index + 1}`}
              >
                <Icon name="trash" size={18} color={palette.error} />
              </Pressable>
            ) : null}
          </View>
          <Field
            label="Food"
            value={part.name}
            onChangeText={(value) => renamePart(part.id, value)}
            placeholder="Chicken breast"
          />
          <Pressable
            onPress={() => void findNutrition(part)}
            disabled={searchingIds.includes(part.id) || part.name.trim().length < 2}
            style={styles.find}
            accessibilityRole="button"
          >
            <Icon name="search" size={17} color={palette.primary} />
            <Text style={[type.labelSm, { color: palette.primary }]}>
              {searchingIds.includes(part.id) ? 'Finding…' : 'Find food matches'}
            </Text>
          </Pressable>
          {part.searchNote ? <Text style={[type.bodySm, styles.muted]}>{part.searchNote}</Text> : null}
          {part.candidates.length > 0 ? (
            <View style={styles.candidates}>
              <Text style={[type.labelSm, styles.muted]}>POSSIBLE MATCHES</Text>
              <View style={styles.candidateRow}>
                {part.candidates.map((candidate) => (
                  <Pressable
                    key={candidate.id}
                    onPress={() => selectCandidate(part.id, candidate)}
                    style={[
                      styles.candidate,
                      candidate.id === part.candidateId && styles.candidateActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: candidate.id === part.candidateId }}
                  >
                    <Text style={[type.labelSm, styles.candidateName]} numberOfLines={2}>
                      {candidate.name}
                    </Text>
                    <Text style={[type.bodySm, styles.muted]}>
                      {[candidate.brand, sourceLabel(candidate.source)].filter(Boolean).join(' · ')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {part.source ? (
            <Text style={[type.bodySm, styles.muted]}>
              {sourceLabel(part.source)}
              {part.sourceVersion ? ` · ${part.sourceVersion}` : ''}
              {part.nutritionBasis === 'per_100_g' ? ' · per 100 g' : ''}
            </Text>
          ) : (
            <Text style={[type.bodySm, styles.muted]}>Choose a match or enter nutrition from the food label.</Text>
          )}
          {part.basis && !part.calories ? (
            <Text style={[type.bodySm, styles.muted]}>
              This record uses {part.basis.quantity} {part.basis.unit}. Enter a compatible portion, choose another food record, or enter label values for your portion.
            </Text>
          ) : null}
          {part.basis && part.unit && !componentNutritionAt(part.basis, 1, part.unit) &&
            componentNutritionAt(part.basis, 1, 'g') ? (
              <Field
                label={`Grams in 1 ${part.unit}`}
                value={part.gramsPerUnit ?? ''}
                onChangeText={(value) => setParts((current) => current.map((item) =>
                  item.id === part.id ? withPortion({ ...item, gramsPerUnit: value }, item.quantity, item.unit) : item,
                ))}
                placeholder="Use your scale or food label"
                numeric
              />
            ) : null}
          <View style={styles.portionRow}>
            <View style={styles.quantityColumn}>
              <NumberField
                label="Amount"
                value={part.quantity}
                onChangeText={(value) => updateQuantity(part.id, value)}
                placeholder="Amount"
                min={0.01}
                max={100000}
                step={0.25}
              />
            </View>
            <View style={styles.unitColumn}>
              <SelectField
                label="Unit"
                value={part.unit}
                options={units}
                onChange={(value) => updateUnit(part.id, value)}
                allowCustom
              />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Field
                label="Calories"
                value={part.calories}
                onChangeText={(value) => updateNutrition(part.id, 'calories', value)}
                placeholder="165"
                numeric
              />
            </View>
            <View style={styles.flex}>
              <Field
                label="Protein g"
                value={part.protein}
                onChangeText={(value) => updateNutrition(part.id, 'protein', value)}
                placeholder="31"
                numeric
              />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Field
                label="Carbs g"
                value={part.carbs}
                onChangeText={(value) => updateNutrition(part.id, 'carbs', value)}
                placeholder="0"
                numeric
              />
            </View>
            <View style={styles.flex}>
              <Field
                label="Fat g"
                value={part.fat}
                onChangeText={(value) => updateNutrition(part.id, 'fat', value)}
                placeholder="3.6"
                numeric
              />
            </View>
          </View>
        </View>
      ))}
      <Pressable
        onPress={() => setParts((current) => current.length < 12 ? [...current, blank()] : current)}
        disabled={parts.length >= 12}
        style={styles.add}
        accessibilityRole="button"
      >
        <Icon name="plus" size={18} color={palette.primary} />
        <Text style={[type.labelMd, { color: palette.primary }]}>Add ingredient</Text>
      </Pressable>
      <View style={styles.total}>
        <Text style={[type.labelSm, styles.muted]}>{pendingAmounts ? 'Subtotal of resolved foods' : 'Meal total'}</Text>
        <Text style={[type.headlineMd, styles.title]}>
          {Math.round(totals.calories)} kcal · {macroText(totals.proteinG)} protein
        </Text>
        <Text style={[type.bodySm, styles.muted]}>
          {macroText(totals.carbsG)} carbs · {macroText(totals.fatG)} fat
        </Text>
        {pendingAmounts ? <Text style={[type.bodySm, styles.muted]}>{pendingAmounts} still need a portion or calories.</Text> : null}
      </View>
    </MealScreen>
  );
}

function Field({
  label,
  numeric,
  ...props
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  numeric?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={[type.labelSm, styles.muted]}>{label}</Text>
      <TextInput
        {...props}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        style={[type.bodyMd, styles.input]}
        placeholderTextColor={palette.onSurfaceVariant}
        accessibilityLabel={label}
      />
    </View>
  );
}

const emptyNutrition = { calories: '', protein: '', carbs: '', fat: '' };

function withPortion(part: Part, quantity: string, unit: string): Part {
  const amount = positiveNumber(quantity);
  const gramsPerUnit = positiveNumber(part.gramsPerUnit ?? '');
  const nutrition = part.basis && amount != null
    ? componentNutritionAt(part.basis, amount, unit) ??
      (gramsPerUnit == null ? null : componentNutritionAt(part.basis, amount * gramsPerUnit, 'g'))
    : null;
  const fields = nutrition ? nutritionFields(nutrition) : emptyNutrition;
  return { ...part, quantity, unit, ...fields };
}

function applyCandidate(part: Part, result: FoodSearchResult): Part {
  const basis = componentBasisForFood(result, part.unit);
  if (!basis) return { ...part, searchNote: 'This record has no usable nutrition basis.' };
  const unit = part.unit.trim() || basis.unit;
  return withPortion({
    ...part,
    name: result.name,
    source: result.source,
    providerId: result.providerId,
    sourceUrls: result.sourceUrls,
    sourceVersion: result.sourceVersion,
    nutritionBasis: result.nutritionBasis,
    basis,
    gramsPerUnit: undefined,
    candidateId: result.id,
    searchNote: undefined,
    candidates: part.candidates.length ? part.candidates : [result],
  }, part.quantity, unit);
}

function nutritionFields(nutrition: NutritionValues) {
  return {
    calories: String(round(nutrition.calories)),
    protein: nutrition.proteinG == null ? '' : String(round(nutrition.proteinG)),
    carbs: nutrition.carbsG == null ? '' : String(round(nutrition.carbsG)),
    fat: nutrition.fatG == null ? '' : String(round(nutrition.fatG)),
  };
}

function nutritionForPart(part: Part): NutritionValues {
  return {
    calories: number(part.calories),
    proteinG: optionalNumber(part.protein),
    carbsG: optionalNumber(part.carbs),
    fatG: optionalNumber(part.fat),
  };
}

function nutritionTotals(parts: Part[]): NutritionValues {
  return totalComponentNutrition(parts.map(nutritionForPart));
}

function partsFromDraft(
  items: ParsedMealPart[] = [],
  resolutions: PhotoIngredientResolution[] = [],
  existing: MealLogComponent[] = [],
): Part[] {
  if (existing.length) {
    return existing.map((item) => ({
      ...blank(item.name), quantity: String(item.quantity), unit: item.unit,
      source: item.source, providerId: item.providerId, sourceUrls: item.sourceUrls,
      sourceVersion: item.sourceVersion, nutritionBasis: item.nutritionBasis,
      basis: { quantity: item.quantity, unit: item.unit, nutrition: item.nutrition, grams: item.gramsPerUnit ? item.gramsPerUnit * item.quantity : undefined },
      gramsPerUnit: item.gramsPerUnit == null ? undefined : String(item.gramsPerUnit),
      ...nutritionFields(item.nutrition),
    }));
  }
  if (resolutions.length) {
    return resolutions.slice(0, 12).map((resolution) => {
      return { ...blank(resolution.ingredient), unit: '', candidates: resolution.candidates };
    });
  }
  return items.length
    ? items.slice(0, 12).map((item) => ({ ...blank(item.name), quantity: item.quantity, unit: item.unit }))
    : [blank()];
}

function sourceLabel(source: MealSource) {
  if (source === 'usda') return 'USDA FoodData Central';
  if (source === 'cofid') return 'UK CoFID';
  if (source === 'open_food_facts') return 'Open Food Facts';
  if (source === 'community') return 'Verified Luminary community';
  if (source === 'grounded_web') return 'Cited online source';
  if (source === 'commercial') return 'Licensed food provider';
  return source === 'manual' ? 'Manual values' : 'Luminary recipe library';
}

function number(value: string) {
  return nonnegativeNumber(value) ?? 0;
}
function optionalNumber(value: string) {
  return nonnegativeNumber(value);
}
function nonnegativeNumber(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100000 ? parsed : null;
}
function positiveNumber(value: string) {
  const parsed = nonnegativeNumber(value);
  return parsed != null && parsed > 0 ? parsed : null;
}
function round(value: number) {
  return Math.round(value * 10) / 10;
}
function macroText(value: number | null) {
  return value == null ? '—' : `${round(value)} g`;
}
function timezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

const styles = StyleSheet.create({
  save: {
    minHeight: 38,
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: palette.primary,
  },
  saveText: { color: palette.onPrimary },
  muted: { color: palette.onSurfaceVariant },
  title: { color: palette.onSurface },
  scanNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerLow,
  },
  noticeCopy: { flex: 1, color: palette.onSurfaceVariant },
  field: { gap: spacing.xs },
  input: {
    minHeight: 50,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    color: palette.onSurface,
    backgroundColor: palette.surfaceContainer,
  },
  typeRow: { flexDirection: 'row', gap: spacing.xs },
  typeButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainer,
  },
  active: { backgroundColor: palette.primary },
  partCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: palette.surfaceContainerLow,
  },
  partHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  remove: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  portionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quantityColumn: { flexBasis: 175, flexGrow: 2, minWidth: 0 },
  unitColumn: { flexBasis: 125, flexGrow: 1, minWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
  add: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: palette.primaryContainer,
  },
  total: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: palette.surfaceContainerHigh,
  },
  find: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: palette.primaryContainer,
  },
  candidates: { gap: spacing.xs },
  candidateRow: { gap: spacing.xs },
  candidate: {
    minHeight: 52,
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainer,
  },
  candidateActive: { backgroundColor: palette.primaryContainer },
  candidateName: { color: palette.onSurface },
});
