import assert from 'node:assert/strict';
import test from 'node:test';
import { recipeCatalog } from './catalog';
import { componentBasisForFood, componentNutritionAt } from './componentNutrition';
import { searchOfflineFoodCatalogue } from './offlineCatalogue';
import { rankRecipeIdeas } from './recipeIdeas';
import type { FoodSearchResult } from './types';

const cookedRice: FoodSearchResult = {
  id: 'rice', name: 'Cooked rice', source: 'usda',
  nutritionBasis: 'per_100_g',
  nutrition: { calories: 130, proteinG: 2.7, carbsG: 28.2, fatG: null },
  servings: [{ id: 'g', quantity: 100, unit: 'g' }],
};

test('nutrition uses the typed amount and never assumes a food density', () => {
  const basis = componentBasisForFood(cookedRice, 'kg');
  assert.ok(basis);
  assert.equal(componentNutritionAt(basis, 0.15, 'kg')?.calories, 195);
  assert.equal(componentNutritionAt(basis, 150, 'grams')?.fatG, null);
  assert.equal(componentNutritionAt(basis, 1, 'cup'), null);
  assert.equal(componentNutritionAt(basis, 150, 'ml'), null);
  assert.equal(componentNutritionAt(basis, 0, 'g'), null);
});

test('a measured serving can convert to mass using the weight from its record', () => {
  const basis = componentBasisForFood({
    ...cookedRice,
    servings: [{ id: 'cup', quantity: 1, unit: 'cup', grams: 160, nutrition: { calories: 208, proteinG: 4.32, carbsG: 45.12, fatG: null } }],
  }, 'cup');
  assert.ok(basis);
  assert.equal(componentNutritionAt(basis, 0.5, 'cup')?.calories, 104);
  assert.equal(componentNutritionAt(basis, 80, 'g')?.calories, 104);
});

test('the offline catalogue returns an attributed per-100 g food record', () => {
  const results = searchOfflineFoodCatalogue('boiled broccoli');
  assert.ok(results.length > 0);
  assert.ok(results.every((food) => food.nutritionBasis === 'per_100_g' && food.sourceVersion === 'CoFID 2021'));
  assert.equal(results[0].servings[0].quantity, 100);
  assert.deepEqual(searchOfflineFoodCatalogue('unlisted-fixture'), []);
});

test('recipe ideas apply saved exclusions and rotate according to time and pantry', () => {
  const ideas = rankRecipeIdeas(recipeCatalog, {
    pantry: 'rice, spinach',
    maxMinutes: 30,
    mealType: 'dinner',
    priority: 'pantry',
    profile: { dislikedIngredients: ['chicken'], foodAllergies: ['peanuts'] },
  });
  assert.ok(ideas.length > 0);
  assert.ok(ideas.every(({ recipe, minutes }) => recipe.mealType === 'dinner' &&
    minutes <= 30 && recipe.ingredients.every((item) => !/chicken|peanut/i.test(item.name))));
  assert.ok(ideas.every((idea, index) => index === 0 || ideas[index - 1].matches.length >= idea.matches.length));
});
