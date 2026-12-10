import assert from 'node:assert/strict';
import test from 'node:test';

import { currentMealPlan } from './planPresentation';
import type { MealPlan } from './types';

const current: MealPlan = {
  id: 'new-week',
  weekOf: '2026-09-24',
  title: 'Five-day plan',
  createdAt: '2026-09-24T08:00:00.000Z',
  entries: ['24', '25', '26', '27', '28'].map((day) => ({
    id: `breakfast-${day}`,
    localDate: `2026-09-${day}`,
    mealType: 'breakfast',
    name: 'Breakfast bowl',
    source: 'curated',
    servingQuantity: 1,
    servingUnit: 'serving',
    nutrition: { calories: 330, proteinG: 22, carbsG: 41, fatG: 8 },
  })),
};

test('newly created plan remains visible with five planned days and imperfect macro totals', () => {
  const previous = { ...current, id: 'old-week', weekOf: '2026-09-17' };

  assert.equal(currentMealPlan([previous, current], '2026-09-24')?.id, current.id);
  assert.equal(currentMealPlan([previous], '2026-09-24'), null);
  assert.equal(currentMealPlan([{ ...current, entries: [] }], '2026-09-24'), null);
});
