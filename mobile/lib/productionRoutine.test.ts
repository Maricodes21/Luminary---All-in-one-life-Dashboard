import { estimateDailyTargets } from './targetEstimate';
import assert from 'node:assert/strict';
import test from 'node:test';
import { contributionProjection, monthlyLedger } from './budgetLedger';
import { daysInRange, growthRange, growthTotals } from './growthReport';
import { dailyGoalsFor, emptyFood, emptyWork, unresolvedFoodExclusion, workHoursOn } from './trackerPreferences';
import { defaultReminders, reminderTime } from './trackerReminders';
import { localDateKey } from './meals/dates';

test('work hours keep unknown shifts, explicit off days and dated overrides distinct', () => {
  const schedule = { ...emptyWork, mode: 'shifts' as const,
    weekdays: { '2': { start: '19:00', end: '07:00' }, '3': null },
    overrides: { '2026-12-23': { start: '08:00', end: '16:00' } } };
  assert.equal(workHoursOn(schedule, '2026-12-21'), undefined);
  assert.deepEqual(workHoursOn(schedule, '2026-12-22'), { start: '19:00', end: '07:00' });
  assert.deepEqual(workHoursOn(schedule, '2026-12-23'), { start: '08:00', end: '16:00' });
});

test('food settings keep unconfirmed exclusions separate from none and support a partial target', () => {
  assert.ok(unresolvedFoodExclusion(emptyFood));
  assert.equal(unresolvedFoodExclusion({ ...emptyFood, exclusions: [] }), null);
  assert.match(unresolvedFoodExclusion({ ...emptyFood, exclusions: ['a custom sauce'] }) ?? '', /custom sauce/);
  assert.deepEqual(dailyGoalsFor({ ...emptyFood, targets: { proteinG: 45 } }, { calories: 1200 }), { proteinG: 45 });
});

test('payment keeps after-bills balance consistent and ignores duplicate expense IDs', () => {
  const receipts = [{ id: 'i', name: 'Income', date: '2026-12-01', amountCents: 624000 }];
  const bill = { id: 'internet', name: 'Internet', amountCents: 65000, dueDay: 20 };
  const unpaid = monthlyLedger('2026-12', receipts, [], [bill], []);
  const entry = { id: 'e', date: '2026-12-20', cents: 65000 };
  const paid = monthlyLedger('2026-12', receipts, [entry, entry], [bill],
    [{ key: 'internet:2026-12', expenseId: 'e', linkedExisting: false }]);
  assert.equal(unpaid.available, 624000);
  assert.equal(paid.available, 559000);
  assert.equal(unpaid.afterBills, paid.afterBills);
  assert.deepEqual(contributionProjection(240000, 20000).map((point) => point.cents), [300000, 360000, 480000]);
});

test('Growth counts distinct meals days and individual workout completions', () => {
  const today = '2026-12-23';
  const days = daysInRange(growthRange(today, 'month', 0), today);
  assert.equal(days.length, 23);
  const growth = growthTotals(days, { habits: [], contributions: [],
    meals: [{ localDate: today }, { localDate: today }],
    workouts: [{ id: 'a', date: today }, { id: 'b', date: today }, { id: 'b', date: today }],
  });
  assert.equal(growth.mealDays, 1);
  assert.equal(growth.workouts, 2);
});

test('overnight quiet hours defer a late reminder to the next local day', () => {
  const item = { id: '1', date: '2026-12-23', tracker: 'tasks' as const, time: '23:00' };
  const when = reminderTime(item, defaultReminders);
  assert.equal(localDateKey(when), '2026-12-24');
  assert.equal(when.getHours(), 7);
});

test('estimates use the chosen goal and activity, reconcile macros and reject unsuitable deficits', () => {
  const body = { age: 30, weightKg: 70, heightCm: 170, activityLevel: 'moderate', sex: 'female' } as const;
  const maintenance = estimateDailyTargets({ ...body, goal: 'maintain' });
  assert.equal(maintenance.bmi?.toFixed(1), '24.2');
  assert.equal(maintenance.adjustment, 0);
  for (const goal of ['gain', 'lose'] as const) {
    const estimate = estimateDailyTargets({ ...body, goal });
    assert.ok(estimate.targets);
    assert.equal(estimate.adjustment, goal === 'gain' ? 300 : -350);
    const { calories, proteinG, carbsG, fatG } = estimate.targets;
    assert.ok(Math.abs(calories - (proteinG + carbsG) * 4 - fatG * 9) <= 2);
  }
  assert.ok(estimateDailyTargets({ ...body, activityLevel: 'high', goal: 'maintain' }).targets!.calories > maintenance.targets!.calories);
  assert.ok(estimateDailyTargets({ ...body, goal: 'lose', weightKg: 50 }).error);
  assert.ok(estimateDailyTargets({ ...body, goal: 'gain', age: 15 }).error);
  assert.ok(estimateDailyTargets({ ...body, goal: 'maintain', heightCm: 0 }).error);
});
