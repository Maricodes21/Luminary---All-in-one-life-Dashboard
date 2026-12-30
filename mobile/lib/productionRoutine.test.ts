import { foodRegion } from './meals/foodRegion';
import { estimateDailyTargets } from './targetEstimate';
import assert from 'node:assert/strict';
import test from 'node:test';
import { dayAgenda } from './agenda';
import { defaultWindows, usualWorkdays, windowAt, windowGroups } from './dayWindows';
import { contributionProjection, monthlyLedger, setupBills } from './budgetLedger';
import { daysInRange, growthRange, growthTotals } from './growthReport';
import { dailyGoalsFor, emptyFood, emptyWork, workScheduleSchema, mealSettingsFor, unresolvedFoodExclusion, workHoursOn } from './trackerPreferences';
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
  assert.equal(maintenance.maintenanceCalories, 2476);
  assert.equal(estimateDailyTargets({ ...body, sex: 'male', goal: 'maintain' }).maintenanceCalories, 2902);
  assert.equal(maintenance.adjustment, 0);
  for (const goal of ['gain', 'lean', 'lose'] as const) {
    const estimate = estimateDailyTargets({ ...body, goal });
    assert.ok(estimate.targets);
    assert.equal(estimate.adjustment, goal === 'gain' ? 300 : goal === 'lean' ? 124 : -350);
    const { calories, proteinG, carbsG, fatG } = estimate.targets;
    assert.ok(Math.abs(calories - (proteinG + carbsG) * 4 - fatG * 9) <= 2);
  }
  assert.ok(estimateDailyTargets({ ...body, activityLevel: 'high', goal: 'maintain' }).targets!.calories > maintenance.targets!.calories);
  assert.ok(estimateDailyTargets({ ...body, goal: 'lose', weightKg: 50 }).error);
  assert.ok(estimateDailyTargets({ ...body, goal: 'gain', age: 15 }).error);
  assert.ok(estimateDailyTargets({ ...body, goal: 'maintain', heightCm: 0 }).error);
});

test('window edits retain identity and a work override has priority over default windows', () => {
  const schedule = { ...emptyWork, days: [1, 2], weekdays: { '2': null, '3': { start: '10:00', end: '14:00' } },
    windows: [...defaultWindows, { id: 'travel', name: 'Commute', start: '17:00', end: '18:00' }] };
  assert.deepEqual(usualWorkdays(schedule), [1, 3]);
  const groups = windowGroups(workScheduleSchema.parse(schedule), '2026-12-21');
  assert.equal(windowAt(groups, '08:59'), 'morning');
  assert.equal(windowAt(groups, '12:30'), 'work');
  assert.equal(windowAt(groups, '17:00'), 'travel');
  assert.equal(windowAt(groups, '18:00'), 'evening');
  assert.equal(windowAt(windowGroups(schedule, '2026-12-22'), '12:30'), 'day');
  assert.equal(workScheduleSchema.safeParse({ ...schedule, windows: [defaultWindows[0], defaultWindows[0]] }).success, false);
});

test('mixed agenda counts a linked meal and completed session once and preserves other rows on undo', () => {
  const today = '2026-12-21';
  const entry = { id: 'e', localDate: today, name: 'Bean bowl', mealType: 'lunch' as const, servingQuantity: 1,
    servingUnit: 'portion', source: 'curated' as const };
  const data: Parameters<typeof dayAgenda>[1] = {
    today, schedule: { ...emptyWork, days: [1] },
    plans: [{ id: 'plan', weekOf: today, title: 'Week', createdAt: today, entries: [entry] }],
    meals: [{ ...entry, id: 'log', planEntryId: entry.id, consumedAt: today + 'T12:30:00', timezone: 'Africa/Johannesburg',
      nutrition: { calories: 530, proteinG: 20, carbsG: 90, fatG: 10 } }],
    habits: [{ id: 'h', name: 'Stretch', position: 1, completedOn: [today], schedule: { days: [1], weeklyTarget: 1, timeWindow: 'work' } }],
    tasks: [{ id: 't', dueDate: today, reminderTime: '15:00', title: 'Collect parcel', completedOn: null }],
    workouts: [{ id: 'p', weekOf: today, createdAt: today, days: ['Push'], category: 'gym', level: 'steady', scheduledWeekdays: [1],
      sessions: [{ id: 's', title: 'Push', focus: 'Strength', durationMinutes: 35, exercises: [], warmup: '', cooldown: '', progression: '' }] }],
    logs: [{ id: 'log', plannedSessionId: 's', title: 'Push', durationMinutes: 35, workoutDate: today, workoutType: 'gym' }],
    bills: [], payments: [],
  };
  const agenda = dayAgenda(today, data);
  assert.deepEqual(agenda.sections.map((group) => group.name), ['Morning','Work','Afternoon','Evening']);
  assert.equal(agenda.sections.find((section) => section.name === 'Afternoon')?.total, 0);
  const earlyLunch = dayAgenda(today, { ...data, meals: [], mealTimes: { lunch: '08:45' } });
  assert.equal(earlyLunch.sections[0].entries[0].time, '08:45');
  assert.equal(earlyLunch.sections[0].entries[0].id, 'e');
  assert.equal(earlyLunch.sections.find((section) => section.id === 'work')?.entries.length, 2);
  const shifted = dayAgenda(today, { ...data, meals: [], schedule: {
    ...emptyWork, days: [1], shared: { start: '13:00', end: '18:30' },
    windows: defaultWindows.map((item) => item.id === 'day' ? { ...item, name: 'After lunch' } : item),
  } });
  assert.equal(shifted.sections.find((section) => section.name === 'After lunch')?.entries[0]?.id, 'e');
  assert.equal(agenda.total, 4);
  assert.equal(agenda.done, 3);
  assert.deepEqual(agenda.sections.filter((section) => section.entries.length).map((section) => section.entries.map((row) => row.kind)), [['habit','meal','task'], ['workout']]);
  const undone = dayAgenda(today, { ...data, meals: [] });
  assert.equal(undone.done, 2);
  assert.equal(undone.total, 4);
  assert.equal(dayAgenda('2026-12-28', data).sections.find((s) => s.id === 'evening')?.entries[0].title, 'Push');
});

