import { workHoursOn, type DayWindow, type WorkSchedule } from './trackerPreferences';

export const defaultWindows: DayWindow[] = [
  { id: 'morning', name: 'Morning', start: '05:00', end: '12:00' },
  { id: 'day', name: 'Afternoon', start: '12:00', end: '17:00' },
  { id: 'evening', name: 'Evening', start: '17:00', end: '22:00' },
];
export type WindowGroup = DayWindow & { icon: 'sunrise' | 'sun' | 'moon' | 'briefcase' | 'clock' };

export function usualWorkdays(schedule?: WorkSchedule) {
  return [1,2,3,4,5,6,0].filter((day) => schedule && (Object.hasOwn(schedule.weekdays, day)
    ? !!schedule.weekdays[day] : schedule.mode !== 'shifts' && schedule.days.includes(day)));
}

export function windowGroups(schedule?: WorkSchedule, date?: string): WindowGroup[] {
  const windows = schedule?.windows ?? defaultWindows;
  const groups = windows.map((item): WindowGroup => ({
    ...item, icon: item.id === 'morning' ? 'sunrise' : item.id === 'day' ? 'sun' : item.id === 'evening' ? 'moon' : 'clock',
  }));
  const hours = date ? workHoursOn(schedule, date) : schedule?.mode === 'shifts' ? undefined : schedule?.shared;
  if (date ? hours : usualWorkdays(schedule).length) {
    groups.push({ id: 'work', name: 'Work', start: hours?.start ?? '', end: hours?.end ?? '', icon: 'briefcase' });
  }
  groups.sort((a, b) => a.start.localeCompare(b.start));
  groups.push({ id: 'anytime', name: 'Any time', start: '', end: '', icon: 'clock' });
  return groups;
}

export function containsTime(item: DayWindow, time: string) {
  return !!item.start && (item.start < item.end ? time >= item.start && time < item.end : time >= item.start || time < item.end);
}

// The previous shift has its own date. Do not assign this morning to tonight's shift.
export function windowAt(groups: WindowGroup[], time?: string | null) {
  if (!time) return 'anytime';
  const matching = groups.filter((item) => containsTime(item, time) &&
    !(item.id === 'work' && item.start > item.end && time < item.end));
  return matching.find((item) => item.id === 'work')?.id ??
    matching.find((item) => !defaultWindows.some(({ id }) => item.id === id))?.id ?? matching[0]?.id ?? 'anytime';
}

// An off-day override or a removed window never drops a scheduled habit.
export function assignedWindow(groups: WindowGroup[], id?: string) {
  return groups.find((group) => group.id === id)?.id ?? 'anytime';
}

export function windowTime(item: DayWindow) {
  return item.start ? item.start + ' – ' + item.end + (item.start > item.end ? ' next day' : '') : '';
}
