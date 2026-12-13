import assert from 'node:assert/strict';
import test from 'node:test';
import { activeHabitsForDate, habitDayLog, isHabitActiveOn, isHabitScheduledOn, previousLocalDate } from './habits';
import type { Habit } from '../stores/useProductionStore';

const base: Habit = {
  id: 'habit-1',
  name: 'Read',
  position: 0,
  completedOn: ['2026-08-01'],
  activeFrom: '2026-08-01',
  schedule: { days: [1, 2, 3, 4, 5], timeWindow: 'evening', weeklyTarget: 5 },
};

test('ending a habit preserves earlier history and removes future instances', () => {
  const ended = { ...base, activeUntil: '2026-08-08' };
  assert.equal(isHabitActiveOn(ended, '2026-08-01'), true);
  assert.equal(isHabitActiveOn(ended, '2026-08-08'), true);
  assert.equal(isHabitActiveOn(ended, '2026-08-09'), false);
  assert.deepEqual(ended.completedOn, ['2026-08-01']);
});

test('removing a habit today hides it from the checklist and keeps its records in history', () => {
  const today = '2026-08-04';
  const previousDay = previousLocalDate(today);
  const ended = { ...base, activeUntil: previousDay, completedOn: [previousDay, today] };
  const skipped = { ...ended, completedOn: [previousDay], skippedOn: [today] };
  for (const habit of [ended, skipped, { ...ended, completedOn: [previousDay] }]) {
    assert.deepEqual(habitDayLog([habit], today), { entries: [], completed: 0, total: 0 });
    assert.deepEqual(habitDayLog([habit], '2026-08-05'), { entries: [], completed: 0, total: 0 });
    assert.equal(habitDayLog([habit], previousDay, { includeInactiveRecords: true }).completed, 1);
  }
  assert.equal(habitDayLog([ended], today, { includeInactiveRecords: true }).completed, 1);
  assert.equal(habitDayLog([skipped], today, { includeInactiveRecords: true }).entries[0].skipped, true);
});

test('a skipped date does not remove the surrounding rhythm', () => {
  const skipped = { ...base, skippedOn: ['2026-08-04'] };
  assert.equal(isHabitScheduledOn(skipped, '2026-08-04'), false);
  assert.equal(isHabitScheduledOn(skipped, '2026-08-05'), true);
});

test('active commitments are ordered by time window then position', () => {
  const anytime = { ...base, id: 'anytime', position: 0, schedule: { ...base.schedule!, timeWindow: 'anytime' as const } };
  const morning = { ...base, id: 'morning', position: 4, schedule: { ...base.schedule!, timeWindow: 'morning' as const } };
  assert.deepEqual(activeHabitsForDate([anytime, morning], '2026-08-03').map((habit) => habit.id), ['morning', 'anytime']);
});

test('previousLocalDate crosses month boundaries safely', () => {
  assert.equal(previousLocalDate('2026-08-01'), '2026-07-31');
});