test('overnight carryover uses the prior shift and does not assign tomorrow morning to tonight', () => {
  const today = '2026-12-22';
  const data: Parameters<typeof dayAgenda>[1] = {
    today, schedule: { ...emptyWork, days: [1,2], shared: { start: '20:00', end: '07:00' } },
    tasks: [{ id: 't', title: 'Handover', reminderTime: '06:00', completedOn: null, dueDate: today }],
    habits: [], bills: [], payments: [], plans: [], meals: [], logs: [], workouts: [],
  };
  const agenda = dayAgenda(today, data);
  assert.equal(agenda.sections[0].id, 'carry');
  assert.equal(agenda.sections[0].entries[0].id, 't');
  assert.equal(agenda.sections.find((section) => section.id === 'work')?.start, '20:00');
});

test('legacy bill drafts, categorized bills and short months share the same due dates', () => {
  const old = { id: 'old', name: 'Rent', amountCents: 850000, dueDay: 31 };
  const bills = setupBills({ bill: old, bills: [old, { ...old, id: 'new', category: 'Transport', name: 'Bus' }] });
  assert.deepEqual(setupBills({ bill: old }), [old]);
  const today = '2027-02-28';
  const agenda = dayAgenda(today, { today, bills, payments: [{ key: 'new:2027-02', expenseId: 'e', linkedExisting: false }],
    tasks: [], habits: [], plans: [], meals: [], logs: [], workouts: [] });
  assert.equal(agenda.total, 2);
  assert.equal(agenda.done, 1);
});

test('guided food defaults do not erase allergy or dietary restrictions on the saved profile', () => {
  const merged = mealSettingsFor({ ...emptyFood, exclusions: ['soy'], targetGoal: 'lean' }, {
    biologicalSex: 'female', dateOfBirth: '1990-01-01', goal: 'maintain', weightKg: 70, heightCm: 170,
    updatedAt: '', activityLevel: 'high', foodAllergies: ['peanut'], dietaryPreferences: ['vegetarian'],
  });
  assert.deepEqual(merged.foodAllergies, ['peanut','soy']);
  assert.deepEqual(merged.dietaryPreferences, ['vegetarian']);
  assert.equal(merged.goal, 'gain');
});

test('editing food settings preserves other legacy restrictions and respects explicit removals', () => {
  const profile = {
    biologicalSex: 'female' as const, dateOfBirth: '1990-01-01', goal: 'maintain' as const, weightKg: 70, heightCm: 170,
    updatedAt: '', activityLevel: 'low' as const, foodAllergies: ['peanut'], dietaryPreferences: ['vegetarian'],
    dislikedIngredients: ['onion'],
  };
  const settings = mealSettingsFor({ ...emptyFood, exclusions: ['egg'], diet: ['vegan'], replacesProfileDiet: true }, profile);
  assert.deepEqual(settings.dietaryPreferences, ['vegan']);
  assert.deepEqual(settings.foodAllergies, ['peanut', 'egg']);
  assert.deepEqual(settings.dislikedIngredients, ['onion']);
  const cleared = mealSettingsFor({ ...emptyFood, dislikes: [], allergies: [], exclusions: [] }, profile);
  assert.deepEqual(cleared.foodAllergies, []);
  assert.deepEqual(cleared.dislikedIngredients, []);
});

test('food region handles South African time, regional locales and a missing country', () => {
  assert.equal(foodRegion('en-US', 'Africa/Johannesburg'), 'ZA');
  assert.equal(foodRegion('en_GB', 'Europe/London'), 'GB');
  assert.equal(foodRegion('zh-Hant-TW', 'Asia/Taipei'), 'TW');
  assert.equal(foodRegion('en', 'UTC'), 'ZA');
});
