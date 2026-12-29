import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, radii, type } from '@luminary/design-system';
import { useProductionStore } from '@/stores/useProductionStore';
import { buildShoppingList, shoppingPrices } from '@/lib/meals/shoppingList';
import { estimateGroceries, formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { localDateKey } from '@/lib/meals/dates';
import { mealPlanDates } from '@/lib/meals/planPresentation';
import type { MealPlan } from '@/lib/meals/types';
import { Icon } from '@/components/ui/Icon';

export function PlanGroceries({ plan, weekIndex }: { plan: MealPlan; weekIndex: number }) {
  const router = useRouter();
  const allowance = useProductionStore((s) => s.groceryAllowance);
  const expenses = useProductionStore((s) => s.expenses);
  const prices = useProductionStore((s) => s.groceryPrices);
  const week = useMemo(() => {
    const dates = mealPlanDates(plan).slice(weekIndex * 7, weekIndex * 7 + 7);
    const entries = plan.entries.filter((entry) => dates.includes(entry.localDate));
    const estimate = estimateGroceries(buildShoppingList({ ...plan, entries }), shoppingPrices(prices));
    return { start: dates[0], ...estimate };
  }, [plan, weekIndex, prices]);
  const today = localDateKey(new Date());
  const available = allowance ? groceryRemaining(allowance, expenses, week.start > today ? week.start : today) : null;
  return <Pressable accessibilityRole="button" accessibilityLabel="Open shopping list" style={styles.groceries}
    onPress={() => router.push({ pathname: '/meals/shopping-list', params: { id: plan.id, week: String(weekIndex) } })}>
    <Icon name="receipt" size={22} />
    <View style={styles.estimate}>
      <Text style={[type.titleSm, styles.ink]}>{week.missing && !week.knownCents ? 'Add grocery prices' :
        formatRand(week.knownCents) + (week.missing ? ' known costs' : ' estimate')}</Text>
      <Text style={[type.bodySm, styles.muted]}>{available == null ? 'No grocery limit' : formatRand(available) + ' available'}</Text>
    </View>
    <Text style={[type.titleSm, styles.ink]}>Shopping list ›</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  groceries: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: palette.surfaceContainer, borderRadius: radii.md, padding: 12 },
  estimate: { flex: 1, paddingLeft: 12, borderLeftWidth: 1, borderColor: palette.outlineVariant },
  ink: { color: palette.primary },
  muted: { color: palette.onSurfaceVariant },
});
