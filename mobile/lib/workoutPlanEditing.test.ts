import assert from 'node:assert/strict';
import test from 'node:test';

import { moveWorkoutToWeekday, replaceWorkoutSession, workoutForDate } from './workoutPlanEditing';

const plan = {
  scheduledWeekdays: [1, 3, 5],
  sessions: [{ title: 'Strength' }, { title: 'Run' }, { title: 'Yoga' }],
  days: ['Strength', 'Run', 'Yoga'],
};

test('moving a session onto a rest day keeps sessions aligned with weekdays', () => {
  const updated = moveWorkoutToWeekday(plan, 1, 4);
  assert.deepEqual(updated.scheduledWeekdays, [3, 4, 5]);
  assert.deepEqual(updated.days, ['Run', 'Strength', 'Yoga']);
  assert.deepEqual(updated.sessions.map((session) => session.title), updated.days);
});

test('moving onto a training day swaps the two sessions', () => {
  const updated = moveWorkoutToWeekday(plan, 1, 5);
  assert.deepEqual(updated.scheduledWeekdays, [1, 3, 5]);
  assert.deepEqual(updated.days, ['Yoga', 'Run', 'Strength']);
});

test('changing one session leaves the other days intact', () => {
  const updated = replaceWorkoutSession(plan, 1, { title: 'Mobility' });
  assert.deepEqual(updated.days, ['Strength', 'Mobility', 'Yoga']);
  assert.deepEqual(plan.days, ['Strength', 'Run', 'Yoga']);
});

test('editing one session leaves the repeating template and unrelated sessions intact', () => {
  const original = { id: 'legs', exercises: ['Squat', 'Lunge'] };
  const edited = { ...original, exercises: ['Split squat'] };
  const change = { status: 'edited', session: edited } as const;
  assert.equal(workoutForDate(original, change), edited);
  assert.equal(workoutForDate(original), original);
  const moved = { id: 'push', exercises: ['Press'] };
  assert.equal(workoutForDate(moved, change), moved);
  assert.equal(workoutForDate(undefined, change), undefined);
});

test('skip is restorable and deletion affects only the matching occurrence', () => {
  const session = { id: 'a' };
  const skipped = { status: 'skipped', session } as const;
  assert.equal(workoutForDate(session, skipped), undefined);
  assert.equal(workoutForDate(session, { status: 'edited', session: skipped.session }), session);
  const removed = { status: 'removed', sessionId: session.id } as const;
  assert.equal(workoutForDate(session, removed), undefined);
  assert.equal(workoutForDate({ id: 'b' }, removed)?.id, 'b');
});
