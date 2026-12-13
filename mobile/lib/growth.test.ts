import assert from 'node:assert/strict';
import test from 'node:test';
import { goalChangeDate, goalWeek, weekStart, weeklyHabits, type Goal, type GoalDays } from './growth';

test('weekly growth counts one logged day and does not count days before the goal or after today', () => {
  const goal: Goal = { id: 'meals', checked: [], plans: [
    { title: 'Cook at home', action: 'Log dinner', source: 'meals', target: 5, from: '2026-12-10' },
  ] };
  const records: GoalDays = {
    meals: new Set(['2026-12-09', '2026-12-10', '2026-12-10', '2026-12-12']),
    health: new Set(), journal: new Set(), money: new Set(),
  };
  const [progress] = goalWeek([goal], weekStart(new Date(2026, 11, 10)), '2026-12-10', records);
  assert.deepEqual(progress.completed, ['2026-12-10']);
  assert.equal(progress.target, 4);
  assert.equal(progress.partial, true);
});

test('a future pause preserves a previous week and a later plan restarts counting', () => {
  const active = { title: 'Read daily', action: 'Read ten pages', source: 'manual' as const, target: 3, from: '2026-12-07' };
  const goal: Goal = { id: 'read', checked: ['2026-12-08', '2026-12-22'], plans: [
    active,
    { ...active, paused: true, from: '2026-12-14' },
    { ...active, target: 2, from: '2026-12-21' },
  ] };
  const records: GoalDays = { meals: new Set(), health: new Set(), journal: new Set(), money: new Set() };
  assert.deepEqual(goalWeek([goal], new Date(2026, 11, 7), '2026-12-22', records)[0].completed, ['2026-12-08']);
  assert.equal(goalWeek([goal], new Date(2026, 11, 14), '2026-12-22', records).length, 0);
  const [current] = goalWeek([goal], new Date(2026, 11, 21), '2026-12-22', records);
  assert.equal(current.target, 2);
  assert.deepEqual(current.completed, ['2026-12-22']);
});

test('Growth counts the same habit check-offs once, including replacements, and excludes skips', () => {
  const week = new Date(2026, 11, 7);
  const today = '2026-12-11';
  const plan = { title: 'Sleep better', action: 'Read before bed', source: 'manual' as const, target: 4, from: '2026-12-07' };
  const goal: Goal = { id: 'sleep', checked: ['2026-12-07'], plans: [
    plan, { ...plan, habitId: 'reading', from: '2026-12-08' },
  ] };
  const records: GoalDays = { meals: new Set(), health: new Set(), journal: new Set(), money: new Set() };
  const habits = [
    { id: 'reading', name: 'Read before bed', position: 0, activeUntil: '2026-12-09',
      completedOn: ['2026-12-08', '2026-12-09'], skippedOn: ['2026-12-09'] },
    { id: 'screens', name: 'Turn off screens early', position: 0, replacesId: 'reading', activeFrom: '2026-12-10',
      completedOn: ['2026-12-10', '2026-12-12'], schedule: { days: [0, 1, 2, 3, 4, 5, 6], timeWindow: 'evening' as const, weeklyTarget: 5 } },
    { id: 'water', name: 'Fill a water bottle', position: 1, completedOn: ['2026-12-08'] },
  ];
  const [progress] = goalWeek([goal], week, today, records, habits);
  assert.equal(progress.habit?.name, 'Turn off screens early');
  assert.deepEqual(progress.completed, ['2026-12-07', '2026-12-08', '2026-12-10']);
  assert.equal(progress.target, 5);
  assert.deepEqual(weeklyHabits(habits, week, today, new Set(progress.habitFamily.map(({ id }) => id)))
    .map(({ habit, completed }) => [habit.id, completed]), [['water', 1]]);
});

test('linking a habit keeps a manual check-off that was already recorded today', () => {
  const plan = { title: 'Read more', action: 'Read ten pages', source: 'manual' as const, target: 3, from: '2026-12-07' };
  const date = '2026-12-09';
  const goal: Goal = { id: 'reading', checked: [date], plans: [plan] };
  assert.equal(goalChangeDate(goal, date, plan, true), '2026-12-10');
  assert.equal(goalChangeDate({ ...goal, checked: [] }, date, plan, true), date);
});
