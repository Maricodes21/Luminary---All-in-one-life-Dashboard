import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { MealScreen } from '@/components/meals/MealScreen';
import { GroceryBudgetFields, groceryLimit } from '@/components/meals/GroceryBudgetFields';
import { formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { localDateKey } from '@/lib/meals/dates';
import { useProductionStore } from '@/stores/useProductionStore';

export default function GroceryBudgetScreen() {
  const router = useRouter();
  const allowance = useProductionStore((state) => state.groceryAllowance);
  const save = useProductionStore((state) => state.setGroceryAllowance);
  const purchases = useProductionStore((state) => state.expenses);
  const [amount, setAmount] = useState(allowance ? String(allowance.limitCents / 100) : '');
  const [period, setPeriod] = useState<'week' | 'month'>(allowance?.period ?? 'month');
  const limitCents = groceryLimit(amount);
  return (
    <MealScreen title="Grocery allowance">
      {allowance ? <Text style={[type.titleMd, { color: palette.onSurface }]}>
        {formatRand(groceryRemaining(allowance, purchases, localDateKey(new Date())))} left this {allowance.period}
      </Text> : null}
      <GroceryBudgetFields amount={amount} period={period} setAmount={setAmount} setPeriod={setPeriod} />
      <View style={{ gap: spacing.sm }}>
        <GoalButton label="Save grocery allowance" primary disabled={limitCents === null}
          onPress={() => { if (limitCents !== null) { save({ limitCents, period }); router.back(); } }} />
        {allowance ? <GoalButton label="Remove allowance" onPress={() => { save(null); router.back(); }} /> : null}
      </View>
    </MealScreen>
  );
}
