import assert from 'node:assert/strict';
import test from 'node:test';
import { goalWeek, weekStart, type Goal, type GoalDays } from './growth';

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
