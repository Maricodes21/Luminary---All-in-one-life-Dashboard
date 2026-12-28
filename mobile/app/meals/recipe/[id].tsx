import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { confirmDestructiveAction } from '@/lib/forms/confirmDestructiveAction';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { MealScreen } from '@/components/meals/MealScreen';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui';
import { useRecipeImage } from '@/hooks/useRecipeImage';
import { getRecipeById } from '@/lib/meals/catalog';
import { localDateKey, mealWindowFor } from '@/lib/meals/dates';
import { makeUuid } from '@/lib/meals/state';
import { recipeImageUri } from '@/lib/meals/recipeImages';
import { getRecipeVisualSource } from '@/lib/meals/recipeVisuals';
import { scaleComponentNutrition } from '@/lib/meals/componentNutrition';
import { loggedMealForEntry, plannedTime, recipeTotalMinutes } from '@/lib/meals/planPresentation';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

export default function RecipeDetailScreen() {
  const router = useRouter();
  const { id, entryId, suggestion } = useLocalSearchParams<{ id: string; entryId?: string; suggestion?: string }>();
  const user = useMealsStore(activeMealsUser);
  const plan = entryId && Array.isArray(user?.plans)
    ? user.plans.find((item) => Array.isArray(item.entries) && item.entries.some((entry) => entry.id === entryId))
    : undefined;
  const plannedEntry = plan?.entries.find((entry) => entry.id === entryId);
  const remove = useMealsStore((s) => s.deletePlanEntry);
  const times = useTrackerPreferences((s) => s.values.meals?.mealTimes);
  const snapshot = plannedEntry?.recipeSnapshot;
  const recipe = snapshot?.id === id ? snapshot : getRecipeById(id);
  const loggedMeal = plannedEntry && loggedMealForEntry(plannedEntry, user?.meals ?? []);
  const logPlannedMeal = useMealsStore((state) => state.logPlannedMeal);
  const [logError, setLogError] = useState(false);
  const addMeal = useMealsStore((state) => state.addMeal);
  const recordFeedback = useMealsStore((state) => state.recordSuggestionFeedback);
  const defaultPortion = plannedEntry?.servingQuantity ?? 1;
  const [portion, setPortion] = useState(String(defaultPortion));
  const portionAmount = Number(portion.replace(',', '.'));
  const portionValid = Number.isFinite(portionAmount) && portionAmount >= 0.25 && portionAmount <= 20;
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [imageFailed, setImageFailed] = useState(false);
  const localImageSource = getRecipeVisualSource(recipe?.id);
  const imageMatch = useRecipeImage({ name: recipe?.name ?? '', imageUri: recipe ? recipeImageUri(recipe) : undefined }, !!localImageSource);
  const displayImageUri = imageMatch?.uri;
  const ingredientRows = useMemo(() => recipe?.ingredients.map((ingredient) => ({
    ...ingredient,
    quantity: typeof ingredient.quantity === 'number'
      ? Math.round(ingredient.quantity * (portionValid ? portionAmount : defaultPortion) / Math.max(1, recipe.servings) * 100) / 100
      : ingredient.quantity,
  })) ?? [], [defaultPortion, portionAmount, portionValid, recipe]);
  const instructionRows = useMemo(() => recipe?.steps ?? [], [recipe]);
  const basis = plannedEntry?.nutrition ?? recipe?.nutrition;
  const displayedNutrition = basis && portionValid
    ? scaleComponentNutrition(basis, plannedEntry?.nutrition ? defaultPortion : 1, portionAmount)
    : null;

  useEffect(() => setImageFailed(false), [displayImageUri]);
  useEffect(() => setPortion(String(defaultPortion)), [id, defaultPortion]);

  if (!recipe || !recipe.nutrition) {
    return (
      <MealScreen title="Recipe unavailable" subtitle="The plan is still recoverable">
        <View style={styles.missing}><Icon name="meals" size={30} color={palette.error} /><Text style={[type.titleLg, { color: palette.onSurface }]}>This recipe ID is no longer available</Text><Text style={[type.bodyMd, { color: palette.onSurfaceVariant, textAlign: 'center' }]}>Nothing crashed and your plan is unchanged. Choose a substitute or return to the planner.</Text>{entryId ? <Pressable onPress={() => router.replace({ pathname: '/meals/substitute', params: { id: entryId } })} style={styles.primary}><Text style={[type.labelMd, { color: palette.onPrimary }]}>Choose substitute</Text></Pressable> : null}<Pressable onPress={() => router.replace({ pathname: '/(tabs)/meals', params: { mode: 'plan' } })} style={styles.secondary}><Text style={[type.labelMd, { color: palette.primary }]}>Back to plan</Text></Pressable></View>
      </MealScreen>
    );
  }

  const logRecipe = () => {
    if (!displayedNutrition) return;
    if (entryId) {
      if (!plannedEntry || plannedEntry.recipeId !== id) { setLogError(true); return; }
      logPlannedMeal(plannedEntry, {
        servingQuantity: portionAmount,
        nutrition: displayedNutrition,
        timezone: currentTimezone(),
        imageUri: displayImageUri,
      });
      if (!loggedMealForEntry(plannedEntry, activeMealsUser(useMealsStore.getState())?.meals ?? [])) {
        setLogError(true);
        return;
      }
      router.replace({ pathname: '/(tabs)/meals', params: { mode: 'today', date: plannedEntry.localDate } });
      return;
    }
    const now = new Date();
    const mealType = plannedEntry?.mealType ?? getRecipeById(id)?.mealType ?? mealWindowFor(now);
    addMeal({ id: makeUuid(), name: recipe.name, localDate: localDateKey(now), consumedAt: now.toISOString(), timezone: currentTimezone(), mealType, servingQuantity: portionAmount, servingUnit: 'serving', nutrition: displayedNutrition, source: recipe.source, providerId: recipe.providerId, imageUri: displayImageUri });
    if (suggestion === '1') recordFeedback(recipe.id, 'accepted', { mealType });
    router.replace('/(tabs)/meals');
  };

  const minutes = recipeTotalMinutes(recipe);
  const servings = plannedEntry?.servingQuantity ?? recipe.servings;
  const servingLabel = `${servings} ${plannedEntry ? 'planned ' : ''}${servings === 1 ? 'serving' : 'servings'}`;

  return (
    <MealScreen title={recipe.name} subtitle={minutes ? `${minutes} min total · ${servingLabel}` : servingLabel}>
      <View style={[styles.hero, localImageSource != null ? styles.squareHero : undefined]}>
        {(localImageSource || displayImageUri) && !imageFailed
          ? <Image source={localImageSource ?? { uri: displayImageUri! }} style={StyleSheet.absoluteFill} contentFit={localImageSource ? 'cover' : 'contain'} cachePolicy="memory-disk" onError={() => setImageFailed(true)} accessible accessibilityLabel={recipe.name} />
          : <Icon name="meals" size={34} color={palette.onSurfaceVariant} />}
      </View>
      {imageMatch?.sourceUrl && imageMatch.creator ? (
        <Pressable onPress={() => void Linking.openURL(imageMatch.sourceUrl!)} accessibilityRole="link">
          <Text style={[type.labelSm, styles.attribution]}>Photo by {imageMatch.creator}{imageMatch.license ? ` / CC ${imageMatch.license.replace(/^CC\s+/i, '')}` : ''}</Text>
        </Pressable>
      ) : null}
      <View style={styles.summary}>
        <Text style={[type.bodyMd, { color: palette.onSurfaceVariant }]}>{recipe.description}</Text>
        {plannedEntry?.cookServings ? <Text style={[type.bodyMd, { color: palette.primary }]}>
          Planned batch · {plannedEntry.cookServings} {plannedEntry.cookServings === 1 ? 'serving' : 'servings'}
        </Text> : null}
        <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>Choose your portion. The ingredients and nutrition below are for what you log.</Text>
        <NumberField label="Servings" value={portion} onChangeText={setPortion} min={0.25} max={20} step={0.25} />
        {displayedNutrition ? (
          <View style={styles.stats}>
            <Stat label="Calories" value={formatValue(displayedNutrition.calories)} />
            <Stat label="Protein" value={formatValue(displayedNutrition.proteinG, ' g')} />
            <Stat label="Carbs" value={formatValue(displayedNutrition.carbsG, ' g')} />
            <Stat label="Fat" value={formatValue(displayedNutrition.fatG, ' g')} />
          </View>
        ) : (
          <Text accessibilityRole="alert" style={[type.bodySm, { color: palette.error }]}>Enter between 0.25 and 20 servings.</Text>
        )}
      </View>
      <View style={styles.section}><Text style={[type.headlineSm, { color: palette.onSurface }]}>Ingredients</Text>{ingredientRows.map((ingredient) => { const done = checked.has(ingredient.id); return <Pressable key={ingredient.id} onPress={() => setChecked((current) => { const next = new Set(current); if (next.has(ingredient.id)) next.delete(ingredient.id); else next.add(ingredient.id); return next; })} style={styles.ingredient} accessibilityRole="checkbox" accessibilityState={{ checked: done }}><View style={[styles.checkbox, done && styles.checkboxDone]}>{done ? <Icon name="check" size={14} color={palette.onPrimary} /> : null}</View><Text style={[type.bodyMd, { color: done ? palette.onSurfaceVariant : palette.onSurface, flex: 1 }]}>{ingredient.quantity} {ingredient.unit} {ingredient.name}{ingredient.note ? `, ${ingredient.note}` : ''}</Text></Pressable>; })}</View>
      <View style={styles.section}><Text style={[type.headlineSm, { color: palette.onSurface }]}>Instructions</Text>{instructionRows.map((step, index) => <View key={step.id} style={styles.step}><View style={styles.stepNumber}><Text style={[type.labelSm, { color: palette.primary }]}>{index + 1}</Text></View><View style={{ flex: 1 }}><Text style={[type.bodyMd, { color: palette.onSurface }]}>{step.text}</Text><Text style={[type.bodySm, { color: palette.onSurfaceVariant, marginTop: spacing.xs }]}>{step.durationMinutes} min / {step.cue}</Text></View></View>)}</View>
      {entryId ? <Pressable onPress={() => router.push({ pathname: '/meals/substitute', params: { id: entryId } })} style={styles.secondary}><Icon name="swap" size={18} color={palette.primary} /><Text style={[type.labelMd, { color: palette.primary }]}>Substitute meal</Text></Pressable> : null}
      {plannedEntry ? (
        <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
          {plannedTime(plannedEntry.mealType, times)} · {new Date(plannedEntry.localDate + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
        </Text>
      ) : null}
      {logError ? <Text accessibilityRole="alert" style={{ color: palette.error }}>This meal changed. Open the plan to review it.</Text> : null}
      <Pressable
        onPress={loggedMeal ? () => router.replace({ pathname: '/history', params: { date: loggedMeal.localDate } }) : logRecipe}
        disabled={!displayedNutrition && !loggedMeal}
        style={[styles.primary, !displayedNutrition && !loggedMeal && { opacity: 0.5 }]}
        accessibilityRole="button"
      >
        <Text style={[type.labelMd, { color: palette.onPrimary }]}>{loggedMeal ? 'View logged meal' : 'Log this portion'}</Text>
      </Pressable>
      {plan && plannedEntry && !loggedMeal && (
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => confirmDestructiveAction(
          'Remove planned meal?', plannedEntry.name + ' will be removed from ' + plannedEntry.localDate + ' only.', 'Remove',
          () => {
            remove(plan.id, plannedEntry.id);
            if (router.canGoBack()) router.back();
            else router.replace('/(tabs)/plan');
          },
        )}>
          <Icon name="trash" size={18} color={palette.error} />
          <Text style={[type.labelMd, { color: palette.error }]}>Remove from plan</Text>
        </Pressable>
      )}
    </MealScreen>
  );
}

function Stat({ label, value }: { label: string; value: string }) { return <View style={styles.stat}><Text style={[type.titleMd, { color: palette.onSurface }]}>{value}</Text><Text style={[type.labelSm, { color: palette.onSurfaceVariant }]}>{label}</Text></View>; }
function formatValue(value: number | null, unit = '') {
  return value == null ? '—' : `${Math.round(value * 10) / 10}${unit}`;
}
function currentTimezone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } }

