import assert from 'node:assert/strict';
import test from 'node:test';

import { currentMealPlan, nextPlannedMeal } from './planPresentation';
import type { MealLogRecord, MealPlan } from './types';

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

test('Today points to an unlogged meal in the current or next meal window', () => {
  const date = '2026-09-24';
  const plan = { ...current, entries: [...current.entries,
    { ...current.entries[0], id: 'lunch', name: 'Rice bowl', mealType: 'lunch' as const },
    { ...current.entries[0], id: 'dinner', name: 'Bean tacos', mealType: 'dinner' as const },
  ] };
  const lunch: MealLogRecord = { ...plan.entries[5], planEntryId: 'lunch', consumedAt: '2026-09-24T12:00:00.000Z', timezone: 'Africa/Johannesburg' };
  assert.equal(nextPlannedMeal([plan], [], date, new Date(`${date}T12:00:00`))?.name, 'Rice bowl');
  assert.equal(nextPlannedMeal([plan], [{ ...lunch, planEntryId: undefined }], date, new Date(date + 'T12:00:00'))?.name, 'Rice bowl');
  assert.equal(nextPlannedMeal([plan], [lunch], date, new Date(`${date}T12:00:00`))?.name, 'Bean tacos');
  assert.equal(nextPlannedMeal([plan], [], date, new Date(`${date}T23:30:00`)), undefined);
});

test('meal times support a late breakfast, an early dinner and either of two snacks', () => {
  const day = current.entries[0];
  const plan = { ...current, entries: [day,
    { ...day, id: 'first', mealType: 'snack' as const },
    { ...day, id: 'second', mealType: 'snack' as const },
    { ...day, id: 'supper', mealType: 'dinner' as const },
  ] };
  const times = { breakfast: '12:40', dinner: '18:00', snack: '22:30' };
  const next = (time: string) => nextPlannedMeal([plan], [], day.localDate, new Date(day.localDate + 'T' + time), times);
  assert.equal(next('12:30')?.id, day.id);
  assert.equal(next('16:10')?.id, 'supper');
  assert.equal(next('22:10')?.id, 'first');
  const removed = { ...plan, entries: plan.entries.filter((item) => item.id !== 'first') };
  assert.equal(nextPlannedMeal([removed], [], day.localDate, new Date(day.localDate + 'T22:15'), times)?.id, 'second');
});
