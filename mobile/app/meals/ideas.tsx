import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { DynamicMealCard } from '@/components/meals/DynamicMealCard';
import { MealScreen } from '@/components/meals/MealScreen';
import { ChoiceGroup, SelectField } from '@/components/ui';
import { planningRecipes, recipeVariations, type PreparationMethod } from '@/lib/meals/catalog';
import { recipeImageUri } from '@/lib/meals/recipeImages';
import { rankRecipeIdeas } from '@/lib/meals/recipeIdeas';
import { mealAiAvailable, rankWithMealAi, type RecipePriority } from '@/lib/meals/localMealAi';
import type { MealType } from '@/lib/meals/types';
import { mealSettingsFor, unresolvedFoodExclusion } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useAuthStore } from '@/stores/useAuthStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

const mealTypes = ['Any meal', 'breakfast', 'lunch', 'dinner', 'snack'] as const;
const methods = ['Any method', 'air-fryer', 'one-pan', 'oven', 'stovetop', 'no-cook', 'slow-cooker'] as const;
const timeOptions = [15, 30, 60, 120, 360].map((value) => ({ value, label: value < 60 ? `${value} min` : `${value / 60} hr` }));
const priorities = [
  { value: 'variety', label: 'Variety' }, { value: 'quick', label: 'Quicker' },
  { value: 'protein', label: 'Higher protein' }, { value: 'pantry', label: 'Use what I have' },
] as const;

