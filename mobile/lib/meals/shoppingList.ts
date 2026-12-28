import { getRecipeById } from './catalog';
import type { GroceryPrice } from '../groceryBudget';
import type { MealPlan } from './types';

export type ShoppingCategory = 'Produce' | 'Protein' | 'Dairy' | 'Pantry' | 'Frozen' | 'Other';
export type ShoppingItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: ShoppingCategory;
  mealCount: number;
};

export function buildShoppingList(plan: MealPlan): ShoppingItem[] {
  const consolidated = new Map<string, ShoppingItem>();
  for (const entry of plan.entries) {
    const recipe = entry.recipeSnapshot ?? getRecipeById(entry.recipeId ?? '');
    if (!recipe) continue;
    const seen = new Set<string>();
    for (const ingredient of recipe.ingredients) {
      const name = shoppingName(ingredient.name);
      if (!name) continue;
      const rawUnit = ingredient.unit?.trim().toLowerCase() || 'item';
      const [unit, factor] = shoppingUnits.get(rawUnit) ?? [rawUnit, 1];
      const key = `${normalizeIngredient(name)}:${unit}`;
      const current = consolidated.get(key);
      const quantity =
        Math.max(0, ingredient.quantity ?? 0) * factor *
        Math.max(0, entry.cookServings ?? (entry.servingQuantity || 1)) /
        Math.max(1, recipe.servings);
      if (current) {
        current.quantity += quantity;
        if (!seen.has(key)) current.mealCount += 1;
      } else {
        consolidated.set(key, {
          id: key,
          name,
          quantity,
          unit,
          category: categorize(name),
          mealCount: 1,
        });
      }
      seen.add(key);
    }
  }
  return [...consolidated.values()].map((item) => ({ ...item, quantity: round(item.quantity) })).sort(
    (left, right) =>
      left.category.localeCompare(right.category) || left.name.localeCompare(right.name),
  );
}

// Merge only equivalent measures. Can sizes and the weight of a cup depend on the product.
const shoppingUnits = new Map<string, [string, number]>([
  ['grams', ['g', 1]], ['gram', ['g', 1]], ['kg', ['g', 1000]],
  ['l', ['ml', 1000]], ['litres', ['ml', 1000]], ['litre', ['ml', 1000]],
  ['cups', ['cup', 1]], ['cans', ['can', 1]], ['tin', ['can', 1]], ['tins', ['can', 1]],
  ['tablespoons', ['tbsp', 1]], ['tablespoon', ['tbsp', 1]],
  ['teaspoons', ['tsp', 1]], ['teaspoon', ['tsp', 1]],
  ['items', ['item', 1]], ['slices', ['slice', 1]], ['cloves', ['clove', 1]],
]);

// Price keys from earlier plans used the raw unit and ingredient name. Convert
// both pack size and pantry stock so a price per kilogram still buys 1000 g.
export function shoppingPrices(saved: Readonly<Record<string, GroceryPrice>>) {
  const prices: Record<string, GroceryPrice> = {};
  for (const [key, value] of Object.entries(saved)) {
    const split = key.lastIndexOf(':');
    if (split < 1) continue;
    const rawUnit = key.slice(split + 1);
    const [unit, factor] = shoppingUnits.get(rawUnit) ?? [rawUnit, 1];
    const name = normalizeIngredient(shoppingName(key.slice(0, split)));
    const id = name + ':' + unit;
    const existing = prices[id];
    if (existing && existing.recordedOn > value.recordedOn) continue;
    if (existing?.recordedOn === value.recordedOn && key !== id) continue;
    prices[id] = { ...value, packQuantity: value.packQuantity * factor, onHand: value.onHand * factor };
  }
  return prices;
}

function shoppingName(value: string) {
  const name = value.trim().replace(/\s+/g, ' ');
  // Pantry beans in the catalogue can be listed as canned, drained or plain.
  // Keep dried legumes and prepared products such as chickpea flour separate.
  const beans = name.match(/^(?:(?:canned|tinned|drained|rinsed|cooked) )*(black beans?|chickpeas?|garbanzo beans?)(?:[, ]+(?:drained|rinsed|and))*$/i);
  if (beans) return /^black/i.test(beans[1]) ? 'Black beans' : 'Chickpeas';
  return name;
}

export function groupShoppingList(items: readonly ShoppingItem[]) {
  const groups = new Map<string, { id: string; name: string; category: ShoppingCategory; quantities: ShoppingItem[] }>();
  for (const item of items) {
    const id = normalizeIngredient(item.name);
    const group = groups.get(id);
    if (group) group.quantities.push(item);
    else groups.set(id, { id, name: item.name, category: item.category, quantities: [item] });
  }
  return [...groups.values()];
}

function categorize(name: string): ShoppingCategory {
  const value = name.toLowerCase();
  if (/\b(frozen|ice)\b/.test(value)) return 'Frozen';
  if (
    /spinach|tomato|onion|pepper|lettuce|cucumber|carrot|broccoli|berry|berries|banana|apple|lemon|lime|avocado|herb|potato|mushroom|fruit|vegetable/.test(
      value,
    )
  )
    return 'Produce';
  if (/chicken|beef|turkey|pork|fish|salmon|hake|tuna|egg|tofu|lentil|bean|chickpea/.test(value))
    return 'Protein';
  if (/milk|yoghurt|yogurt|cheese|cottage|cream/.test(value)) return 'Dairy';
  if (
    /rice|oat|pasta|couscous|bread|wrap|oil|spice|sauce|stock|flour|seed|nut|granola|honey/.test(
      value,
    )
  )
    return 'Pantry';
  return 'Other';
}

function normalizeIngredient(value: string) {
  return value
    .toLowerCase()
    .replace(/\b(fresh|chopped|diced|sliced|large|small)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function round(value: number) {
  return Math.round(value * 100) / 100;
}
