export const billTypes = ['Housing', 'Utilities', 'Phone & internet', 'Transport', 'Insurance', 'Subscriptions', 'Debt', 'Education', 'Other'] as const;
export type BillType = typeof billTypes[number];
export type MonthlyBill = { category?: BillType; id: string; name: string; amountCents: number; dueDay: number };
export type IncomeReceipt = { id: string; name: string; amountCents: number; date: string };
export type BillPayment = { key: string; expenseId: string; linkedExisting: boolean };
export type BudgetSetup = { incomeCents?: number; bill?: MonthlyBill; bills?: MonthlyBill[]; goal?: { id: string; name: string; targetCents: number; monthlyCents?: number } };
export type StarterHabit = { id: string; name: string; days: number[]; window: string };

export function setupBills(budget?: BudgetSetup) {
  return budget?.bills ?? (budget?.bill ? [budget.bill] : []);
}

export function billKey(billId: string, month: string) { return billId + ':' + month; }

export function monthlyLedger(
  month: string, income: readonly IncomeReceipt[], expenses: readonly { id: string; date: string; cents: number }[],
  bills: readonly MonthlyBill[], payments: readonly BillPayment[],
) {
  const received = income.filter((item) => item.date.startsWith(month + '-')).reduce((sum, item) => sum + item.amountCents, 0);
  const distinct = new Map(expenses.filter((item) => item.date.startsWith(month + '-')).map((item) => [item.id, item.cents]));
  const spent = [...distinct.values()].reduce((sum, amount) => sum + amount, 0);
  const outstanding = bills.filter((bill) => !payments.some((payment) => payment.key === billKey(bill.id, month)))
    .reduce((sum, bill) => sum + bill.amountCents, 0);
  return { received, spent, available: received - spent, outstanding, afterBills: received - spent - outstanding };
}

export function contributionProjection(balanceCents: number, monthlyCents: number) {
  return [3, 6, 12].map((months) => ({ months, cents: balanceCents + monthlyCents * months }));
}
