import { useState } from 'react';
import { Text, Pressable, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, radii, type } from '@luminary/design-system';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useHealthMetrics } from '@/hooks/useHealthMetrics';
import { daysInRange, growthRange, growthTotals, type GrowthPeriod } from '@/lib/growthReport';
import { formatRand } from '@/lib/groceryBudget';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useProductionStore } from '@/stores/useProductionStore';

export function GrowthOverview({ today, compare, onCompare }: { today: string; compare: boolean; onCompare: () => void }) {
  const router = useRouter();
  const [period, setPeriod] = useState<GrowthPeriod>('month');
  const [back, setBack] = useState(0);
  const [choosing, setChoosing] = useState(false);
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
  const getDays = (offset: number) => daysInRange(growthRange(today, period, offset), today);
  const dates = getDays(back);
  const earlier = getDays(back + comparisonBack);
  const before = earlier.slice(0, dates.length);
  const after = dates.slice(0, before.length);
  const report = growthTotals(compare ? after : dates, records);
  const previous = growthTotals(before, records);
  const showHistory = (filter = 'all', days = dates) => router.push({
    pathname: '/history', params: { date: days.at(-1) ?? today, filter, from: days[0], to: days.at(-1) },
  });
  const label = (days: string[], short = false) => {
    const first = new Date(days[0] + 'T12:00');
    const last = new Date(days[days.length - 1] + 'T12:00');
    if (period === 'month') return first.toLocaleDateString(undefined, { month: short ? 'short' : 'long', year: 'numeric' });
    const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
    return first.toLocaleDateString(undefined, options) + ' – ' + last.toLocaleDateString(undefined, options);
  };
  const rate = (row: typeof report) => row.dueHabits ? Math.round(row.completedHabits * 100 / row.dueHabits) : null;
  const percent = (value: number | null) => value == null ? '—' : value + '%';
  const comparable = compare ? report : growthTotals(after, records);
  const delta = (rate(comparable) ?? 0) - (rate(previous) ?? 0);
  const change = rate(comparable) == null ? 'No habits scheduled in this period'
    : rate(previous) == null ? 'No earlier habits to compare'
    : (delta ? Math.abs(delta) + (Math.abs(delta) === 1 ? ' pt' : ' pts') +
        (delta > 0 ? ' higher than ' : ' lower than ') : 'Same as ') + label(before);
  const periods = [['week', 'Week', 'weeks'], ['month', 'Month', 'months'], ['quarter', '3 months', '3-month periods']] as const;
  const unit = periods.find(([key]) => key === period)![2];
  const select = (key: GrowthPeriod) => {
    setPeriod(key);
    setBack(0);
    setComparisonBack(1);
    setChoosing(false);
  };
  const rows: { name: string; icon: IconName; filter: string; value: (item: typeof report) => string }[] = [
    { name: 'Habits', icon: 'trend', filter: 'habits', value: (item) => percent(rate(item)) },
    { name: 'Workouts', icon: 'gym', filter: 'workouts', value: (item) => item.workouts + (item.workouts === 1 ? ' session' : ' sessions') },
    { name: 'Meal logging', icon: 'meals', filter: 'meals', value: (item) => item.mealDays + (item.mealDays === 1 ? ' day' : ' days') },
    { name: 'Savings contributions', icon: 'money', filter: 'savings', value: (item) => formatRand(item.savingsCents) },
  ];
  const navigation = <View style={styles.row}>
    <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel="Earlier period" onPress={() => setBack(back + 1)}>
      <Icon name="chevron" size={18} />
    </Pressable>
    <View style={[styles.row, styles.fill, styles.center]}>
      <Icon name="calendar" size={18} />
      <Text style={[type.titleMd, styles.ink, styles.centerText]}>{label(dates)}</Text>
    </View>
    <Pressable style={[styles.arrow, styles.forward, !back && styles.disabled]} disabled={!back}
      accessibilityRole="button" accessibilityLabel="Later period" onPress={() => setBack(back - 1)}>
      <Icon name="chevron" size={18} />
    </Pressable>
  </View>;

  if (compare) return <View style={styles.stack}>
    <Pressable accessibilityRole="button" style={[styles.row, styles.selector]} onPress={() => setChoosing(true)}>
      <Icon name="calendar" size={20} />
      <Text style={[type.titleLg, styles.ink, styles.fill]}>Compare {unit}</Text>
      <View style={styles.down}><Icon name="chevron" size={18} /></View>
    </Pressable>
    <ActionSheet title="Compare periods" visible={choosing} onClose={() => setChoosing(false)}>
      {periods.map(([key, , name]) => <Pressable key={key} accessibilityRole="button" style={[styles.row, styles.line]} onPress={() => select(key)}>
        <Text style={[type.titleMd, styles.ink, styles.fill]}>Compare {name}</Text>
        {period === key && <Icon name="check" />}
      </Pressable>)}
    </ActionSheet>
    <View>
      <View style={styles.row}>
        <Text style={[type.titleSm, styles.ink, styles.tracker]}>By tracker</Text>
        <Text style={[type.titleSm, styles.ink, styles.cell]}>{label(before, true)}</Text>
        <Text style={[type.titleSm, styles.ink, styles.cell, styles.highlight, styles.top]}>{label(after, true)}</Text>
      </View>
      {rows.map(({ name, icon, value }, index) => <View key={name} style={[styles.row, styles.line]}>
        <View style={[styles.row, styles.tracker]}><Icon name={icon} size={20} />
          <Text style={[type.titleSm, styles.fill, styles.ink]}>{name}</Text>
        </View>
        <Text style={[type.titleMd, styles.ink, styles.cell]}>{value(previous)}</Text>
        <Text style={[type.titleMd, styles.ink, styles.cell, styles.highlight, index === rows.length - 1 && styles.bottom]}>{value(report)}</Text>
      </View>)}
    </View>
    <Text style={[type.bodyMd, styles.ink, styles.banner]}>{change}</Text>
    {dates.length !== after.length || earlier.length !== before.length ?
      <Text style={[type.bodySm, styles.muted]}>Comparing the first {before.length} days of each period.</Text> : null}
    <Link label="View earlier records" onPress={() => showHistory('all', before)} />
    <Link label="View later records" onPress={() => showHistory('all', after)} />
    <View style={styles.row}>
      <Pressable accessibilityRole="button" style={[styles.arrow, styles.fill]} onPress={() => setComparisonBack(comparisonBack + 1)}>
        <Text style={[type.bodySm, styles.ink]}>Earlier comparison</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={comparisonBack === 1} style={[styles.arrow, styles.fill, comparisonBack === 1 && styles.disabled]}
        onPress={() => setComparisonBack(comparisonBack - 1)}>
        <Text style={[type.bodySm, styles.ink]}>Later comparison</Text>
      </Pressable>
    </View>
  </View>;

  const count = period === 'week' ? 6 : 4;
  const bars = Array.from({ length: count }, (_, i) => {
    const days = getDays(back + count - i - 1);
    const date = new Date(days[0] + 'T12:00');
    const name = date.toLocaleDateString(undefined, { month: 'short', day: period === 'week' ? 'numeric' : undefined });
    return { name, value: rate(growthTotals(days, records)) };
  });
  return <View>
    <View accessibilityRole="tablist" accessibilityLabel="Growth period" style={[styles.row, styles.tabs]}>
      {periods.map(([key, name]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === period }}
        style={[styles.fill, styles.arrow, styles.rounded, key === period && styles.selected]} onPress={() => select(key)}>
        <Text style={[type.titleMd, styles.ink]}>{name}</Text>
      </Pressable>)}
    </View>
    {navigation}
    <Pressable accessibilityRole="button" accessibilityLabel="Compare periods" onPress={onCompare} style={styles.panel}>
      <View style={styles.row}>
        <Text style={[type.headlineSm, styles.ink, styles.fill]}>Overall habit consistency</Text>
        <Forward />
      </View>
      <Text style={[type.displayMd, styles.rate]}>{percent(rate(report))}</Text>
      <Text style={[type.bodyMd, styles.muted]}>{change}</Text>
      <View style={styles.chart}>
        {[100, 80, 60, 40, 20, 0].map((tick) => <View key={tick} style={[styles.guide, { bottom: `${tick}%` }]}>
          <Text style={[styles.axis, styles.muted]}>{tick}%</Text><View style={styles.rule} />
        </View>)}
        <View style={styles.columns}>
          {bars.map(({ name, value }, index) => <View key={index} style={styles.column}>
            <Text style={[type.labelSm, styles.ink]}>{percent(value)}</Text>
            <View style={[styles.bar, { height: `${value ?? 0}%`, backgroundColor: index === count - 1 ? palette.primary : palette.primaryDim }]} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.caption, styles.muted]}>{name}</Text>
          </View>)}
        </View>
      </View>
      <Text style={[type.bodySm, styles.muted]}>{period === 'quarter' ? 'Four 3-month periods' : 'Last ' + count + ' ' + unit}</Text>
    </Pressable>
    {rows.slice(1).map(({ name, icon, filter, value }) => (
      <Pressable key={name} accessibilityRole="button" onPress={() => showHistory(filter)} style={[styles.row, styles.line, styles.record]}>
        <Icon name={icon} size={23} />
        <Text style={[type.titleMd, styles.ink, styles.name]}>{name}</Text>
        <Text style={[type.titleMd, styles.ink]}>{value(report)}</Text>
        <Forward />
      </Pressable>
    ))}
    <Link label="View records" onPress={() => showHistory()} />
  </View>;
}

