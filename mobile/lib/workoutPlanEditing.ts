type ScheduledSession = { title: string };

type EditableWorkoutWeek<T extends ScheduledSession> = {
  scheduledWeekdays?: number[];
  sessions?: T[];
  days: string[];
};

const weekdayOrder = (weekday: number) => (weekday === 0 ? 7 : weekday);

export function moveWorkoutToWeekday<T extends ScheduledSession, P extends EditableWorkoutWeek<T>>(
  plan: P,
  fromWeekday: number,
  toWeekday: number,
): P {
  const weekdays = plan.scheduledWeekdays;
  const sessions = plan.sessions;
  if (!weekdays?.length || !sessions?.length || fromWeekday === toWeekday ||
    !Number.isInteger(toWeekday) || toWeekday < 0 || toWeekday > 6) return plan;
  const fromIndex = weekdays.indexOf(fromWeekday);
  if (fromIndex < 0 || sessions.length !== weekdays.length) return plan;

  const assignment = new Map(weekdays.map((weekday, index) => [weekday, sessions[index]]));
  const movingSession = assignment.get(fromWeekday);
  if (!movingSession) return plan;
  const targetSession = assignment.get(toWeekday);
  assignment.delete(fromWeekday);
  assignment.set(toWeekday, movingSession);
  if (targetSession) assignment.set(fromWeekday, targetSession);

  const scheduledWeekdays = [...assignment.keys()].sort(
    (left, right) => weekdayOrder(left) - weekdayOrder(right),
  );
  const orderedSessions = scheduledWeekdays.map((weekday) => assignment.get(weekday)!);
  return {
    ...plan,
    scheduledWeekdays,
    sessions: orderedSessions,
    days: orderedSessions.map((session) => session.title),
  };
}

export function replaceWorkoutSession<T extends ScheduledSession, P extends EditableWorkoutWeek<T>>(
  plan: P,
  index: number,
  replacement: T,
): P {
  if (!plan.sessions || index < 0 || index >= plan.sessions.length) return plan;
  const sessions = plan.sessions.map((session, sessionIndex) =>
    sessionIndex === index ? replacement : session,
  );
  return { ...plan, sessions, days: sessions.map((session) => session.title) };
}
