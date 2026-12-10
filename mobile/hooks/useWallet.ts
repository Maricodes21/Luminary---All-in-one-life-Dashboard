import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';

export type BudgetCategory = 'Needs' | 'Wants' | 'Savings' | 'Emergencies';

export type Transaction = {
  id: string;
  amount: number;
  category: BudgetCategory;
  note: string | null;
  transaction_date: string;
};

export type BudgetGoal = {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
};

export type BudgetBill = {
  id: string;
  name: string;
  amount: number;
  due_day_of_month: number;
};

export function useWallet() {
  const owner = useAuthStore((s) => s.authResolving ? null : s.user?.id ?? null);

  const transactionsQuery = useQuery({
    queryKey: ['wallet_transactions', owner],
    queryFn: async ({ signal }): Promise<Transaction[]> => {
      if (!owner) return [];
      const { data, error } = await supabase
        .from('budget_transactions')
        .select('*')
        .eq('user_id', owner)
        .order('transaction_date', { ascending: false })
        .abortSignal(signal);
      if (error) throw new Error(error.message);
      return data as Transaction[];
    },
    enabled: !!owner,
  });

  const goalsQuery = useQuery({
    queryKey: ['wallet_goals', owner],
    queryFn: async ({ signal }): Promise<BudgetGoal[]> => {
      if (!owner) return [];
      const { data, error } = await supabase.from('budget_goals').select('*').eq('user_id', owner).abortSignal(signal);
      if (error) throw new Error(error.message);
      return data as BudgetGoal[];
    },
    enabled: !!owner,
  });

  const billsQuery = useQuery({
    queryKey: ['wallet_bills', owner],
    queryFn: async ({ signal }): Promise<BudgetBill[]> => {
      if (!owner) return [];
      const { data, error } = await supabase.from('budget_bills').select('*').eq('user_id', owner).abortSignal(signal);
      if (error) throw new Error(error.message);
      return data as BudgetBill[];
    },
    enabled: !!owner,
  });

  return {
    transactions: transactionsQuery.data || [],
    goals: goalsQuery.data || [],
    bills: billsQuery.data || [],
    isLoading: transactionsQuery.isLoading || goalsQuery.isLoading || billsQuery.isLoading,
  };
}