const styles = StyleSheet.create({
  missing: { minHeight: 380, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  hero: { width: '100%', maxWidth: 480, aspectRatio: 4 / 3, alignSelf: 'center', borderRadius: radii.lg, overflow: 'hidden', backgroundColor: palette.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' },
  squareHero: { aspectRatio: 1 },
  attribution: { color: palette.onSurfaceVariant, alignSelf: 'flex-end' },
  summary: { gap: spacing.md, backgroundColor: palette.surfaceContainer, borderRadius: radii.sm, padding: spacing.md },
  stats: { flexDirection: 'row', gap: spacing.xs },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', backgroundColor: palette.surfaceContainerHigh, borderRadius: radii.sm, paddingVertical: spacing.sm },
  section: { gap: spacing.sm, backgroundColor: palette.surfaceContainerLow, borderRadius: radii.sm, padding: spacing.md },
  ingredient: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  checkbox: { width: 24, height: 24, borderRadius: 6, backgroundColor: palette.surfaceContainerHighest, alignItems: 'center', justifyContent: 'center' },
  checkboxDone: { backgroundColor: palette.primary },
  step: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
  stepNumber: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHigh },
  primary: { minHeight: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.primary, borderRadius: radii.sm, paddingHorizontal: spacing.lg },
  secondary: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: palette.surfaceContainer, borderRadius: radii.sm, paddingHorizontal: spacing.lg },
});
