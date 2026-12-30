import { Text } from 'react-native';
import { palette, type } from '@luminary/design-system';
import { ChoiceGroup, NumberField } from '@/components/ui';

export function groceryLimit(amount: string) {
  const value = Number(amount.replace(',', '.'));
  return amount.trim() && Number.isFinite(value) && value >= 0 && value <= 1000000 ? Math.round(value * 100) : null;
}

export function GroceryBudgetFields({ amount, period, setAmount, setPeriod }: {
  amount: string; period: 'week' | 'month';
  setAmount: (amount: string) => void;
  setPeriod: (period: 'week' | 'month') => void;
}) {
  return <>
    <NumberField label="Amount" value={amount} onChangeText={setAmount} unit="R" min={0} showStepper={false} />
    <ChoiceGroup label="Reset period" value={period} onChange={setPeriod}
      options={[{ value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />
    <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>The allowance is shared by Meals and Budget. Mark a purchase as groceries to count it here.</Text>
  </>;
}
