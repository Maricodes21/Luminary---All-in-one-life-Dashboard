import {
  componentBasisForFood,
  componentNutritionAt,
  normalizePortionUnit,
  totalComponentNutrition,
} from './componentNutrition';
import type { MealDescriptionDraft, ParsedMealPart } from './descriptionParser';
import type { FoodSearchResult, NutritionValues } from './types';

export type CataloguePortion = {
  food: FoodSearchResult;
  quantity: number;
  unit: string;
  nutrition: NutritionValues;
};

export type DescriptionFood = {
  item: ParsedMealPart;
  candidates: FoodSearchResult[];
  portion: CataloguePortion | null;
};

export function foodWords(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu, '')
    .match(/[\p{L}\p{N}]+/gu)?.map((word) => word.replace(/(?<!s)s$/, '')) ?? [];
}

function containsWords(words: string[], phrase: string[]) {
  return phrase.length > 0 && phrase.every((word) => words.includes(word));
}

export function catalogueFoodsFor(
  name: string,
  exclusions: string[],
  foods: FoodSearchResult[],
) {
  const wanted = foodWords(name);
  const omitted = exclusions.map(foodWords);
  return foods.filter((food) => {
    const words = foodWords(food.name);
    return food.source !== 'grounded_web' && food.source !== 'manual' && food.source !== 'ai_vision' &&
      food.verificationStatus !== 'sourced_unverified' &&
      (food.source !== 'community' || food.verificationStatus === 'verified') &&
      containsWords(words, wanted) && !omitted.some((part) => containsWords(words, part));
  });
}

export function cataloguePortion(
  item: ParsedMealPart,
  food: FoodSearchResult,
  useRecordPortion = false,
): CataloguePortion | null {
  const amount = Number(item.quantity.replace(',', '.'));
  const unit = normalizePortionUnit(item.unit);
  const namedPiece = unit === 'piece' && food.servings.find((serving) =>
    foodWords(serving.unit).join(' ') === foodWords(item.name).at(-1),
  );
  const basis = componentBasisForFood(food, namedPiece ? namedPiece.unit : unit);
  if (!basis) return null;
  if (amount > 0) {
    const matchedUnit = namedPiece ? namedPiece.unit : item.unit;
    const nutrition = componentNutritionAt(basis, amount, matchedUnit);
    if (nutrition) return { food, quantity: amount, unit: matchedUnit, nutrition };
  }
  return useRecordPortion
    ? { food, quantity: basis.quantity, unit: basis.unit, nutrition: basis.nutrition }
    : null;
}

export function matchDescribedFood(
  item: ParsedMealPart,
  exclusions: string[],
  foods: FoodSearchResult[],
): DescriptionFood {
  const candidates = catalogueFoodsFor(item.name, exclusions, foods);
  const exactName = foodWords(item.name).sort().join(' ');
  const exactMatches = candidates.filter((food) => foodWords(food.name).sort().join(' ') === exactName);
  return {
    item,
    candidates: candidates.slice(0, 4),
    portion: exactMatches.length === 1 ? cataloguePortion(item, exactMatches[0]) : null,
  };
}

export function summarizeDescribedMeal(draft: MealDescriptionDraft, foods: DescriptionFood[]) {
  const portions = foods.map((food) => food.portion);
  const complete = portions.length > 0 && portions.every((portion) => portion !== null);
  const first = foods[0]?.item;
  const single = foods.length === 1;
  const title = foods.map(({ item }) => item.name.trim()).filter(Boolean).join(', ');
  const sources = complete ? [...new Set(portions.map(({ food }) =>
    [food.name, food.sourceVersion, food.sourceUrls?.[0]].filter(Boolean).join(' · '),
  ))] : [];
  return {
    name: title ? title[0].toUpperCase() + title.slice(1) : '',
    quantity: single ? portions[0]?.quantity.toString() ?? first?.quantity ?? '' : complete ? '1' : '',
    unit: single ? portions[0]?.unit ?? first?.unit ?? '' : complete ? 'meal' : '',
    nutrition: complete ? totalComponentNutrition(portions.map(({ nutrition }) => nutrition)) : null,
    exclusions: draft.exclusions,
    sources,
  };
}

export type DescribedMealDetails = ReturnType<typeof summarizeDescribedMeal>;
