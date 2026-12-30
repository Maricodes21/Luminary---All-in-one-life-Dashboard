import { foodWeights, normalizePortionUnit } from './portionWeights';
import type { FoodSearchResult, NutritionValues } from './types';

export type ComponentBasis = {
  unitGrams?: Record<string, number>;
  quantity: number;
  unit: string;
  grams?: number | null;
  nutrition: NutritionValues;
};

export { normalizePortionUnit } from './portionWeights';

export function componentNutritionAt(basis: ComponentBasis, quantity: number, unit: string) {
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(basis.quantity) || basis.quantity <= 0) return null;
  const desired = normalizePortionUnit(unit);
  const source = normalizePortionUnit(basis.unit);
  if (!desired || !source) return null;
  if (basis.unitGrams && Object.hasOwn(basis.unitGrams, desired) && source === 'g' && desired !== 'g' && desired !== 'kg') {
    return scaleComponentNutrition(basis.nutrition, basis.quantity, quantity * basis.unitGrams[desired]);
  }
  if (desired === source) return scaleComponentNutrition(basis.nutrition, basis.quantity, quantity);
  const metric = { g: ['mass', 1], kg: ['mass', 1000], ml: ['volume', 1], l: ['volume', 1000] } as const;
  const from = Object.hasOwn(metric, source) ? metric[source as keyof typeof metric] : null;
  const to = Object.hasOwn(metric, desired) ? metric[desired as keyof typeof metric] : null;
  if (from && to && from[0] === to[0]) {
    return scaleComponentNutrition(basis.nutrition, basis.quantity * from[1], quantity * to[1]);
  }
  if (to?.[0] === 'mass' && typeof basis.grams === 'number' && Number.isFinite(basis.grams) && basis.grams > 0) {
    return scaleComponentNutrition(basis.nutrition, basis.grams, quantity * to[1]);
  }
  return null;
}

export function componentBasisForFood(result: FoodSearchResult, requestedUnit: string): ComponentBasis | null {
  const bases = result.servings.filter((serving) => serving.quantity > 0 && !!serving.unit)
    .flatMap((serving): ComponentBasis[] => {
      if (serving.nutrition) return [{ quantity: serving.quantity, unit: serving.unit, grams: serving.grams, nutrition: serving.nutrition }];
      if (result.servings.length === 1 && result.nutrition && result.nutritionBasis !== 'per_100_g') {
        return [{ quantity: serving.quantity, unit: serving.unit, grams: serving.grams, nutrition: result.nutrition }];
      }
      return [];
    });
  if (result.nutrition && result.nutritionBasis === 'per_100_g') {
    bases.push({ quantity: 100, unit: 'g', nutrition: result.nutrition });
  }
  const weights = foodWeights(result);
  if (Object.keys(weights).length) {
    for (const basis of bases) {
      if (normalizePortionUnit(basis.unit) === 'g') basis.unitGrams = weights;
    }
  }
  return bases.find((basis) => componentNutritionAt(basis, 1, requestedUnit) !== null)
    ?? bases[0] ?? null;
}

export function ingredientPortionForFood(
  result: FoodSearchResult,
  portion: { quantity: string; unit: string },
  useRecordPortion: boolean,
) {
  const basis = componentBasisForFood(result, useRecordPortion ? '' : portion.unit);
  if (!basis) return null;
  return {
    basis,
    quantity: useRecordPortion ? String(basis.quantity) : portion.quantity,
    unit: useRecordPortion ? basis.unit : portion.unit,
  };
}

export function scaleComponentNutrition(
  nutrition: NutritionValues,
  basisQuantity: number,
  targetQuantity: number,
): NutritionValues {
  if (!Number.isFinite(basisQuantity) || basisQuantity <= 0) return nutrition;
  const scale = targetQuantity / basisQuantity;
  return {
    calories: nutrition.calories * scale,
    proteinG: nutrition.proteinG == null ? null : nutrition.proteinG * scale,
    carbsG: nutrition.carbsG == null ? null : nutrition.carbsG * scale,
    fatG: nutrition.fatG == null ? null : nutrition.fatG * scale,
  };
}

export function totalComponentNutrition(components: NutritionValues[]): NutritionValues {
  return {
    calories: components.reduce((sum, item) => sum + item.calories, 0),
    proteinG: sumKnown(components.map((item) => item.proteinG)),
    carbsG: sumKnown(components.map((item) => item.carbsG)),
    fatG: sumKnown(components.map((item) => item.fatG)),
  };
}

function sumKnown(values: Array<number | null>) {
  return values.every((value): value is number => value != null)
    ? values.reduce((sum, value) => sum + value, 0)
    : null;
}
