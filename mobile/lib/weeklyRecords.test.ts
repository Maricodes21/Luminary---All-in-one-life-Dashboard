import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exerciseProgress, type GuidedWorkoutStep } from './guidedWorkout';
import { mergeTransactions, transactionsForMonth } from './monthlySpending';
import { habitDayLog, habitWeekDates, localDateKey } from './habits';

test('workout progress counts confirmed movements and ignores skipped movements and rest', () => {
  const steps: GuidedWorkoutStep[] = ['exercise', 'rest', 'exercise'].map((kind, index) => ({
    kind: kind as GuidedWorkoutStep['kind'],
    id: String(index),
    title: '',
    cue: '',
    prescription: '',
    mode: 'manual',
  }));
  assert.deepEqual(exerciseProgress(steps), { completed: 0, total: 2, complete: false });
  assert.deepEqual(exerciseProgress(steps, ['0', '0', '1']), { completed: 1, total: 2, complete: false });
  assert.deepEqual(exerciseProgress(steps, ['0', '2']), { completed: 2, total: 2, complete: true });
});

test('transaction replay counts once and the monthly total excludes prior months', () => {
  const december = { id: 'one', amount: 45, date: '2026-12-01' };
  const november = { id: 'two', amount: 125, date: '2026-11-30' };
  const history = mergeTransactions([december], [november, december]);
  assert.deepEqual(history, [december, november]);
  assert.equal(transactionsForMonth(history, new Date(2026, 11, 8)).reduce((sum, item) => sum + item.amount, 0), 45);
  assert.deepEqual(transactionsForMonth(history, new Date(2026, 10, 30)), [november]);
});

test('the habits calendar uses the local Monday through Sunday', () => {
  const dates = habitWeekDates('2026-12-13').map(localDateKey);
  assert.deepEqual(dates, ['07', '08', '09', '10', '11', '12', '13'].map((day) => `2026-12-${day}`));
});

test('the daily habit count excludes skips and keeps historical completions', () => {
  const habit = {
    id: 'read', name: 'Read', position: 0, completedOn: ['2026-12-08'], skippedOn: ['2026-12-09'],
    schedule: { days: [3, 4], timeWindow: 'anytime' as const, weeklyTarget: 2 },
  };
  const completed = habitDayLog([habit], '2026-12-08');
  assert.deepEqual([completed.completed, completed.total], [1, 1]);
  const skipped = habitDayLog([habit], '2026-12-09');
  assert.deepEqual([skipped.completed, skipped.total, skipped.entries[0].skipped], [0, 0, true]);
  const due = habitDayLog([habit], '2026-12-10');
  assert.deepEqual([due.completed, due.total], [0, 1]);
});
