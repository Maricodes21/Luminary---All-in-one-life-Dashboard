import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const appDirectory = path.resolve(__dirname, '../../app');
const componentsDirectory = path.resolve(__dirname, '../../components/meals');

test('every Meals workflow has a concrete route file', () => {
  const routes = [
    'meals/search.tsx',
    'meals/manual.tsx',
    'meals/camera.tsx',
    'meals/camera-review.tsx',
    'meals/profile.tsx',
    'meals/plan-builder.tsx',
    'meals/edit-day.tsx',
    'meals/submit-food.tsx',
    'meals/recipe/[id].tsx',
    'meals/substitute/[id].tsx',
  ];

  for (const route of routes) {
    assert.equal(fs.existsSync(path.join(appDirectory, route)), true, `${route} is missing`);
  }
});

test('recipe and substitution navigation use registered static routes', () => {
  const meals = fs.readFileSync(path.join(appDirectory, '(tabs)/meals.tsx'), 'utf8');
  const editDay = fs.readFileSync(path.join(appDirectory, 'meals/edit-day.tsx'), 'utf8');
  const recipe = fs.readFileSync(path.join(appDirectory, 'meals/recipe/[id].tsx'), 'utf8');

  assert.equal(fs.existsSync(path.join(appDirectory, 'meals/recipe.tsx')), true);
  assert.equal(fs.existsSync(path.join(appDirectory, 'meals/substitute.tsx')), true);
  assert.match(meals, /pathname:\s*'\/meals\/recipe'/);
  assert.match(meals, /pathname:\s*'\/meals\/substitute'/);
  assert.match(editDay, /pathname:\s*'\/meals\/recipe'/);
  assert.match(editDay, /pathname:\s*'\/meals\/substitute'/);
  assert.match(recipe, /pathname:\s*'\/meals\/substitute'/);
  assert.doesNotMatch(meals, /`\/meals\/(?:recipe|substitute)\/\$\{/);
  assert.doesNotMatch(editDay, /`\/meals\/(?:recipe|substitute)\/\$\{/);
});

test('recipe detail handles missing IDs before rendering recipe arrays', () => {
  const source = fs.readFileSync(path.join(appDirectory, 'meals/recipe/[id].tsx'), 'utf8');
  const missingGuard = source.indexOf('if (!recipe || !recipe.nutrition)');
  const ingredientMap = source.indexOf('ingredientRows.map');
  const instructionMap = source.indexOf('instructionRows.map');

  assert.ok(missingGuard >= 0);
  assert.ok(ingredientMap > missingGuard);
  assert.ok(instructionMap > missingGuard);
  assert.match(source, /recipe\?\.ingredients\.map/);
  assert.match(source, /recipe\?\.steps \?\? \[\]/);
});

test('camera attachments preserve the complete manual-entry draft', () => {
  const manual = fs.readFileSync(path.join(appDirectory, 'meals/manual.tsx'), 'utf8');
  const camera = fs.readFileSync(path.join(appDirectory, 'meals/camera.tsx'), 'utf8');
  for (const field of [
    'returnId',
    'returnProtein',
    'returnCarbs',
    'returnFat',
    'returnQuantity',
    'returnUnit',
    'returnMealType',
    'returnNotes',
  ]) {
    assert.match(manual, new RegExp(field));
    assert.match(camera, new RegExp(field));
  }
});

test('photo ingredient analysis requires consent and resolves nutrition only after editable review', () => {
  const camera = fs.readFileSync(path.join(appDirectory, 'meals/camera.tsx'), 'utf8');
  const review = fs.readFileSync(path.join(appDirectory, 'meals/camera-review.tsx'), 'utf8');
  const parts = fs.readFileSync(path.join(appDirectory, 'meals/manual-parts.tsx'), 'utf8');

  assert.match(camera, /analysisMode && !analysisConsent/);
  assert.match(camera, /Use photo analysis/);
  assert.match(camera, /finally \{[^]*discardTemporaryMealPhoto\(temporaryUri\)/);
  assert.match(review, /Ingredients we can see/);
  assert.match(review, /setIngredient/);
  assert.match(review, /resolveMealPhotoIngredients/);
  assert.match(parts, /Check each match and portion/);
  assert.match(parts, /nutritionBasis/);
});

test('recipe detail can resolve an authoritative plan-entry snapshot', () => {
  const source = fs.readFileSync(path.join(appDirectory, 'meals/recipe/[id].tsx'), 'utf8');
  assert.match(source, /recipeSnapshot/);
  assert.match(source, /snapshot\?\.id === id \? snapshot : getRecipeById\(id\)/);
});

test('meal cards expose a compact action rail capped at three actions', () => {
  const source = fs.readFileSync(path.join(componentsDirectory, 'MealCard.tsx'), 'utf8');

  assert.match(source, /export type MealCardAction/);
  assert.match(source, /actions\??:\s*MealCardAction\[\]/);
  assert.match(source, /actions\.slice\(0,\s*3\)/);
});

test('daily suggestions keep actions inside cards without rationale copy', () => {
  const source = fs.readFileSync(path.join(appDirectory, '(tabs)/meals.tsx'), 'utf8');

  assert.doesNotMatch(source, /suggestionActions/);
  assert.doesNotMatch(source, /recommendation\.rationale|const rationale/);
  assert.match(source, /actions=\{/);
});

test('deleted meal notice can be dismissed and expires automatically', () => {
  const source = fs.readFileSync(path.join(appDirectory, '(tabs)/meals.tsx'), 'utf8');

  assert.match(source, /setTimeout\(dismissMealDeletion, Math\.max\(0, .*6000.* - elapsed\)\)/);
  assert.match(source, /clearTimeout\(timeout\)/);
  assert.match(source, /accessibilityLabel="Dismiss deleted meal notice"/);
});

test('macro progress animates a clamped fill and honors reduced motion', () => {
  const source = fs.readFileSync(path.join(componentsDirectory, 'MacroProgress.tsx'), 'utf8');

  assert.match(source, /Math\.min\(1,\s*value\s*\/\s*target\)/);
  assert.match(source, /new Animated\.Value/);
  assert.match(source, /Animated\.timing/);
  assert.match(source, /duration:\s*450/);
  assert.match(source, /useNativeDriver:\s*false/);
  assert.match(source, /AccessibilityInfo\.isReduceMotionEnabled\(\)/);
  assert.match(source, /height:\s*6/);
});

test('food search debounces typing and ignores stale responses', () => {
  const source = fs.readFileSync(path.join(appDirectory, 'meals/search.tsx'), 'utf8');

  assert.match(source, /setTimeout\([^]*350/);
  assert.match(source, /requestSequence\.current/);
  assert.match(source, /clearTimeout/);
  assert.match(source, /query\.trim\(\)\.length < 2/);
});

test('substitution tolerates older persisted plans without array fields', () => {
  const route = fs.readFileSync(path.join(appDirectory, 'meals/substitute/[id].tsx'), 'utf8');
  const store = fs.readFileSync(path.resolve(__dirname, '../../stores/useMealsStore.ts'), 'utf8');

  assert.match(route, /Array\.isArray\(user\?\.plans\)/);
  assert.match(route, /Array\.isArray\(item\.entries\)/);
  assert.match(route, /InteractionManager\.runAfterInteractions/);
  assert.ok(route.indexOf('router.replace') < route.indexOf('updatePlanEntry(planId'));
  assert.match(store, /Array\.isArray\(user\.plans\)/);
  assert.match(store, /Array\.isArray\(plan\.entries\)/);
});
