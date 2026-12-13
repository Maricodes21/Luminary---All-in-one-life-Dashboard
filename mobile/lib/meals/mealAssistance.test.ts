import assert from 'node:assert/strict';
import test from 'node:test';
import { recipeCatalog } from './catalog';
import { componentBasisForFood, componentNutritionAt, ingredientPortionForFood } from './componentNutrition';
import { cataloguePortion, matchDescribedFood, summarizeDescribedMeal } from './descriptionNutrition';
import { previewMealDescription, reconcileMealDescription } from './descriptionParser';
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

test('an unmeasured ingredient defaults to its record while measured amounts keep their units', () => {
  const suggested = ingredientPortionForFood(cookedRice, { quantity: '', unit: 'g' }, true);
  assert.equal(suggested?.quantity, '100');
  assert.equal(suggested?.unit, 'g');
  const measured = ingredientPortionForFood(cookedRice, { quantity: '0.15', unit: 'kg' }, false);
  assert.equal(measured?.quantity, '0.15');
  assert.equal(measured?.unit, 'kg');
  assert.equal(componentNutritionAt(measured!.basis, Number(measured?.quantity), measured!.unit)?.calories, 195);
});

test('a composite meal cannot fall back to a matching ingredient or an unverified record', () => {
  const draft = previewMealDescription('I had a pulled pork pie for lunch');
  const foods = matchDescribedFood(draft.items[0], draft.exclusions, [
    { ...cookedRice, name: 'Pulled pork' },
    { ...cookedRice, name: 'Pork pie' },
    { ...cookedRice, name: 'Pulled pork pie', source: 'grounded_web' },
  ]);
  assert.equal(foods.candidates.length, 0);
  const details = summarizeDescribedMeal(draft, [foods]);
  assert.equal(details.name, 'Pulled pork pie');
  assert.equal(details.nutrition, null);
});

test('an exact pie match needs its labeled portion or explicit acceptance of a weight', () => {
  const draft = previewMealDescription('a pulled pork pie');
  const name = 'Pulled pork pie';
  const weighedPie = { ...cookedRice, name };
  const weighedMatch = matchDescribedFood(draft.items[0], [], [weighedPie]);
  assert.equal(weighedMatch.portion, null);
  assert.equal(cataloguePortion(draft.items[0], weighedPie, true)?.quantity, 100);
  const pie = {
    ...weighedPie,
    servings: [{ id: 'pie', quantity: 1, unit: 'pie', nutrition: cookedRice.nutrition }],
  };
  const matched = matchDescribedFood(draft.items[0], [], [pie]);
  assert.equal(matched.portion?.unit, 'pie');
  assert.deepEqual(summarizeDescribedMeal(draft, [matched]).nutrition, cookedRice.nutrition);
});

test('description assistance keeps exclusions and unknown amounts and never totals a partial meal', () => {
  const draft = reconcileMealDescription(previewMealDescription('150 g cooked rice with beans, no cheese'), {
    items: [{ name: 'beans', quantity: '120', unit: 'g' }, { name: 'cheese', quantity: '30', unit: 'g' }],
    exclusions: [],
  });
  assert.equal(draft.items.length, 2);
  assert.equal(draft.items[1].quantity, '');
  assert.deepEqual(draft.exclusions, ['cheese']);
  const first = matchDescribedFood(draft.items[0], draft.exclusions, [cookedRice]);
  assert.equal(first.portion?.nutrition.calories, 195);
  const second = matchDescribedFood(draft.items[1], draft.exclusions, [{ ...cookedRice, name: 'Beans with cheese' }]);
  assert.equal(second.candidates.length, 0);
  assert.equal(summarizeDescribedMeal(draft, [first, second]).nutrition, null);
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
