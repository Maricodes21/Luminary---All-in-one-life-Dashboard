import { localDateKey } from './meals/dates';
import { shiftDay } from './growth';

export type ReminderTracker = 'meals' | 'habits' | 'workouts' | 'bills' | 'tasks';
export type ReminderSettings = { enabled: Partial<Record<ReminderTracker, boolean>>; quietStart: string; quietEnd: string };
export type ReminderItem = { id: string; tracker: ReminderTracker; date: string; time: string };
export const defaultReminders: ReminderSettings = { enabled: {}, quietStart: '22:00', quietEnd: '07:00' };
export const clockFormat = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function reminderTime(item: ReminderItem, settings: ReminderSettings) {
  const start = settings.quietStart;
  const end = settings.quietEnd;
  const crosses = start > end;
  const quiet = start !== end && (crosses ? item.time >= start || item.time < end : item.time >= start && item.time < end);
  let date = item.date;
  if (quiet && crosses && item.time >= start) date = localDateKey(shiftDay(new Date(date + 'T12:00:00'), 1));
  return new Date(date + 'T' + (quiet ? end : item.time) + ':00');
}
