import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { accountStorage } from '@/lib/accountStorage';
import { goalPlanOn, shiftDay, weekStart, type Goal, type GoalPlan } from '@/lib/growth';
import { localDateKey } from '@/lib/meals/dates';
import { makeUuid } from '@/lib/meals/state';

type GrowthState = {
  goals: Goal[];
  seed: (titles: readonly string[]) => void;
  add: (plan: Omit<GoalPlan, 'from' | 'paused'>) => void;
  revise: (id: string, plan: Omit<GoalPlan, 'from'>) => void;
  checkToday: (id: string, checked: boolean) => void;
};

const today = () => localDateKey(new Date());

export const useGrowthStore = create<GrowthState>()(persist((set) => ({
  goals: [],
  seed: (titles) => set((state) => {
    const names = new Set(state.goals.flatMap((goal) => goal.plans.map((plan) => plan.title.toLowerCase())));
    const additions = [];
    for (const rawTitle of titles) {
      if (typeof rawTitle !== 'string') continue;
      const title = rawTitle.trim();
      if (!title || names.has(title.toLowerCase())) continue;
      names.add(title.toLowerCase());
      additions.push({ id: makeUuid(), plans: [{ title, action: '', target: 3, source: 'manual' as const, from: today() }], checked: [] });
    }
    return additions.length ? { goals: [...state.goals, ...additions] } : state;
  }),
  add: (plan) => set(({ goals }) => ({
    goals: [...goals, { id: makeUuid(), plans: [{ ...plan, from: today() }], checked: [] }],
  })),
  revise: (id, plan) => set(({ goals }) => ({
    goals: goals.map((goal) => {
      if (goal.id !== id) return goal;
      const day = today();
      const active = goalPlanOn(goal, day);
      // Choosing the first action takes effect today. Later edits preserve this week's report.
      const from = active && !active.action && !active.paused && plan.action && !plan.paused
        ? day : localDateKey(shiftDay(weekStart(new Date()), 7));
      return { ...goal, plans: [...goal.plans.filter((item) => item.from < from), { ...plan, from }] };
    }),
  })),
  checkToday: (id, checked) => set(({ goals }) => ({
    goals: goals.map((goal) => {
      if (goal.id !== id) return goal;
      const day = today();
      const plan = goalPlanOn(goal, day);
      if (!plan || plan.paused || !plan.action || plan.source !== 'manual') return goal;
      return { ...goal, checked: checked ? [...new Set([...goal.checked, day])] : goal.checked.filter((date) => date !== day) };
    }),
  })),
}), {
  name: 'luminary.growth.v1',
  skipHydration: true,
  storage: createJSONStorage(() => accountStorage),
  partialize: ({ goals }) => ({ goals }),
}));
