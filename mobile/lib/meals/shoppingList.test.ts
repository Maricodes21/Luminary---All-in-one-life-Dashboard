import assert from 'node:assert/strict';
import test from 'node:test';
import { buildShoppingList, groupShoppingList, shoppingPrices } from './shoppingList';
import type { MealPlan } from './types';

test('shopping list consolidates matching ingredient quantities', () => {
  const plan: MealPlan = {
    id: 'p',
    weekOf: '2026-08-10',
    title: 'Week',
    createdAt: '',
    entries: ['a', 'b'].map((id) => ({
      id,
      localDate: '2026-08-10',
      mealType: 'dinner',
      name: id,
      source: 'curated',
      servingQuantity: 1,
      servingUnit: 'serving',
      recipeSnapshot: {
        id,
        name: id,
        source: 'curated',
        servings: 1,
        ingredients: [{ id: `${id}-rice`, name: 'Cooked rice', quantity: 100, unit: 'g' }],
        steps: [],
        substitutions: [],
        dietaryTags: [],
      },
    })),
  };
  const list = buildShoppingList(plan);
  assert.equal(list.length, 1);
  assert.equal(list[0]?.quantity, 200);
  assert.equal(list[0]?.mealCount, 2);
});

test('shopping list scales a multi-serving recipe to the planned portion', () => {
  const plan: MealPlan = {
    id: 'scaled', weekOf: '2026-08-10', title: 'Scaled week', createdAt: '',
    entries: [{
      id: 'portion', localDate: '2026-08-10', mealType: 'dinner', name: 'Rice bowl',
      source: 'curated', servingQuantity: 1.5, servingUnit: 'serving',
      recipeSnapshot: {
        id: 'recipe_rice_bowl', name: 'Rice bowl', source: 'curated', servings: 2,
        ingredients: [{ id: 'rice', name: 'Cooked rice', quantity: 200, unit: 'g' }],
        steps: [], substitutions: [], dietaryTags: [],
      },
    }],
  };
  assert.equal(buildShoppingList(plan)[0]?.quantity, 150);
});

test('one tick per ingredient retains incompatible units and combines equivalent amounts', () => {
  const plan: MealPlan = {
    id: 'p', weekOf: '2026-08-10', title: 'Shopping', createdAt: '',
    entries: ['a', 'b'].map((id) => ({
      id, localDate: '2026-08-10', mealType: 'lunch', name: 'Salad', source: 'curated',
      servingQuantity: 1, servingUnit: 'portion', recipeSnapshot: {
        id, name: 'Bean salad', source: 'curated', servings: 1,
        ingredients: [
          { id: 'a', name: 'Black beans', quantity: 0.75, unit: 'cup' },
          { id: 'b', name: 'canned black beans', quantity: 100, unit: 'g' },
          { id: 'c', name: 'Black Beans', quantity: 1, unit: 'can' },
          { id: 'd', name: 'Canned chickpeas', quantity: 1.5, unit: 'cups' },
          { id: 'e', name: 'Chickpeas', quantity: 0.5, unit: 'cup' },
          { id: 'f', name: 'dried chickpeas', quantity: 0.25, unit: 'kg' },
          { id: 'g', name: 'Dried chickpeas', quantity: 75, unit: 'g' },
          { id: 'h', name: 'Chickpea flour', quantity: 35, unit: 'g' },
        ], steps: [], substitutions: [], dietaryTags: [],
      },
    })),
  };
  const rows = groupShoppingList(buildShoppingList(plan));
  assert.equal(rows.length, 4);
  const beans = rows.find((item) => item.name === 'Black beans');
  assert.deepEqual(Object.fromEntries(beans!.quantities.map((item) => [item.unit, item.quantity])), { g: 200, cup: 1.5, can: 2 });
  const peas = rows.find((item) => item.name === 'Chickpeas');
  assert.equal(peas?.quantities[0].quantity, 4);
  assert.equal(peas?.quantities[0].mealCount, 2);
  assert.equal(rows.find((item) => item.name === 'dried chickpeas')?.quantities[0].quantity, 650);
});

test('saved pack and pantry quantities remain usable after grouping', () => {
  const price = { packQuantity: 1, onHand: 0.25, priceCents: 2950, recordedOn: '2026-07-10' };
  const prices = shoppingPrices({ 'canned black beans:kg': price, 'chickpeas:cup': price });
  assert.deepEqual(prices['black beans:g'], { ...price, packQuantity: 1000, onHand: 250 });
  assert.deepEqual(prices['chickpeas:cup'], price);
  const updated = { ...price, priceCents: 1800, packQuantity: 500 };
  assert.equal(shoppingPrices({ 'black beans:g': updated, 'canned black beans:kg': price })['black beans:g'].priceCents, 1800);
});
