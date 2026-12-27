import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, spacing, type } from '@luminary/design-system';
import { ActionSheet } from './ActionSheet';
import { Card } from './Card';
import { NumberField } from './NumberField';
import { QuickActionTile } from './QuickActionTile';
import { GoalButton } from '@/components/growth/GoalButton';
import { PreferenceText } from '@/components/onboarding/TrackerEditors';
import { BillFields } from '@/components/onboarding/BillFields';
import { billKey, monthlyLedger, type BillType, type MonthlyBill } from '@/lib/budgetLedger';
import { formatRand } from '@/lib/groceryBudget';
import { localDateKey } from '@/lib/meals/dates';
import { makeUuid } from '@/lib/meals/state';
import { useProductionStore } from '@/stores/useProductionStore';

export function BudgetLedgerCard({ transactions }: { transactions: readonly { id: string; date: string; amount: number }[] }) {
  const today = localDateKey(new Date());
  const month = today.slice(0, 7);
  const router = useRouter();
  const income = useProductionStore((s) => s.monthlyIncome);
  const receipts = useProductionStore((s) => s.incomeReceipts);
  const bills = useProductionStore((s) => s.monthlyBills);
  const payments = useProductionStore((s) => s.billPayments);
  const expenses = useProductionStore((s) => s.expenses);
  const addIncome = useProductionStore((s) => s.recordIncome);
  const saveBill = useProductionStore((s) => s.saveMonthlyBill);
  const toggle = useProductionStore((s) => s.toggleBillPayment);
  const [mode, setMode] = useState<'income' | 'bill' | null>(null);
  const [draft, setDraft] = useState({ id: '', name: '', amount: '', day: '1' });
  const [category, setCategory] = useState<BillType>('Other');
  const [matching, setMatching] = useState<MonthlyBill | null>(null);
  const totals = monthlyLedger(month, receipts, transactions.map((entry) => ({ ...entry, cents: Math.round(entry.amount * 100) })), bills, payments);
  const paid = (bill: MonthlyBill) => payments.some((item) => item.key === billKey(bill.id, month));
  const matches = matching ? expenses.filter((expense) => expense.transactionDate.startsWith(month) &&
    Math.round(expense.amount * 100) === matching.amountCents && !payments.some((item) => item.expenseId === expense.id)) : [];
  const open = (next: 'income' | 'bill', bill?: MonthlyBill) => {
    setDraft(bill ? { id: bill.id, name: bill.name, amount: String(bill.amountCents / 100), day: String(bill.dueDay) }
      : { id: makeUuid(), name: '', amount: '', day: '1' });
    setCategory(bill?.category ?? 'Other');
    setMode(next);
  };
  const amountCents = Math.round(Number(draft.amount.replace(',', '.')) * 100);
  const day = Number(draft.day);
  const valid = Boolean(draft.name.trim() && Number.isFinite(amountCents) && amountCents > 0 &&
    (mode === 'income' || (Number.isInteger(day) && day >= 1 && day <= 31)));

  return <>
    <Card variant="featured" style={[styles.stack, styles.balance]}>
      <Text style={[type.titleMd, styles.onDark]}>{totals.received ? 'Available to spend' : 'Recorded spending'}</Text>
      <Text style={[type.displayMd, styles.onDark]}>{formatRand(totals.received ? totals.available : totals.spent)}</Text>
      {totals.received ? <Text style={[type.bodyMd, styles.onDark]}>{formatRand(totals.afterBills)} after upcoming bills</Text> : null}
      {income > 0 ? <Text style={[type.bodySm, styles.onDark]}>{formatRand(Math.round(income * 100))} expected income</Text> : null}
      <View style={styles.actions}>
        <GoalButton label="Record income" onPress={() => open('income')} />
        <GoalButton label="Add bill" onPress={() => open('bill')} />
      </View>
    </Card>
    {bills.length ? <View style={styles.stack}>
      <Text accessibilityRole="header" style={[type.headlineSm, styles.copy]}>Upcoming bills</Text>
      {[...bills].sort((a,b) => Number(paid(a)) - Number(paid(b)) || a.dueDay - b.dueDay).map((bill) => <Card key={bill.id} style={styles.stack}>
        <QuickActionTile icon={paid(bill) ? 'check' : 'receipt'} label={bill.name}
          detail={(bill.category ? bill.category + ' · ' : '') + formatRand(bill.amountCents) + ' · Day ' + bill.dueDay + (paid(bill) ? ' · Paid' : ' · Unpaid')}
          onPress={() => paid(bill) ? toggle(bill, today) : setMatching(bill)} />
        <GoalButton label={'Edit ' + bill.name} onPress={() => open('bill', bill)} />
      </Card>)}
    </View> : null}
    <QuickActionTile icon="trend" label="Savings goals" detail="Contributions and projections" onPress={() => router.push('/savings')} />
    <ActionSheet visible={!!mode} title={mode === 'income' ? 'Record income' : 'Bill details'} onClose={() => setMode(null)}>
      <PreferenceText label="Name" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
      <NumberField label="Amount" value={draft.amount} unit="R" onChangeText={(amount) => setDraft({ ...draft, amount })} showStepper={false} />
      {mode === 'bill' ? <BillFields category={category} setCategory={setCategory} day={day} setDay={(next) => setDraft({ ...draft, day: String(next) })} /> : null}
      <GoalButton label={mode === 'income' ? 'Save income' : 'Save bill'} disabled={!valid} primary onPress={() => {
        if (!valid) return;
        if (mode === 'income') addIncome(draft.name.trim(), amountCents, today);
        else saveBill({ id: draft.id, name: draft.name.trim(), amountCents, dueDay: day, category });
        setMode(null);
      }} />
    </ActionSheet>
    <ActionSheet visible={!!matching} title={matching?.name ?? 'Bill payment'} onClose={() => setMatching(null)}>
      {matching ? <>
        {matches.map((expense) => <GoalButton key={expense.id} label={'Link purchase · ' + expense.merchant}
          onPress={() => { toggle(matching, today, expense.id); setMatching(null); }} />)}
        <GoalButton label="Record payment" primary onPress={() => { toggle(matching, today); setMatching(null); }} />
      </> : null}
    </ActionSheet>
  </>;
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  copy: { color: palette.onSurface },
  balance: { backgroundColor: palette.primary, padding: 18 },
  onDark: { color: palette.onPrimary },
});