function Forward() {
  return <View style={styles.forward}><Icon name="chevron" size={16} /></View>;
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" style={[styles.row, styles.link]} onPress={onPress}>
    <Text style={[type.bodyMd, styles.ink, styles.underline]}>{label}</Text><Forward />
  </Pressable>;
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fill: { flex: 1 },
  center: { justifyContent: 'center' },
  centerText: { textAlign: 'center', flexShrink: 1 },
  arrow: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  forward: { transform: [{ rotate: '180deg' }] },
  down: { transform: [{ rotate: '-90deg' }] },
  disabled: { opacity: 0.35 },
  ink: { color: palette.primary },
  muted: { color: palette.onSurfaceVariant },
  tabs: { backgroundColor: palette.surfaceContainer, borderRadius: radii.md, gap: 0 },
  selected: { backgroundColor: palette.action },
  rounded: { borderRadius: radii.md },
  panel: { backgroundColor: palette.surfaceContainer, padding: 14, borderRadius: radii.lg, gap: 4, marginBottom: 5 },
  rate: { color: palette.primary, fontSize: 48, lineHeight: 54, letterSpacing: -2 },
  chart: { marginTop: 30, height: 126, marginBottom: 23, marginLeft: 38 },
  guide: { position: 'absolute', left: -38, right: 0, flexDirection: 'row', alignItems: 'center', height: 16, marginBottom: -8 },
  axis: { width: 38, fontSize: 11 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: palette.outlineVariant },
  columns: { flex: 1, flexDirection: 'row', alignItems: 'flex-end' },
  column: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '86%', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  caption: { position: 'absolute', top: '100%', fontSize: 11, marginTop: 3 },
  record: { minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, borderTopWidth: 0, gap: 10, paddingVertical: 8 },
  name: { flex: 1, borderLeftWidth: 1, borderColor: palette.outlineVariant, paddingLeft: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.outlineVariant },
  selector: { paddingHorizontal: 12, minHeight: 46, borderRadius: radii.sm, borderColor: palette.primary, borderWidth: 1 },
  tracker: { flex: 1.45 },
  cell: { flex: 1, textAlign: 'center', justifyContent: 'center', paddingVertical: 16, paddingHorizontal: 3, alignSelf: 'stretch', textAlignVertical: 'center' },
  highlight: { backgroundColor: palette.surfaceContainer },
  top: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  bottom: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  banner: { padding: 12, backgroundColor: palette.surfaceContainer, borderRadius: 12 },
  link: { minHeight: 44, alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline' },
});
