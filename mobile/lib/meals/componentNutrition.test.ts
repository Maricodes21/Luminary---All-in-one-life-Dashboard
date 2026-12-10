import assert from 'node:assert/strict';
import test from 'node:test';

import { scaleComponentNutrition, totalComponentNutrition } from './componentNutrition';

test('scales source nutrition only from a known serving basis', () => {
  assert.deepEqual(
    scaleComponentNutrition({ calories: 200, proteinG: 10, carbsG: 30, fatG: null }, 100, 150),
    { calories: 300, proteinG: 15, carbsG: 45, fatG: null },
  );
});

test('component totals preserve an unknown macro instead of turning it into zero', () => {
  assert.deepEqual(
    totalComponentNutrition([
      { calories: 200, proteinG: 10, carbsG: 30, fatG: 4 },
      { calories: 100, proteinG: null, carbsG: 20, fatG: 2 },
    ]),
    { calories: 300, proteinG: null, carbsG: 50, fatG: 6 },
  );
});
