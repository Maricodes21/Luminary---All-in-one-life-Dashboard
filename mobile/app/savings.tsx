import { useState } from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { MealScreen } from '@/components/meals/MealScreen';
import { Card } from '@/components/ui/Card';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { NumberField, ChoiceGroup } from '@/components/ui';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { GoalButton } from '@/components/growth/GoalButton';
import { PreferenceText } from '@/components/onboarding/TrackerEditors';
import { contributionProjection } from '@/lib/budgetLedger';
import { formatRand } from '@/lib/groceryBudget';
import { makeUuid } from '@/lib/meals/state';
import { useProductionStore, type SavingContribution, type SavingGoal } from '@/stores/useProductionStore';

export default function SavingsScreen() {
  const router = useRouter();
  const { goal } = useLocalSearchParams<{ goal?: string }>();
  const goals = useProductionStore((s) => s.savingGoals);
  const events = useProductionStore((s) => s.savingContributions);
  const addGoal = useProductionStore((s) => s.addSavingGoal);
  const revise = useProductionStore((s) => s.reviseSavingGoal);
  const contribute = useProductionStore((s) => s.contributeToSavingGoal);
  const selected = goals.find((item) => item.id === goal);
  const [mode, setMode] = useState<'goal' | 'transfer' | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [monthly, setMonthly] = useState('');
  const [kind, setKind] = useState<NonNullable<SavingGoal['accountType']>>('cash');
  const [asset, setAsset] = useState<SavingContribution['asset']>('cash');
  const [operation, setOperation] = useState('');
  const [scenario, setScenario] = useState('');
  const [showAllocation, setShowAllocation] = useState(false);
  const amountValue = Number(amount.replace(',', '.'));
  const monthlyValue = Number(monthly.replace(',', '.'));
  const scenarioValue = Number((scenario || String(selected?.monthlyAmount ?? 0)).replace(',', '.'));
  const valid = Number.isFinite(amountValue) && amountValue > 0 &&
    (mode === 'transfer' || (name.trim() && Number.isFinite(monthlyValue) && monthlyValue >= 0));

  const open = (next: 'goal' | 'transfer') => {
    setName(selected?.name ?? '');
    setAmount(next === 'goal' && selected ? String(selected.targetAmount) : '');
    setMonthly(selected?.monthlyAmount == null ? '' : String(selected.monthlyAmount));
    setKind(selected?.accountType ?? 'cash');
    setAsset('cash');
    setOperation(makeUuid());
    setMode(next);
  };
  const contributions = events.filter((event) => event.goalId === goal);
  const recordedTotal = contributions.reduce((total, item) => total + item.amountCents, 0);
  return <MealScreen title={selected?.name ?? 'Savings goals'}>
    {selected ? <>
      <Card variant="featured" style={styles.stack}>
        <Text style={[type.displayMd, styles.copy]}>{formatRand(Math.round(selected.currentAmount * 100))}</Text>
        <Text style={[type.bodyMd, styles.muted]}>of {formatRand(Math.round(selected.targetAmount * 100))}</Text>
        <ProgressBar value={selected.currentAmount} max={selected.targetAmount} color={palette.tertiary} />
        <View style={styles.actions}><GoalButton label="Log savings" primary onPress={() => open('transfer')} />
          <GoalButton label="Edit goal" onPress={() => open('goal')} /></View>
      </Card>
      <Card style={styles.stack}>
        <Text accessibilityRole="header" style={[type.headlineSm, styles.copy]}>Contribution projection</Text>
        <NumberField label="Try a monthly contribution" value={scenario} onChangeText={setScenario} unit="R"
          showStepper={false} placeholder={String(selected.monthlyAmount ?? 0)} />
        {Number.isFinite(scenarioValue) && scenarioValue >= 0 ? contributionProjection(
          Math.round(selected.currentAmount * 100), Math.round(scenarioValue * 100),
        ).map(({ months, cents }) => <View key={months} style={styles.actions}>
          <Text style={[type.bodyMd, styles.muted]}>{months} months</Text><Text style={[type.titleMd, styles.copy]}>{formatRand(cents)}</Text>
        </View>) : null}
        <Text style={[type.bodySm, styles.muted]}>This projection adds contributions and excludes returns.</Text>
      </Card>
      {selected.accountType === 'investments' ? <Card style={styles.stack}>
        <GoalButton label={showAllocation ? 'Hide allocation' : 'Stocks & ETFs'} onPress={() => setShowAllocation(!showAllocation)} />
        {showAllocation ? (['stocks', 'etfs', 'cash'] as const).map((item) => {
          const total = contributions.filter((entry) => entry.asset === item).reduce((sum, entry) => sum + entry.amountCents, 0);
          return <View key={item}><Text style={[type.titleMd, styles.copy]}>{item === 'etfs' ? 'ETFs' : item} · {formatRand(total)}</Text>
            <ProgressBar value={total} max={Math.max(recordedTotal, 1)} color={palette.tertiary} /></View>;
        }) : null}
      </Card> : null}
      {contributions.length ? <Card style={styles.stack}><Text style={[type.titleMd, styles.copy]}>Contributions</Text>
        {contributions.map((item) => <Text key={item.id} style={[type.bodyMd, styles.muted]}>{item.date} · {formatRand(item.amountCents)}</Text>)}</Card> : null}
    </> : <>
      {goals.map((item) => <QuickActionTile key={item.id} icon="trend" label={item.name}
        detail={formatRand(Math.round(item.currentAmount * 100)) + ' saved'} onPress={() => router.push({ pathname: '/savings', params: { goal: item.id } })} />)}
      {!goals.length ? <Text style={[type.bodyMd, styles.muted]}>Add a goal to track what you save.</Text> : null}
      <GoalButton label="New goal" primary onPress={() => open('goal')} />
    </>}
    <ActionSheet visible={!!mode} title={mode === 'transfer' ? 'Log savings' : 'Savings goal'} onClose={() => setMode(null)}>
      {mode === 'goal' ? <PreferenceText label="Goal name" value={name} onChange={setName} /> : null}
      <NumberField label={mode === 'transfer' ? 'Contribution' : 'Target amount'} value={amount} onChangeText={setAmount} unit="R" showStepper={false} />
      {mode === 'goal' ? <>
        <NumberField label="Planned monthly contribution" value={monthly} onChangeText={setMonthly} unit="R" showStepper={false} />
        <ChoiceGroup label="Account type" value={kind} onChange={setKind} options={[
          { value: 'cash', label: 'Savings' }, { value: 'tax-free', label: 'Tax-free' }, { value: 'investments', label: 'Stocks & ETFs' },
        ]} />
      </> : null}
      {mode === 'transfer' && selected?.accountType === 'investments' ?
        <ChoiceGroup label="Allocation" value={asset} onChange={setAsset} options={[
          { value: 'cash', label: 'Cash' }, { value: 'stocks', label: 'Stocks' }, { value: 'etfs', label: 'ETFs' },
        ]} /> : null}
      <GoalButton label={mode === 'transfer' ? 'Save contribution' : 'Save goal'} primary disabled={!valid} onPress={() => {
        if (!valid) return;
        if (mode === 'transfer' && selected) contribute(selected.id, amountValue, { operationId: operation, asset });
        else if (selected) revise(selected.id, { name: name.trim(), targetAmount: amountValue, monthlyAmount: monthlyValue, accountType: kind });
        else {
          addGoal(name.trim(), amountValue);
          const created = useProductionStore.getState().savingGoals.at(-1);
          if (created) revise(created.id, { name: name.trim(), targetAmount: amountValue, monthlyAmount: monthlyValue, accountType: kind });
        }
        setMode(null);
      }} />
    </ActionSheet>
  </MealScreen>;
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  copy: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
});
