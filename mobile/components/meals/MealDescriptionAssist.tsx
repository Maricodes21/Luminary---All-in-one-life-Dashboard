import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { Icon } from '@/components/ui/Icon';
import {
  cataloguePortion,
  matchDescribedFood,
  summarizeDescribedMeal,
  type DescribedMealDetails,
  type DescriptionFood,
} from '@/lib/meals/descriptionNutrition';
import { previewMealDescription, reconcileMealDescription, type MealDescriptionDraft } from '@/lib/meals/descriptionParser';
import { describeWithMealAi, mealAiAvailable, MealAiError } from '@/lib/meals/localMealAi';
import { searchOfflineFoodCatalogue } from '@/lib/meals/offlineCatalogue';
import { searchFoods } from '@/lib/meals/search';
import type { FoodSearchResult } from '@/lib/meals/types';
import { useAuthStore } from '@/stores/useAuthStore';

type MealDescriptionAssistProps = {
  locale: string;
  initialOpen: boolean;
  onFill: (details: DescribedMealDetails) => void;
};

export function MealDescriptionAssist({ locale, initialOpen, onFill }: MealDescriptionAssistProps) {
  const owner = useAuthStore((state) => state.authResolving ? null : state.user?.id ?? null);
  const [open, setOpen] = useState(initialOpen);
  const [description, setDescription] = useState('');
  const [review, setReview] = useState<{ draft: MealDescriptionDraft; foods: DescriptionFood[] } | null>(null);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const onlineAi = mealAiAvailable();
  const canFill = !!owner && !pending && description.trim().length > 1;

  useEffect(() => {
    setPending(false);
    setReview(null);
    setStatus('');
    return () => request.current?.abort();
  }, [owner]);

  function updateDescription(value: string) {
    request.current?.abort();
    setDescription(value);
    setReview(null);
    setStatus('');
    setPending(false);
  }

  async function fill() {
    if (!canFill) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const stillCurrent = () => !controller.signal.aborted && useAuthStore.getState().user?.id === owner;
    setPending(true);
    setReview(null);
    setStatus('');
    let draft = previewMealDescription(description);
    let modelNotice = '';
    try {
      if (onlineAi) {
        try {
          const assisted = await describeWithMealAi(description, controller.signal);
          draft = reconcileMealDescription(draft, assisted);
        } catch (error) {
          modelNotice = error instanceof MealAiError
            ? error.message
            : 'AI is unavailable. We checked the food catalogue using your description.';
        }
      }
      if (!stillCurrent()) return;
      const foods: DescriptionFood[] = [];
      for (let start = 0; start < draft.items.length; start += 3) {
        const rows = await Promise.all(draft.items.slice(start, start + 3).map(async (item) => {
          const offline = matchDescribedFood(item, draft.exclusions, searchOfflineFoodCatalogue(item.name));
          if (offline.portion) return offline;
          const catalogue = await searchFoods(item.name, locale, [], { catalogueOnly: true });
          return matchDescribedFood(item, draft.exclusions, catalogue);
        }));
        if (!stillCurrent()) return;
        foods.push(...rows);
      }
      if (!foods.length) {
        setStatus('Add a food or meal name to look it up.');
        return;
      }
      setReview({ draft, foods });
      setStatus(modelNotice);
      onFill(summarizeDescribedMeal(draft, foods));
    } catch {
      if (stillCurrent()) setStatus('The catalogue lookup could not finish. Enter the values you know below.');
    } finally {
      if (stillCurrent()) setPending(false);
    }
  }

  function select(index: number, candidate: FoodSearchResult) {
    if (!review) return;
    const foods = review.foods.map((food, position) => position === index
      ? { ...food, portion: cataloguePortion(food.item, candidate, true) }
      : food);
    setReview({ ...review, foods });
    onFill(summarizeDescribedMeal(review.draft, foods));
  }

  return (
    <View style={styles.panel}>
      <Pressable
        onPress={() => setOpen((current) => !current)}
        style={styles.toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Icon name="sparkles" size={spacing.lg} color={palette.primary} />
        <Text style={[type.titleMd, styles.toggleText]}>Fill from a description</Text>
        <Icon name={open ? 'close' : 'plus'} size={spacing.md} color={palette.primary} />
      </Pressable>
      {open ? (
        <View style={styles.body}>
          <Text style={[type.labelMd, styles.muted]}>Meal description</Text>
          <TextInput
            value={description}
            onChangeText={updateDescription}
            multiline
            maxLength={900}
            textAlignVertical="top"
            placeholder="A pulled pork pie, or 150 g boiled broccoli"
            placeholderTextColor={palette.onSurfaceVariant}
            style={[type.bodyMd, styles.input]}
            accessibilityLabel="Meal description"
          />
          {onlineAi ? (
            <Text style={[type.bodySm, styles.muted]}>Uses Luminary’s self-hosted AI.</Text>
          ) : null}
          <Pressable
            onPress={() => void fill()}
            disabled={!canFill}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canFill, busy: pending }}
            style={[styles.fill, !canFill && styles.disabled]}
          >
            <Text style={[type.labelMd, styles.fillText]}>
              {pending ? 'Finding food matches…' : 'Fill meal details'}
            </Text>
          </Pressable>
          {status && !review?.foods.some((food) => food.candidates.length > 0) ? (
            <Text style={[type.bodySm, styles.muted]} accessibilityLiveRegion="polite">{status}</Text>
          ) : null}
          {review?.draft.exclusions.length ? (
            <Text style={[type.bodySm, styles.muted]}>Excluded · {review.draft.exclusions.join(', ')}</Text>
          ) : null}
          {review?.foods.every((food) => food.portion) ? (
            <Text style={[type.bodySm, styles.muted]} accessibilityLiveRegion="polite">Review the catalogue values in the form below.</Text>
          ) : null}
          {review?.foods.map(({ item, candidates, portion }, index) => {
            if (portion) return null;
            return (
              <View style={styles.matches} key={`${item.name}-${index}`} accessibilityLiveRegion="polite">
                <Text style={[type.labelMd, styles.name]}>{item.name}</Text>
                <Text style={[type.bodySm, styles.muted]}>
                  {candidates.length
                    ? 'Choose a matching food and portion.'
                    : 'No catalogue match found. Enter the values you know below.'}
                </Text>
                {candidates.map((food) => {
                  const option = cataloguePortion(item, food, true);
                  if (!option) return null;
                  return (
                    <Pressable key={food.id} onPress={() => select(index, food)} style={styles.match} accessibilityRole="button">
                      <Text style={[type.labelMd, styles.name]}>{food.name}</Text>
                      <Text style={[type.bodySm, styles.muted]}>Use {option.quantity} {option.unit}</Text>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: palette.surfaceContainerLow, borderRadius: radii.md },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  toggleText: { flex: 1, color: palette.onSurface },
  body: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  input: {
    minHeight: spacing['3xl'] + spacing.lg,
    padding: spacing.sm,
    borderRadius: radii.sm,
    color: palette.onSurface,
    backgroundColor: palette.surfaceContainer,
  },
  muted: { color: palette.onSurfaceVariant },
  name: { color: palette.onSurface },
  fill: {
    minHeight: spacing['2xl'],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: palette.primaryContainer,
  },
  fillText: { color: palette.primary },
  disabled: { opacity: 0.55 },
  matches: { gap: spacing.xs, marginTop: spacing.xs },
  match: {
    minHeight: spacing['2xl'],
    padding: spacing.sm,
    gap: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainerHigh,
  },
});
