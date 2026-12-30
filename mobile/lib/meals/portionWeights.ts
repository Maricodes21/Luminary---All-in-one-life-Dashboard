import type { FoodSearchResult } from './types';

export function normalizePortionUnit(value: string) {
  const unit = value.trim().toLowerCase();
  const aliases: Record<string, string> = {
    gram: 'g', grams: 'g', kilogram: 'kg', kilograms: 'kg',
    millilitre: 'ml', millilitres: 'ml', milliliter: 'ml', milliliters: 'ml',
    litre: 'l', litres: 'l', liter: 'l', liters: 'l',
    cups: 'cup', tablespoons: 'tbsp', tablespoon: 'tbsp', teaspoons: 'tsp', teaspoon: 'tsp',
    servings: 'serving', slices: 'slice', pieces: 'piece',
  };
  return Object.hasOwn(aliases, unit) ? aliases[unit] : unit;
}

export type PortionWeights = Record<string, number>;

// Each household measure belongs to a specific food. Never infer density from a name.
// USDA SR 01001 and 04053, and Foods Commonly Eaten in the United States, tables 2.091–2.092.
// https://fdc.nal.usda.gov/fdc-datasets/SR-Legacy-Archive/sr26_doc.pdf#page=45
// https://www.nal.usda.gov/sites/default/files/page-files/Total%20Kcal.pdf#page=13
// https://www.ars.usda.gov/ARSUserFiles/80400530/pdf/portion.pdf#page=244
export const butterId = 'usda:01001';
const butter = { tsp: 14.2 / 3, tbsp: 14.2, serving: 5 };
const references: Record<string, PortionWeights> = {
  [butterId]: butter,
  'cofid:2021:17-685': butter, // salted
  'cofid:2021:17-661': butter, // unsalted
  'cofid:2021:17-050': { tsp: 7, tbsp: 21 }, // honey
  'cofid:2021:17-063': { tsp: 4, tbsp: 12 }, // white sugar
  'cofid:2021:17-038': { tsp: 4.5, tbsp: 13.5 }, // olive oil
};

export function referenceWeights(id?: string): PortionWeights | undefined {
  return id && Object.hasOwn(references, id) ? references[id] : undefined;
}

export function foodWeights(food: FoodSearchResult) {
  const weights: PortionWeights = {};
  for (const serving of food.servings) {
    if (serving.grams && Number.isFinite(serving.grams) && serving.grams > 0 && serving.quantity > 0) {
      const unit = normalizePortionUnit(serving.unit);
      if (!['g', 'kg'].includes(unit)) weights[unit] = serving.grams / serving.quantity;
    }
  }
  const reference = referenceWeights(food.providerId);
  return { ...reference, ...weights };
}
