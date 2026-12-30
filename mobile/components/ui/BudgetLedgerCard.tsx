import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

export function BudgetLedgerCard({ transactions, onBudget, onExpense, children, upcomingBills }: {
  transactions: readonly { id: string; date: string; amount: number }[];
  onBudget: () => void;
  onExpense: () => void;
  children: ReactNode;
  upcomingBills: ReactNode;
}) {
  const today = localDateKey(new Date());
  const month = today.slice(0, 7);
  const income = useProductionStore((s) => s.monthlyIncome);
  const receipts = useProductionStore((s) => s.incomeReceipts);
  const bills = useProductionStore((s) => s.monthlyBills);
  const payments = useProductionStore((s) => s.billPayments);
  const expenses = useProductionStore((s) => s.expenses);
  const saveBill = useProductionStore((s) => s.saveMonthlyBill);
  const toggle = useProductionStore((s) => s.toggleBillPayment);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ id: '', name: '', amount: '', day: '1' });
  const [category, setCategory] = useState<BillType>('Other');
  const [matching, setMatching] = useState<MonthlyBill | null>(null);
  const totals = monthlyLedger(month, receipts, transactions.map((entry) => ({ ...entry, cents: Math.round(entry.amount * 100) })), bills, payments);
  const paid = (bill: MonthlyBill) => payments.some((item) => item.key === billKey(bill.id, month));
  const matches = matching ? expenses.filter((expense) => expense.transactionDate.startsWith(month) &&
    Math.round(expense.amount * 100) === matching.amountCents && !payments.some((item) => item.expenseId === expense.id)) : [];
  const openBill = (bill?: MonthlyBill) => {
    setDraft(bill ? { id: bill.id, name: bill.name, amount: String(bill.amountCents / 100), day: String(bill.dueDay) }
      : { id: makeUuid(), name: '', amount: '', day: '1' });
    setCategory(bill?.category ?? 'Other');
    setEditing(true);
  };
  const amountCents = Math.round(Number(draft.amount.replace(',', '.')) * 100);
  const day = Number(draft.day);
  const valid = Boolean(draft.name.trim() && Number.isFinite(amountCents) && amountCents > 0 &&
    Number.isInteger(day) && day >= 1 && day <= 31);

  return <>
    <Card variant="featured" style={[styles.stack, styles.balance]}>
      <Text style={[type.titleMd, styles.onDark]}>{totals.received ? 'Available to spend' : 'Recorded spending'}</Text>
      <Text style={[type.displayMd, styles.onDark]}>{formatRand(totals.received ? totals.available : totals.spent)}</Text>
      {totals.received ? <Text style={[type.bodyMd, styles.onDark]}>{formatRand(totals.afterBills)} after upcoming bills</Text> : null}
      {income > 0 ? <Text style={[type.bodySm, styles.onDark]}>{formatRand(Math.round(income * 100))} expected income</Text> : null}
      <GoalButton label="Income & budget" onPress={onBudget} />
      <View style={styles.actions}>
        <View style={{ flex: 1 }}><GoalButton label="Add bill" onPress={() => openBill()} /></View>
        <View style={{ flex: 1.35 }}><GoalButton label="Add expense" onPress={onExpense} /></View>
      </View>
    </Card>
    {children}
    <View style={[styles.stack, { marginTop: spacing.xl }]}>
      <Text accessibilityRole="header" style={[type.headlineSm, styles.copy]}>Upcoming bills</Text>
      {[...bills].sort((a,b) => Number(paid(a)) - Number(paid(b)) || a.dueDay - b.dueDay).map((bill) => <Card key={bill.id} style={styles.stack}>
        <QuickActionTile icon={paid(bill) ? 'check' : 'receipt'} label={bill.name}
          detail={(bill.category ? bill.category + ' · ' : '') + formatRand(bill.amountCents) + ' · Day ' + bill.dueDay + (paid(bill) ? ' · Paid' : ' · Unpaid')}
          onPress={() => paid(bill) ? toggle(bill, today) : setMatching(bill)} />
        <GoalButton label={'Edit ' + bill.name} onPress={() => openBill(bill)} />
      </Card>)}
      {upcomingBills}
      {!bills.length && !upcomingBills && <Text style={[type.bodyMd, styles.copy]}>No upcoming bills.</Text>}
    </View>
    <ActionSheet visible={editing} title="Bill details" onClose={() => setEditing(false)}>
      <PreferenceText label="Name" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
      <NumberField label="Amount" value={draft.amount} unit="R" onChangeText={(amount) => setDraft({ ...draft, amount })} showStepper={false} />
      <BillFields category={category} setCategory={setCategory} day={day} setDay={(next) => setDraft({ ...draft, day: String(next) })} />
      <GoalButton label="Save bill" disabled={!valid} primary onPress={() => {
        if (!valid) return;
        saveBill({ id: draft.id, name: draft.name.trim(), amountCents, dueDay: day, category });
        setEditing(false);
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