export default function MealIdeasScreen() {
  const router = useRouter();
  const user = useMealsStore(activeMealsUser);
  const foodDefaults = useTrackerPreferences((state) => state.values.meals);
  const unresolved = unresolvedFoodExclusion(foodDefaults);
  const recordFeedback = useMealsStore((state) => state.recordSuggestionFeedback);
  const owner = useAuthStore((state) => state.authResolving ? null : state.user?.id ?? null);
  const [onlyVariations, setOnlyVariations] = useState(false);
  const [meal, setMeal] = useState<string>('Any meal');
  const [method, setMethod] = useState<string>('Any method');
  const [pantry, setPantry] = useState('');
  const [minutes, setMinutes] = useState<number>(30);
  const [priority, setPriority] = useState<RecipePriority>('variety');
  const [cursor, setCursor] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [ranked, setRanked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const activeRequest = useRef<AbortController | null>(null);

  const recentIds = useMemo(() => (user?.meals ?? []).flatMap((record) => {
    const match = record.providerId?.match(/^luminary:(.+):\d+$/);
    return match ? [match[1]] : [];
  }).slice(-14), [user?.meals]);
  const candidates = useMemo(() => unresolved ? [] : rankRecipeIdeas(onlyVariations ? recipeVariations : planningRecipes, {
    profile: mealSettingsFor(foodDefaults, user?.profile),
    mealType: meal === 'Any meal' ? undefined : meal as MealType,
    method: method === 'Any method' ? undefined : method as PreparationMethod,
    maxMinutes: minutes,
    priority,
    pantry,
    recentIds,
  }).filter(({ recipe }) => !hidden.includes(recipe.id)), [unresolved, foodDefaults, user?.profile, meal, method, minutes, pantry, priority, recentIds, hidden, onlyVariations]);

  useEffect(() => {
    setCursor(0);
    setRanked([]);
    setPending(false);
    setStatus('');
    return () => activeRequest.current?.abort();
  }, [candidates, owner]);

  const prioritised = ranked.flatMap((id) => candidates.find((choice) => choice.recipe.id === id) ?? []);
  const ordered = [...prioritised, ...candidates.filter(({ recipe }) => !ranked.includes(recipe.id))];
  const choice = ordered[cursor % ordered.length];
  const askForRanking = async () => {
    if (!owner || pending || candidates.length < 2) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    setStatus('');
    try {
      const submitted = candidates.slice(0, 8).map(({ recipe, minutes: time, matches }) => ({
        id: recipe.id,
        name: recipe.name,
        minutes: time,
        proteinGrams: recipe.nutrition.proteinG,
        matchingIngredients: matches.length,
      }));
      const ids = await rankWithMealAi(submitted, priority, controller.signal);
      if (controller.signal.aborted || useAuthStore.getState().user?.id !== owner) return;
      const valid = new Set(submitted.map(({ id }) => id));
      setRanked([...new Set(ids.filter((id) => valid.has(id)))]);
      setCursor(0);
      setStatus('The recipe order has been refreshed.');
    } catch {
      if (!controller.signal.aborted) setStatus('AI is unavailable. Your recipe matches are still here.');
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  };

  return (
    <MealScreen title="Recipe ideas" subtitle="Find something that fits your kitchen today">
      {user?.profile ? (
        <Text style={[type.bodySm, styles.muted]}>Your saved food preferences and exclusions apply to every suggestion.</Text>
      ) : (
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/meals/plan-builder')}>
          <Text style={[type.labelMd, styles.link]}>Set food preferences</Text>
        </Pressable>
      )}
      <View style={styles.fields}>
        <View style={styles.field}><SelectField label="Meal type" value={meal} options={mealTypes} onChange={setMeal} /></View>
        <View style={styles.field}><SelectField label="Cooking method" value={method} options={methods} onChange={setMethod} /></View>
      </View>
      <ChoiceGroup label="Time available" value={minutes} options={timeOptions} onChange={setMinutes} />
      <ChoiceGroup label="What matters today?" value={priority} options={priorities} onChange={setPriority} />
      <View style={styles.pantry}>
        <Text style={[type.labelMd, styles.muted]}>What do you have on hand?</Text>
        <TextInput
          value={pantry}
          onChangeText={setPantry}
          maxLength={400}
          placeholder="Chicken, spinach, rice"
          placeholderTextColor={palette.onSurfaceVariant}
          accessibilityLabel="Ingredients on hand"
          style={[type.bodyMd, styles.input]}
        />
      </View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: onlyVariations }}
        style={styles.secondary} onPress={() => setOnlyVariations((value) => !value)}>
        <Text style={[type.labelMd, styles.link]}>{onlyVariations ? 'Show all recipe ideas' : 'Build a new bowl'}</Text>
      </Pressable>
      {choice ? (
        <>
          <Text style={[type.titleMd, styles.title]}>{ordered.length} recipe matches</Text>
          <DynamicMealCard
            title={choice.recipe.name}
            recipeId={choice.recipe.id}
            imageUri={recipeImageUri(choice.recipe)}
            nutrition={choice.recipe.nutrition}
            detail={`${choice.minutes} min · ${choice.recipe.mealType} · per serving${choice.matches.length ? ` · You have ${choice.matches.join(', ')}` : ''}`}
            onPress={() => router.push({ pathname: '/meals/recipe', params: { id: choice.recipe.id, suggestion: '1' } })}
            actions={[
              ...(ordered.length > 1 ? [{
                icon: 'swap' as const, label: 'Show another recipe', onPress: () => setCursor((index) => index + 1),
              }] : []),
              {
                icon: 'close', label: 'Hide this idea', onPress: () => {
                  recordFeedback(choice.recipe.id, 'dismissed', { mealType: choice.recipe.mealType });
                  setHidden((current) => [...current, choice.recipe.id]);
                },
              },
            ]}
          />
        </>
      ) : (
        <Text accessibilityRole="alert" style={[type.bodyMd, styles.muted]}>{unresolved ?? 'No recipes fit these choices. Try a different meal type, cooking method or time.'}</Text>
      )}
      {mealAiAvailable() && candidates.length > 1 ? (
        <View style={styles.pantry}>
          <Text style={[type.bodySm, styles.muted]}>
            AI can reorder these matches using the recipes, cooking times, protein and the number of ingredients you have.
          </Text>
          <Pressable accessibilityRole="button" disabled={pending || !owner} onPress={() => void askForRanking()} style={styles.secondary}>
            <Text style={[type.labelMd, styles.link]}>{pending ? 'Refreshing…' : 'Use AI to reorder ideas'}</Text>
          </Pressable>
        </View>
      ) : null}
      {status ? <Text accessibilityRole="alert" style={[type.bodySm, styles.muted]}>{status}</Text> : null}
    </MealScreen>
  );
}

const styles = StyleSheet.create({
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: { flexBasis: 140, flexGrow: 1, minWidth: 0 },
  pantry: { gap: spacing.xs },
  input: { minHeight: 48, color: palette.onSurface, backgroundColor: palette.surfaceContainer, paddingHorizontal: spacing.md, borderRadius: radii.sm },
  secondary: { minHeight: 44, justifyContent: 'center' },
  title: { color: palette.onSurface },
  link: { color: palette.primary },
  muted: { color: palette.onSurfaceVariant },
});
