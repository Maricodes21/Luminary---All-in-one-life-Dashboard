import assert from 'node:assert/strict';
import test from 'node:test';
import { foodGroup, parseFoodQuery, rankAndDedupeFoods } from './foodRanking';
import { compatibleUnits, foodWeights, plainButter, searchPortion, portionFactor } from './foodPortions';
import { searchOfflineFoodCatalogue } from './offlineCatalogue';
import { componentBasisForFood, componentNutritionAt } from './componentNutrition';
import type { FoodSearchResult } from './types';

test('an ingredient beats a recent dish, while explicit brands and dish names win their own searches', () => {
  const butter = plainButter();
  const curry: FoodSearchResult = { ...butter, source: 'manual', id: 'recent:1', name: 'Butter chicken' };
  const brand = { ...butter, id: 'brand', name: 'Butter', brand: 'Clover' };
  const foods = [curry, brand, butter, ...searchOfflineFoodCatalogue('butter')];
  assert.equal(rankAndDedupeFoods('butter', foods)[0].id, butter.id);
  assert.equal(rankAndDedupeFoods('butter chicken', foods)[0].id, curry.id);
  assert.equal(rankAndDedupeFoods('clover butter', foods)[0].id, brand.id);
  assert.match(rankAndDedupeFoods('unsalted butter', foods)[0].name, /unsalted/i);
  assert.equal(rankAndDedupeFoods('butter', foods).filter(food => food.name === 'Butter, salted').length, 1);
});

test('search and meal entry use the same food-specific amounts', () => {
  const food = plainButter();
  const grams = foodWeights(food);
  for (const [text, expected] of [['butter', 34], ['1 tbsp butter', 102], ['10g butter', 72], ['0,5 tablespoon of butter', 51], ['1 serving butter', 36]] as const) {
    const request = parseFoodQuery(text);
    assert.equal(request.name, 'butter');
    const portion = searchPortion(food, request)!;
    assert.equal(Math.round(portion.nutrition.calories), expected);
    assert.equal(Math.round(portion.nutrition.calories * portionFactor('tbsp', grams) / portionFactor(portion.unit, grams) / portion.quantity), 102);
  }
  assert.deepEqual(compatibleUnits('serving', {}), ['serving']);
  assert.ok(!compatibleUnits('g', {}).includes('tsp'));
  assert.equal(searchPortion(searchOfflineFoodCatalogue('boiled broccoli')[0], parseFoodQuery('1 tsp broccoli'))?.unit, 'g');
});

test('a product label can define a measured serving without assuming a cup weight', () => {
  const product: FoodSearchResult = {
    ...plainButter(), providerId: 'product', name: 'Yoghurt',
    servings: [{ id: 'pack', unit: 'serving', quantity: 1, grams: 125,
      nutrition: { calories: 100, proteinG: null, carbsG: 8, fatG: 3 } }],
    nutritionBasis: 'label_serving',
  };
  assert.equal(searchPortion(product, { quantity: 250, unit: 'g' })?.nutrition.calories, 200);
  assert.equal(searchPortion(product, { quantity: 250, unit: 'g' })?.nutrition.proteinG, null);
  assert.equal(searchPortion(product, { quantity: 1, unit: 'cup' })?.unit, 'serving');
});

test('household measures use the matched food for ingredient review and search', () => {
  for (const [query, grams] of [['honey', 21], ['olive oil', 13.5], ['white sugar', 12]] as const) {
    const food = rankAndDedupeFoods(query, searchOfflineFoodCatalogue(query))[0];
    const basis = componentBasisForFood(food, 'tbsp')!;
    assert.equal(foodWeights(food).tbsp, grams);
    assert.deepEqual(componentNutritionAt(basis, 1, 'tbsp'), componentNutritionAt(basis, grams, 'g'));
    assert.equal(searchPortion(food, parseFoodQuery('1 tbsp ' + query))?.unit, 'tbsp');
  }
});

test('common ingredients start with a simple catalogue record ahead of prepared dishes', () => {
  for (const query of ['apple', 'banana', 'rice', 'milk', 'egg', 'bread', 'chicken', 'sugar']) {
    const results = rankAndDedupeFoods(query, searchOfflineFoodCatalogue(query));
    assert.equal(foodGroup(query, results[0]), 'Best match', query + ' returned ' + results[0]?.name);
  }
});
