import { useState } from 'react';
import { Text, Pressable, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { Icon } from '@/components/ui';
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
  return <View style={styles.stack}>
    <View accessibilityRole="tablist" accessibilityLabel="Growth period" style={styles.periods}>
      {([['week', 'Week'], ['month', 'Month'], ['quarter', '3 months']] as const).map(([item, label]) =>
        <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === period }}
          style={[styles.period, item === period && styles.selected]} onPress={() => { setPeriod(item); setBack(0); }}>
          <Text style={[type.titleMd, { color: item === period ? palette.onPrimary : palette.primary }]}>{label}</Text>
        </Pressable>)}
    </View>
    <View style={styles.nav}>
      <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel="Earlier period" onPress={() => setBack(back + 1)}>
        <Icon name="back" size={18} />
      </Pressable>
      <Text style={[type.titleMd, styles.copy]}>{spanLabel(compare ? dates.slice(0, before.length) : dates)}</Text>
      <Pressable style={[styles.arrow, { opacity: back ? 1 : 0.4, transform: [{ rotate: '180deg' }] }]}
        accessibilityRole="button" accessibilityLabel="Later period" disabled={!back} onPress={() => setBack(back - 1)}>
        <Icon name="back" size={18} />
      </Pressable>
    </View>
    <Card variant="featured" style={styles.stack}>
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
    </Card>
    <QuickActionTile icon="gym" label="Workouts" detail={String(report.workouts) + ' completed' + (compare ? ' · ' + previous.workouts + ' earlier' : '')}
      onPress={() => showHistory('workouts')} />
    <QuickActionTile icon="meals" label="Meal logging" detail={report.mealDays + (report.mealDays === 1 ? ' day' : ' days') + ' with meals logged' + (compare ? ' · ' + previous.mealDays + ' earlier' : '')}
      onPress={() => showHistory('meals')} />
    <QuickActionTile icon="money" label="Savings contributions" detail={formatRand(report.savingsCents) + (compare ? ' · ' + formatRand(previous.savingsCents) + ' earlier' : '')}
      onPress={() => showHistory('budget')} />
  </View>;
}
const styles = StyleSheet.create({
  periods: { flexDirection: 'row', borderRadius: 12, backgroundColor: palette.surfaceContainer },
  period: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: palette.primary },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stack: { gap: spacing.sm }, copy: { color: palette.onSurface }, muted: { color: palette.onSurfaceVariant },
});
