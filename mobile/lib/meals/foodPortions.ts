import type { FoodSearchResult } from './types';
import { componentBasisForFood, componentNutritionAt } from './componentNutrition';
import { butterId, foodWeights, normalizePortionUnit, referenceWeights, type PortionWeights } from './portionWeights';
export { foodWeights } from './portionWeights';

export function plainButter(): FoodSearchResult {
  const nutrition = { calories: 717, proteinG: 0.85, carbsG: 0.06, fatG: 81.11 };
  return {
    id: butterId, providerId: butterId, name: 'Butter, salted', source: 'usda',
    sourceUrls: ['https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR/sr28/reports/sr28fg01.pdf#page=10'],
    sourceVersion: 'USDA SR28 01001', verificationStatus: 'verified',
    nutritionBasis: 'per_100_g', nutrition,
    servings: [{ id: butterId + ':100g', quantity: 100, unit: 'g', grams: 100, nutrition }],
  };
}

export function portionWeights(providerId?: string, serialized?: string): PortionWeights {
  const reference = referenceWeights(providerId);
  if (reference) return reference;
  if (!serialized) return {};
  try {
    const parsed = JSON.parse(serialized);
    return Object.fromEntries(Object.entries(parsed).filter(([, n]) =>
      typeof n === 'number' && n > 0 && Number.isFinite(n))) as PortionWeights;
  } catch {
    return {};
  }
}

export function gramsInUnit(unit: string, weights: PortionWeights) {
  const key = normalizePortionUnit(unit);
  if (key === 'g') return 1;
  if (key === 'kg') return 1000;
  return Object.hasOwn(weights, key) ? weights[key] : undefined;
}

export function portionFactor(unit: string, weights: PortionWeights) {
  const key = normalizePortionUnit(unit);
  return gramsInUnit(unit, weights) ?? (key === 'l' ? 1000 : 1);
}

export function compatibleUnits(unit: string, weights: PortionWeights) {
  const key = normalizePortionUnit(unit);
  if (gramsInUnit(key, weights)) {
    return [...new Set([unit, 'g', ...Object.keys(weights), 'kg'])];
  }
  return key === 'ml' || key === 'l' ? [...new Set([unit, 'ml', 'l'])] : [unit];
}

export function searchPortion(food: FoodSearchResult, request: { quantity?: number; unit?: string }) {
  const basis = componentBasisForFood(food, request.unit ?? '');
  if (!basis) return null;
  const preferSpoon = referenceWeights(food.providerId) && !food.id.startsWith('recent:');
  const unit = request.unit ?? (preferSpoon ? 'tsp' : basis.unit);
  const quantity = request.quantity ?? (preferSpoon ? 1 : basis.quantity);
  const nutrition = componentNutritionAt(basis, quantity, unit);
  if (!nutrition) return basis;
  return { quantity, unit, nutrition };
}
