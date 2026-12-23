import assert from 'node:assert/strict';
import test from 'node:test';
import { recipeVariations, getRecipeById } from './catalog';
import { buildCatalogPlan, isRecipeAllowed } from './recommendations';
import { currentMealPlan, mealPlanDates } from './planPresentation';
import { searchOfflineFoodCatalogue } from './offlineCatalogue';
import { canonicalGtin, expandUpcE } from '../../../supabase/functions/_shared/meals/foodIdentity';
import { buildMixedWorkoutPlan } from '../workoutPlanning';
import { estimateGroceries, groceryRemaining } from '../groceryBudget';

test('composition lookup keeps whole words and recognises South African ingredient names', () => {
  assert.deepEqual(searchOfflineFoodCatalogue('pap'), []);
  assert.match(searchOfflineFoodCatalogue('boiled egg')[0]?.name ?? '', /^Eggs, chicken, whole, boiled/i);
  assert.match(searchOfflineFoodCatalogue('brinjal')[0]?.name ?? '', /aubergine/i);
});

test('barcode identity keeps leading zero equivalence and validates the check digit', () => {
  assert.equal(canonicalGtin('6001275000003'), '06001275000003');
  assert.equal(canonicalGtin('06001275000003'), '06001275000003');
  assert.equal(canonicalGtin('6001275000004'), null);
  assert.equal(canonicalGtin('00000000'), null);
  assert.equal(expandUpcE('04210007'), '042000001007');
});

test('the original bowl family includes complete CoFID snapshots and applies exclusions', () => {
  const dinners = recipeVariations.filter((recipe) => recipe.mealType === 'dinner');
  assert.equal(dinners.length, 9);
  const eligible = dinners.filter((item) => isRecipeAllowed(item, {
    dietaryPreferences: ['vegetarian', 'dairy-free'], foodAllergies: ['avocado'], maxPrepMinutes: 20,
  }));
  assert.deepEqual(eligible, []);
  for (const recipe of dinners) {
    assert.equal(recipe.servings, 2);
    assert.ok(recipe.nutrition.calories > 300);
    assert.equal(recipe.provenance?.nutritionSources.length, recipe.ingredients.length);
    assert.equal(getRecipeById(recipe.id), recipe);
  }
});

test('the monthly meal plan spans the selected calendar month and survives older week records', () => {
  const plan = buildCatalogPlan({
    recipes: recipeVariations,
    weekOf: '2027-01-01',
    options: { days: 31, mealTypes: ['dinner'] },
  });
  assert.equal(plan.entries.length, 31);
  assert.equal(mealPlanDates(plan).at(-1), '2027-01-31');
  assert.equal(currentMealPlan([plan], '2027-01-30'), plan);
  assert.equal(currentMealPlan([plan], '2027-02-01'), null);
  assert.equal(mealPlanDates({ ...plan, periodDays: undefined }).length, 7);
});

test('grocery estimate buys whole packs and only recorded grocery spending reduces the allowance', () => {
  assert.deepEqual(estimateGroceries([{ id: 'rice', quantity: 700 }, { id: 'lime', quantity: 40 }], {
    rice: { packQuantity: 500, onHand: 100, priceCents: 2700, recordedOn: '2026-12-23' },
  }), { knownCents: 5400, missing: 1 });
  assert.equal(groceryRemaining({ limitCents: 50000, period: 'week' }, [
    { transactionDate: '2026-12-20', grocery: true, amount: 25 },
    { transactionDate: '2026-12-21', grocery: true, amount: 83.45 },
    { transactionDate: '2026-12-22', amount: 50 },
  ], '2026-12-23'), 41655);
});

test('mixed workouts map one session to each chosen date and keep home swaps equipment-free', () => {
  const input = { categories: ['gym', 'calisthenics', 'cycling'] as const, level: 'beginner' as const,
    durationMinutes: 35, seed: '2026-12-21', weeklyFocus: 'endurance' as const };
  const plan = buildMixedWorkoutPlan({ ...input, daysPerWeek: 3 });
  assert.deepEqual(plan.map((item) => item.category), input.categories);
  assert.deepEqual(plan.map((item) => item.durationMinutes), [35, 35, 35]);
  for (const exercise of plan[1].exercises) {
    assert.ok([exercise, ...exercise.alternatives].every((item) => item.equipment.every((piece) => piece === 'bodyweight')));
  }
  assert.equal(buildMixedWorkoutPlan({ ...input, daysPerWeek: 1 }).length, 1);
  assert.equal(buildMixedWorkoutPlan({ ...input, daysPerWeek: 0 }).length, 0);
  assert.equal(buildMixedWorkoutPlan({ ...input, daysPerWeek: 7 }).length, 7);
});
