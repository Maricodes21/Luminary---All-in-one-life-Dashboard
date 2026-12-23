import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { MealScreen } from '@/components/meals/MealScreen';
import { ChoiceGroup, NumberField } from '@/components/ui';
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
  const value = Number(amount.replace(',', '.'));
  const valid = !!amount.trim() && Number.isFinite(value) && value >= 0 && value <= 1000000;
  return (
    <MealScreen title="Grocery allowance">
      {allowance ? <Text style={[type.titleMd, { color: palette.onSurface }]}>
        {formatRand(groceryRemaining(allowance, purchases, localDateKey(new Date())))} left this {allowance.period}
      </Text> : null}
      <NumberField label="Amount" value={amount} onChangeText={setAmount} unit="R" min={0} showStepper={false} />
      <ChoiceGroup label="Reset period" value={period} onChange={setPeriod}
        options={[{ value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />
      <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>The allowance is shared by Meals and Budget. Mark a purchase as groceries to count it here.</Text>
      <View style={{ gap: spacing.sm }}>
        <GoalButton label="Save grocery allowance" primary disabled={!valid}
          onPress={() => { if (valid) { save({ limitCents: Math.round(value * 100), period }); router.back(); } }} />
        {allowance ? <GoalButton label="Remove allowance" onPress={() => { save(null); router.back(); }} /> : null}
      </View>
    </MealScreen>
  );
}
