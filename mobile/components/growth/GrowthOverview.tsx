import { useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { ChoiceGroup } from '@/components/ui';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { GoalButton } from './GoalButton';
import { ChoiceRow } from '@/components/onboarding/TrackerEditors';
import { useHealthMetrics } from '@/hooks/useHealthMetrics';
import { daysInRange, growthRange, growthTotals, type GrowthPeriod } from '@/lib/growthReport';
import { formatRand } from '@/lib/groceryBudget';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useProductionStore } from '@/stores/useProductionStore';

export function GrowthOverview({ today }: { today: string }) {
  const router = useRouter();
  const [period, setPeriod] = useState<GrowthPeriod>('month');
  const [back, setBack] = useState(0);
  const [compare, setCompare] = useState(false);
  const [comparisonBack, setComparisonBack] = useState(1);
  const meals = useMealsStore(activeMealsUser)?.meals ?? [];
  const habits = useProductionStore((s) => s.habits);
  const local = useProductionStore((s) => s.workoutLogs);
  const contributions = useProductionStore((s) => s.savingContributions);
  const health = useHealthMetrics();
  const records = { habits, meals, contributions, workouts: [
    ...local.map((item) => ({ id: item.id, date: item.workoutDate })),
    ...health.workouts.map((item) => ({ id: item.id, date: item.workout_date })),
  ] };
  const dates = daysInRange(growthRange(today, period, back), today);
  const earlierPeriod = daysInRange(growthRange(today, period, back + comparisonBack), today);
  const before = earlierPeriod.slice(0, dates.length);
  const report = growthTotals(compare ? dates.slice(0, before.length) : dates, records);
  const previous = growthTotals(before, records);
  const rate = (row: typeof report) => row.dueHabits ? Math.round(row.completedHabits * 100 / row.dueHabits) + '%' : 'No scheduled habits';
  const showHistory = (filter: string) => router.push({
    pathname: '/history', params: { date: dates.at(-1) ?? today, filter, from: dates[0], to: dates.at(-1) },
  });
  const spanLabel = (range: string[]) => {
    const label = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return range.length ? label(range[0]) + ' – ' + label(range.at(-1)!) : 'No days';
  };
  return <Card variant="featured" style={styles.stack}>
    <ChoiceGroup label="Growth period" value={period} onChange={(next) => { setPeriod(next); setBack(0); }}
      options={[{value:'week',label:'Week'}, {value:'month',label:'Month'}, {value:'quarter',label:'3 months'}]} />
    <ChoiceRow><GoalButton label="Earlier period" onPress={() => setBack(back + 1)} />
      <GoalButton label="Later period" disabled={!back} onPress={() => setBack(back - 1)} /></ChoiceRow>
    <Text style={[type.bodyMd, styles.muted]}>{spanLabel(compare ? dates.slice(0, before.length) : dates)}</Text>
    <Text accessibilityRole="header" style={[type.headlineSm, styles.copy]}>Overall habit consistency</Text>
    <Text style={[type.titleLg, styles.copy]}>{rate(report)}</Text>
    {report.dueHabits ? <ProgressBar value={report.completedHabits} max={report.dueHabits} color={palette.tertiary} /> : null}
    <ChoiceRow><GoalButton label={compare ? 'Hide comparison' : 'Compare periods'} onPress={() => setCompare(!compare)} />
      <GoalButton label="Habit records" onPress={() => showHistory('habits')} /></ChoiceRow>
    {compare ? <>
      <ChoiceRow><GoalButton label="Earlier comparison" onPress={() => setComparisonBack(comparisonBack + 1)} />
        <GoalButton label="Later comparison" disabled={comparisonBack <= 1} onPress={() => setComparisonBack(comparisonBack - 1)} /></ChoiceRow>
      <Text style={[type.bodySm, styles.muted]}>{spanLabel(before)} · {rate(previous)}</Text>
    </> : null}
    <QuickActionTile icon="health" label="Workouts" detail={String(report.workouts) + ' completed' + (compare ? ' · ' + previous.workouts + ' earlier' : '')}
      onPress={() => showHistory('workouts')} />
    <QuickActionTile icon="meals" label="Meal logging" detail={report.mealDays + (report.mealDays === 1 ? ' day' : ' days') + ' with meals logged' + (compare ? ' · ' + previous.mealDays + ' earlier' : '')}
      onPress={() => showHistory('meals')} />
    <QuickActionTile icon="money" label="Savings contributions" detail={formatRand(report.savingsCents) + (compare ? ' · ' + formatRand(previous.savingsCents) + ' earlier' : '')}
      onPress={() => showHistory('budget')} />
  </Card>;
}
const styles = StyleSheet.create({
  stack: { gap: spacing.sm }, copy: { color: palette.onSurface }, muted: { color: palette.onSurfaceVariant },
});
