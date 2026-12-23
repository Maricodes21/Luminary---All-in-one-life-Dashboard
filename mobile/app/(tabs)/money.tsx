import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { localDateKey } from '@/lib/meals/dates';
import { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, radii, type } from '@luminary/design-system';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Icon } from '@/components/ui/Icon';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { Chip } from '@/components/ui/Chip';
import { AutocompleteField, NumberField } from '@/components/ui';
import { useWallet } from '@/hooks/useWallet';
import {
  useProductionStore,
  type ExpenseCategory,
} from '@/stores/useProductionStore';
import { categoryMeta } from '@/lib/modulePresets';
import { buildBudgetPlan } from '@/lib/contentLibrary';
import { suggestFromHistory } from '@/lib/forms/assistedInputs';
import { mergeTransactions, transactionsForMonth } from '@/lib/monthlySpending';

const categories: ExpenseCategory[] = ['Needs', 'Wants', 'Savings', 'Emergencies'];
const savingGoalSuggestions = [
  'Emergency fund',
  'Holiday',
  'Home deposit',
  'New phone',
  'Education',
];

export default function MoneyScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const allowance = useProductionStore((s) => s.groceryAllowance);
  const [groceryPurchase, setGroceryPurchase] = useState(false);
  const today = localDateKey(new Date());
  const { transactions, goals, bills, isLoading } = useWallet();
  const expenses = useProductionStore((s) => s.expenses);
  const budgets = useProductionStore((s) => s.budgets);
  const monthlyIncome = useProductionStore((s) => s.monthlyIncome);
  const monthlyBudget = useProductionStore((s) => s.monthlyBudget);
  const savingGoals = useProductionStore((s) => s.savingGoals);
  const prompts = useProductionStore((s) =>
    s.expensePrompts.filter((prompt) => prompt.status === 'pending'),
  );
  const addExpense = useProductionStore((s) => s.addExpense);
  const addSavingGoal = useProductionStore((s) => s.addSavingGoal);
  const updateBudget = useProductionStore((s) => s.updateBudget);
  const updateMonthlyPlan = useProductionStore((s) => s.updateMonthlyPlan);
  const contributeToSavingGoal = useProductionStore((s) => s.contributeToSavingGoal);
  const dismissExpensePrompt = useProductionStore((s) => s.dismissExpensePrompt);
  const logExpensePrompt = useProductionStore((s) => s.logExpensePrompt);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const { capture } = useLocalSearchParams<{ capture?: string }>();
  useEffect(() => {
    if (capture === '1') {
      setQuickAddOpen(true);
      router.setParams({ capture: undefined });
    }
  }, [capture, router]);
  const [goalOpen, setGoalOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Needs');
  const [promptCategory, setPromptCategory] = useState<ExpenseCategory>('Needs');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [contributionAmount, setContributionAmount] = useState('');
  const [incomeDraft, setIncomeDraft] = useState(String(monthlyIncome));
  const [monthlyBudgetDraft, setMonthlyBudgetDraft] = useState(String(monthlyBudget));
  const [budgetDrafts, setBudgetDrafts] = useState<Record<ExpenseCategory, string>>(() =>
    categories.reduce(
      (drafts, item) => {
        drafts[item] = String(budgets.find((budget) => budget.category === item)?.limit ?? 0);
        return drafts;
      },
      {} as Record<ExpenseCategory, string>,
    ),
  );
  const merchantSuggestions = useMemo(
    () =>
      suggestFromHistory(
        '',
        expenses.map((expense) => expense.merchant),
      ),
    [expenses],
  );

  const history = mergeTransactions(
    expenses.map((expense) => ({
      id: expense.id, date: expense.transactionDate, name: expense.merchant,
      category: expense.category, amount: expense.amount,
    })),
    transactions.map((transaction) => ({
      id: transaction.id, date: transaction.transaction_date, name: transaction.note || transaction.category,
      category: transaction.category, amount: Number(transaction.amount),
    })),
  );
  const currentMonth = transactionsForMonth(history, new Date());
  const totalSpent = currentMonth.reduce((sum, transaction) => sum + transaction.amount, 0);
  const spentByCategory = categories.reduce<Partial<Record<ExpenseCategory, number>>>(
    (acc, item) => {
      acc[item] = currentMonth
        .filter((transaction) => transaction.category === item)
        .reduce((sum, transaction) => sum + transaction.amount, 0);
      return acc;
    },
    {},
  );
  const budgetPlan = buildBudgetPlan({ monthlyIncome, budgets, spentByCategory });
  const totalBudget = monthlyBudget || budgetPlan.totalBudget;
  const unallocated = Math.max(0, monthlyBudget - budgetPlan.totalBudget);

  const onAddExpense = () => {
    const parsedAmount = Number(amount);
    if (!merchant.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    addExpense({
      merchant: merchant.trim(),
      amount: parsedAmount,
      category,
      grocery: groceryPurchase,
      note: note.trim() || undefined,
    });
    setMerchant('');
    setAmount('');
    setNote('');
    setGroceryPurchase(false);
    setQuickAddOpen(false);
  };

  const onAddGoal = () => {
    const parsedTarget = Number(goalTarget);
    if (!goalName.trim() || !Number.isFinite(parsedTarget) || parsedTarget <= 0) return;
    addSavingGoal(goalName.trim(), parsedTarget);
    setGoalName('');
    setGoalTarget('');
    setGoalOpen(false);
  };

  const onSaveBudgetPlan = () => {
    const parsedIncome = Number(incomeDraft);
    const parsedBudget = Number(monthlyBudgetDraft);
    if (
      !Number.isFinite(parsedIncome) ||
      parsedIncome < 0 ||
      !Number.isFinite(parsedBudget) ||
      parsedBudget < 0
    )
      return;
    updateMonthlyPlan(parsedIncome, parsedBudget);
    categories.forEach((item) => {
      const limit = Number(budgetDrafts[item]);
      if (Number.isFinite(limit) && limit >= 0) updateBudget(item, limit);
    });
    setBudgetOpen(false);
  };

  const onContributeToGoal = () => {
    const parsedAmount = Number(contributionAmount);
    if (!selectedGoalId || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    contributeToSavingGoal(selectedGoalId, parsedAmount);
    setContributionAmount('');
    setSelectedGoalId(null);
    setContributionOpen(false);
  };

  const onOpenContribution = (goalId: string) => {
    setSelectedGoalId(goalId);
    setContributionAmount('');
    setContributionOpen(true);
  };

  return (
    <>
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.md, paddingBottom: spacing['2xl'] },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text accessibilityRole="header" style={[type.displaySm, { color: palette.onSurface, marginTop: spacing.xs }]}>
              Money
            </Text>
          </View>
          <Pressable
            onPress={() => setQuickAddOpen(true)}
            style={styles.headerAction}
            accessibilityRole="button"
            accessibilityLabel="Add expense"
          >
            <Text style={[type.titleMd, { color: palette.onPrimary }]}>Add expense</Text>
          </Pressable>
        </View>

        {isLoading ? (
          <ActivityIndicator color={palette.primary} style={{ marginTop: spacing.xl }} />
        ) : (
          <>
            <Card style={{ marginTop: spacing.lg }}>
              <View style={styles.monthSummary}>
                <View style={styles.headerCopy}>
                  <SectionLabel>This month</SectionLabel>
                  <Text
                    style={[type.displayMd, { color: palette.onSurface, marginTop: spacing.xs }]}
                  >
                    R{totalSpent.toFixed(2)}
                  </Text>
                  <Text style={[type.labelSm, { color: palette.onSurfaceVariant }]}>
                    {totalBudget || monthlyIncome
                      ? `of R${totalBudget.toFixed(0)} planned / R${monthlyIncome.toFixed(0)} income`
                      : 'Set up your income and budget'}
                  </Text>
                </View>
                {totalBudget > 0 ? <View style={styles.budgetRing}>
                  <Text style={[type.titleMd, { color: palette.onSurface }]}>
                    {Math.round((totalSpent / totalBudget) * 100)}%
                  </Text>
                  <Text style={[type.labelSm, { color: palette.onSurfaceVariant }]}>used</Text>
                </View> : null}
              </View>
              <Pressable style={styles.moneyPlanRow} onPress={() => setBudgetOpen(true)} accessibilityRole="button">
                <Text style={[type.bodySm, { color: palette.onSurfaceVariant, flex: 1 }]}>
                  {monthlyIncome ? `R${budgetPlan.monthlySurplus.toFixed(0)} unassigned income` : 'Set up your plan'}
                </Text>
                <Text style={[type.labelSm, { color: palette.primary }]}>
                  Edit budget
                </Text>
              </Pressable>
            </Card>

            <View style={styles.spaced}>
              <View style={styles.actionGrid}>
                <QuickActionTile icon="receipt" label="Grocery allowance" onPress={() => router.push('/grocery-budget')}
                  detail={allowance ? formatRand(groceryRemaining(allowance, expenses, today)) + ' left this ' + allowance.period : 'Set a weekly or monthly amount'} />
                <QuickActionTile
                  icon="trend"
                  label="Income & budget"
                  detail="Monthly plan and limits"
                  accent={palette.tertiary}
                  onPress={() => setBudgetOpen(true)}
                />
              </View>
            </View>

            {prompts.length > 0 ? <View style={styles.spaced}>
              <View style={styles.sectionHeader}>
                <Text style={[type.headlineMd, { color: palette.onSurface }]}>
                  Notification assist
                </Text>
              </View>
              {prompts.map((prompt) => (
                <Card key={prompt.id} style={{ marginTop: spacing.sm }} variant="featured">
                  <View style={styles.promptTop}>
                    <View style={styles.categoryBadge}>
                      <Icon name="receipt" size={18} color={palette.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <SectionLabel>{prompt.sourceApp}</SectionLabel>
                      <Text style={[type.titleLg, { color: palette.onSurface, marginTop: 2 }]}>
                        {prompt.merchant} {prompt.amount ? `/ R${prompt.amount.toFixed(2)}` : ''}
                      </Text>
                      <Text
                        style={[type.bodySm, { color: palette.onSurfaceVariant, marginTop: 2 }]}
                      >
                        {Math.round(prompt.confidence * 100)} percent confidence
                      </Text>
                    </View>
                  </View>
                  <View style={styles.chipGrid}>
                    {categories.map((item) => (
                      <Chip
                        key={`${prompt.id}-${item}`}
                        label={item}
                        selected={promptCategory === item}
                        accent={categoryMeta[item].color}
                        onPress={() => setPromptCategory(item)}
                      />
                    ))}
                  </View>
                  <View style={styles.promptActions}>
                    <Pressable
                      onPress={() => dismissExpensePrompt(prompt.id)}
                      style={styles.secondaryButton}
                    >
                      <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>
                        Dismiss
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => logExpensePrompt(prompt.id, promptCategory)}
                      style={styles.primaryButtonInline}
                    >
                      <Text style={[type.labelMd, { color: palette.onPrimary }]}>Log it</Text>
                    </Pressable>
                  </View>
                </Card>
              ))}
            </View> : null}

            <View style={styles.spaced}>
              <Text
                style={[type.headlineMd, { color: palette.onSurface, marginBottom: spacing.sm }]}
              >
                Budgets
              </Text>
              <View style={styles.budgetGrid}>
                {budgets.map((budget) => {
                  const spent = budgetPlan.categories[budget.category].spent;
                  return (
                    <BudgetCard
                      key={budget.id}
                      category={budget.category}
                      spent={spent}
                      limit={budget.limit}
                    />
                  );
                })}
              </View>
              <Pressable onPress={() => setBudgetOpen(true)} style={styles.secondaryFullButton}>
                <Text style={[type.labelMd, { color: palette.primary }]}>
                  Edit income and limits
                </Text>
              </Pressable>
            </View>

            <View style={styles.spaced}>
              <View style={styles.sectionHeader}>
                <Text style={[type.headlineMd, { color: palette.onSurface }]}>
                  Recent transactions
                </Text>
                <Pressable onPress={() => setQuickAddOpen(true)}>
                  <Text style={[type.labelMd, { color: palette.primary }]}>Add</Text>
                </Pressable>
              </View>
              {history.slice(0, 5).map((transaction) => (
                <TransactionRow key={transaction.id} transaction={transaction} />
              ))}
              {history.length === 0 ? (
                <Card variant="recessed">
                  <Text style={[type.bodyMd, { color: palette.onSurfaceVariant }]}>
                    No transactions yet. Add a purchase to get started.
                  </Text>
                </Card>
              ) : null}
            </View>

            <View style={styles.spaced}>
              <View style={styles.sectionHeader}>
                <Text style={[type.headlineMd, { color: palette.onSurface }]}>Saving goals</Text>
                <Pressable onPress={() => setGoalOpen(true)}>
                  <Text style={[type.labelMd, { color: palette.primary }]}>Add</Text>
                </Pressable>
              </View>
              {[
                ...savingGoals.map((goal) => ({ ...goal, local: true })),
                ...goals.map((goal) => ({
                  id: goal.id,
                  name: goal.name,
                  targetAmount: goal.target_amount,
                  currentAmount: goal.current_amount,
                  local: false,
                })),
              ].map((goal) => (
                <Card key={goal.id} style={{ marginTop: spacing.sm }}>
                  <View style={styles.budgetRow}>
                    <Text style={[type.labelMd, { color: palette.onSurface }]}>{goal.name}</Text>
                    <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
                      R{goal.currentAmount} / R{goal.targetAmount}
                    </Text>
                  </View>
                  <ProgressBar
                    value={goal.currentAmount}
                    max={goal.targetAmount || 1}
                    color={palette.tertiary}
                    style={{ marginTop: spacing.xs }}
                  />
                  {goal.local ? (
                    <Pressable
                      onPress={() => onOpenContribution(goal.id)}
                      style={styles.goalContributionButton}
                    >
                      <Text style={[type.labelSm, { color: palette.tertiary }]}>
                        Add contribution
                      </Text>
                    </Pressable>
                  ) : null}
                </Card>
              ))}
            </View>

            {bills.length > 0 && (
              <View style={styles.spaced}>
                <Text
                  style={[type.headlineMd, { color: palette.onSurface, marginBottom: spacing.sm }]}
                >
                  Upcoming bills
                </Text>
                {bills.map((bill) => (
                  <Card key={bill.id} style={{ marginBottom: spacing.sm }}>
                    <View style={styles.budgetRow}>
                      <Text style={[type.labelMd, { color: palette.onSurface }]}>{bill.name}</Text>
                      <Text style={[type.bodyMd, { color: palette.onSurface }]}>
                        R{bill.amount}
                      </Text>
                    </View>
                    <Text style={[type.labelSm, { color: palette.onSurfaceVariant, marginTop: 2 }]}>
                      Due on the {bill.due_day_of_month}th
                    </Text>
                  </Card>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <ActionSheet
        visible={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        eyebrow="Quick capture"
        title="Log an expense"
      >
        <NumberField
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          unit="R"
          min={0}
          showStepper={false}
          placeholder="0.00"
        />
        <AutocompleteField
          label="Merchant"
          value={merchant}
          onChangeText={setMerchant}
          suggestions={merchantSuggestions}
          placeholder="Merchant"
        />
        <View style={styles.chipGrid}>
          {categories.map((item) => (
            <Chip
              key={item}
              label={item}
              selected={category === item}
              accent={categoryMeta[item].color}
              onPress={() => setCategory(item)}
            />
          ))}
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Note or receipt detail"
          placeholderTextColor={palette.onSurfaceVariant}
          style={styles.input}
        />
        <View style={styles.actionGrid}>
          <QuickActionTile
            icon="camera"
            label="Receipt"
            detail="Manual entry"
            accent={palette.secondary}
          />
          <QuickActionTile
            icon="calendar"
            label="Date"
            detail="Today"
            accent={palette.primary}
            status="Current month"
          />
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: groceryPurchase }}
          onPress={() => setGroceryPurchase(!groceryPurchase)}>
          <Text style={[type.titleMd, { color: palette.primary }]}>
            {groceryPurchase ? '✓ Grocery purchase' : 'Mark as grocery purchase'}
          </Text>
        </Pressable>
        <Pressable onPress={onAddExpense} style={styles.primaryButton}>
          <Text style={[type.labelMd, { color: palette.onPrimary }]}>Log purchase</Text>
        </Pressable>
      </ActionSheet>

      <ActionSheet
        visible={goalOpen}
        onClose={() => setGoalOpen(false)}
        eyebrow="Saving goal"
        title="Add a target"
      >
        <AutocompleteField
          label="Goal name"
          value={goalName}
          onChangeText={setGoalName}
          suggestions={savingGoalSuggestions}
          placeholder="Big purchase or safety net"
        />
        <NumberField
          label="Target amount"
          value={goalTarget}
          onChangeText={setGoalTarget}
          unit="R"
          min={0}
          showStepper={false}
          placeholder="Target amount"
        />
        <Pressable onPress={onAddGoal} style={styles.primaryButton}>
          <Text style={[type.labelMd, { color: palette.onPrimary }]}>Add goal</Text>
        </Pressable>
      </ActionSheet>

      <ActionSheet
        visible={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        eyebrow="Monthly plan"
        title="Income and budget"
      >
        <NumberField
          label="Monthly income"
          value={incomeDraft}
          onChangeText={setIncomeDraft}
          unit="R"
          min={0}
          showStepper={false}
          placeholder="Monthly income"
        />
        <NumberField
          label="Monthly budget"
          value={monthlyBudgetDraft}
          onChangeText={setMonthlyBudgetDraft}
          unit="R"
          min={0}
          showStepper={false}
          placeholder="Monthly budget envelope"
        />
        <SectionLabel>Category limits</SectionLabel>
        <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
          R{unallocated.toFixed(0)} is not assigned to a category yet.
        </Text>
        {categories.map((item) => (
          <View key={item} style={styles.limitRow}>
            <View
              style={[
                styles.categoryBubbleSmall,
                { backgroundColor: `${categoryMeta[item].color}24` },
              ]}
            >
              <Text style={[type.labelMd, { color: categoryMeta[item].color }]}>
                {categoryMeta[item].icon}
              </Text>
            </View>
            <View style={styles.limitField}>
              <NumberField
                label={`${item} limit`}
                value={budgetDrafts[item]}
                onChangeText={(value) =>
                  setBudgetDrafts((drafts) => ({ ...drafts, [item]: value }))
                }
                unit="R"
                min={0}
                showStepper={false}
                placeholder="0"
              />
            </View>
          </View>
        ))}
        <Pressable onPress={onSaveBudgetPlan} style={styles.primaryButton}>
          <Text style={[type.labelMd, { color: palette.onPrimary }]}>Save monthly plan</Text>
        </Pressable>
      </ActionSheet>

      <ActionSheet
        visible={contributionOpen}
        onClose={() => setContributionOpen(false)}
        eyebrow="Saving goal"
        title="Add contribution"
      >
        <NumberField
          label="Contribution"
          value={contributionAmount}
          onChangeText={setContributionAmount}
          unit="R"
          min={0}
          showStepper={false}
          placeholder="Amount saved"
        />
        <Pressable onPress={onContributeToGoal} style={styles.primaryButton}>
          <Text style={[type.labelMd, { color: palette.onPrimary }]}>Add to goal</Text>
        </Pressable>
      </ActionSheet>
    </>
  );
}

function BudgetCard({
  category,
  spent,
  limit,
}: {
  category: ExpenseCategory;
  spent: number;
  limit: number;
}) {
  const meta = categoryMeta[category];
  return (
    <Card style={styles.budgetCard}>
      <View style={[styles.categoryBubble, { backgroundColor: `${meta.color}24` }]}>
        <Text style={[type.titleMd, { color: meta.color }]}>{meta.icon}</Text>
      </View>
      <Text style={[type.labelMd, { color: palette.onSurface, marginTop: spacing.sm }]}>
        {category}
      </Text>
      <Text style={[type.bodySm, { color: palette.onSurfaceVariant, marginTop: 2 }]}>
        {meta.prompt}
      </Text>
      <Text style={[type.titleMd, { color: palette.onSurface, marginTop: spacing.sm }]}>
        R{spent.toFixed(0)} / R{limit.toFixed(0)}
      </Text>
      <ProgressBar
        value={spent}
        max={limit || 1}
        color={meta.color}
        style={{ marginTop: spacing.sm }}
      />
    </Card>
  );
}

function TransactionRow({ transaction }: { transaction: { name: string; date: string; category: ExpenseCategory; amount: number } }) {
  const meta = categoryMeta[transaction.category];
  return (
    <Card style={{ marginBottom: spacing.sm }}>
      <View style={styles.transactionRow}>
        <View style={[styles.categoryBubbleSmall, { backgroundColor: `${meta.color}24` }]}>
          <Text style={[type.labelMd, { color: meta.color }]}>{meta.icon}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.titleMd, { color: palette.onSurface }]}>{transaction.name}</Text>
          <Text style={[type.bodySm, { color: palette.onSurfaceVariant, marginTop: 2 }]}>
            {transaction.date} / {transaction.category}
          </Text>
        </View>
        <Text style={[type.titleMd, { color: palette.error }]}>R{transaction.amount.toFixed(2)}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  headerCopy: { flex: 1, minWidth: 0 },
  headerAction: {
    minHeight: spacing['2xl'],
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.primary,
  },
  spaced: { marginTop: spacing.xl },
  monthSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  budgetRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHigh,
  },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.sm,
  },
  promptTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  categoryBadge: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHighest,
  },
  promptActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  secondaryButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerHigh,
  },
  primaryButtonInline: {
    flex: 1,
    backgroundColor: palette.primary,
    borderRadius: radii.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  budgetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  budgetCard: { width: '48%', minWidth: 150 },
  categoryBubble: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryBubbleSmall: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  budgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.md,
  },
  moneyPlanRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  transactionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  input: {
    color: palette.onSurface,
    backgroundColor: palette.surfaceContainer,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  primaryButton: {
    backgroundColor: palette.primary,
    borderRadius: radii.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  secondaryFullButton: {
    marginTop: spacing.sm,
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerHigh,
  },
  goalContributionButton: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerHigh,
  },
  limitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  limitField: { flex: 1 },
});
