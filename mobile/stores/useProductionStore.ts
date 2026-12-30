import type { WorkoutOccurrence } from '@/lib/workoutPlanEditing';
import { accountStorage } from '@/lib/accountStorage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { BodyProfile } from '@/lib/nutrition';
import { parseExpenseNotification } from '@/lib/expenseNotifications';
import { buildMealPlanWeek } from '@/lib/planning';
import { defaultReminders, type ReminderSettings } from '@/lib/trackerReminders';
import { billKey, setupBills, type BillPayment, type BudgetSetup, type IncomeReceipt, type MonthlyBill, type StarterHabit } from '@/lib/budgetLedger';
import type { GroceryAllowance, GroceryPrice } from '@/lib/groceryBudget';
import { buildMixedWorkoutPlan, type WorkoutFocus, type WorkoutSession } from '@/lib/workoutPlanning';
import { moveWorkoutToWeekday, replaceWorkoutSession } from '@/lib/workoutPlanEditing';
import { isHabitSkippedOn, localDateKey, previousLocalDate } from '@/lib/habits';

type SyncAction = 'create' | 'update' | 'delete';
type SyncEntity =
  | 'habit'
  | 'journal'
  | 'meal'
  | 'meal_plan'
  | 'workout'
  | 'workout_plan'
  | 'expense'
  | 'budget'
  | 'saving_goal'
  | 'expense_prompt'
  | 'profile_settings';

export type SyncQueueItem = {
  id: string;
  entity: SyncEntity;
  action: SyncAction;
  payload: unknown;
  createdAt: string;
};

export type Habit = {
  id: string;
  name: string;
  position: number;
  archivedAt?: string;
  completedOn: string[];
  category?: string;
  schedule?: HabitSchedule;
  activeFrom?: string;
  activeUntil?: string;
  replacesId?: string;
  skippedOn?: string[];
  /** Legacy persisted field. New writes use skippedOn. */
  pausedOn?: string[];
};

export type HabitSchedule = {
  days: number[];
  timeWindow: string;
  weeklyTarget: number;
};

export type LocalJournalEntry = {
  id: string;
  title: string;
  body: string;
  tags: string[];
  writtenAt: string;
  deletedAt?: string;
};

type JournalDraft = { body: string; prompt: string | null; tags: string[] };
const emptyJournalDraft: JournalDraft = { body: '', prompt: null, tags: [] };

export type MealLog = {
  id: string;
  name: string;
  mealDate: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  prep: string;
  source?: 'manual' | 'curated' | 'usda' | 'open_food_facts' | 'themealdb';
  providerId?: string;
  ingredients?: string[];
  allergens?: string[];
};

export type MealPlanDay = {
  id: string;
  day: string;
  breakfast: MealPlanSlot;
  lunch: MealPlanSlot;
  dinner: MealPlanSlot;
  snacks: MealPlanSlot[];
  prep: string;
};

export type MealPlanSlot = {
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  note: string;
  recipeId: string;
  imageUrl: string;
  ingredients: string[];
  prepTimeMinutes: number;
  difficulty: 'Easy' | 'Steady' | 'Prep';
  servings: number;
  substitutions?: string[];
  prepSteps?: string[];
};

export type WorkoutPlan = {
  dayEdits?: Record<string, WorkoutOccurrence<WorkoutSession>>;
  id: string;
  weekOf: string;
  category: 'calisthenics' | 'cardio' | 'cycling' | 'gym' | 'yoga';
  level: 'beginner' | 'steady' | 'advanced';
  durationMinutes?: number;
  scheduledWeekdays?: number[];
  categories?: WorkoutPlan['category'][];
  weeklyFocus?: WorkoutFocus;
  days: string[];
  sessions?: WorkoutSession[];
  intensity?: 'lighter' | 'standard' | 'harder';
  adjustmentReason?: 'time' | 'energy' | 'recovery' | 'equipment';
  createdAt: string;
};

export type DailyWorkoutAdjustment = {
  planId: string;
  sessionId: string;
  durationMinutes: number;
  intensity: NonNullable<WorkoutPlan['intensity']>;
  reason: NonNullable<WorkoutPlan['adjustmentReason']>;
};

export type WorkoutPlanSetup = Pick<WorkoutPlan, 'category' | 'categories' | 'level'> & {
  durationMinutes: number;
  scheduledWeekdays: number[];
  weeklyFocus: WorkoutFocus;
};

export type LocalWorkoutLog = {
  id: string;
  workoutDate: string;
  workoutType: WorkoutPlan['category'];
  plannedSessionId?: string;
  title: string;
  durationMinutes: number;
  guidedWorkoutId?: string;
  notes?: string;
};

export type ProfileSettings = {
  displayName: string;
  toneProfile: 'gentle' | 'direct' | 'coach' | 'minimal';
  reminderHour: number;
  reminderMinute: number;
  privacyMode: boolean;
  metricUnits: boolean;
  aiPersonalization: boolean;
  aiJournalText: boolean;
  aiHealthContext: boolean;
  aiMoneyContext: boolean;
};

export type ExpenseCategory = 'Needs' | 'Wants' | 'Savings' | 'Emergencies';

export type Expense = {
  id: string;
  merchant: string;
  amount: number;
  category: ExpenseCategory;
  grocery?: boolean;
  transactionDate: string;
  note?: string;
  source: 'manual' | 'notification';
};

export type DailyTask = { id: string; title: string; dueDate: string | null; completedOn: string | null; reminderTime?: string | null };
export type QuickNote = { id: string; title: string; body: string; createdOn: string; updatedAt: string };

export type Budget = {
  id: string;
  category: ExpenseCategory;
  limit: number;
};

export type SavingGoal = {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  monthlyAmount?: number;
  accountType?: 'cash' | 'tax-free' | 'investments';
};

export type SavingContribution = {
  id: string; goalId: string; date: string; amountCents: number; asset: 'cash' | 'stocks' | 'etfs';
};

export type ExpensePrompt = {
  id: string;
  merchant: string;
  amount: number | null;
  sourceApp: string;
  receivedAt: string;
  rawTextPreview: string;
  confidence: number;
  status: 'pending' | 'logged' | 'dismissed';
};

type ProductionState = {
  profileSettings: ProfileSettings;
  bodyProfile: BodyProfile;
  habits: Habit[];
  journalEntries: LocalJournalEntry[];
  journalDraft: JournalDraft;
  meals: MealLog[];
  mealPlan: MealPlanDay[];
  workoutPlans: WorkoutPlan[];
  workoutLogs: LocalWorkoutLog[];
  workoutAdjustments: Record<string, DailyWorkoutAdjustment>;
  expenses: Expense[];
  budgets: Budget[];
  groceryAllowance: GroceryAllowance | null;
  groceryPrices: Record<string, GroceryPrice>;
  dailyTasks: DailyTask[];
  reminders: ReminderSettings;
  moodCheckins: { id: string; date: string; at: string; mood: string; detail: string }[];
  quickNotes: QuickNote[];
  monthlyIncome: number;
  incomeReceipts: IncomeReceipt[];
  monthlyBills: MonthlyBill[];
  billPayments: BillPayment[];
  monthlyBudget: number;
  savingGoals: SavingGoal[];
  savingContributions: SavingContribution[];
  expensePrompts: ExpensePrompt[];
  syncQueue: SyncQueueItem[];
  updateProfileSettings: (settings: Partial<ProfileSettings>) => void;
  addHabit: (name: string, options?: { category?: string; schedule?: HabitSchedule; activeFrom?: string }) => string;
  loadStarterHabits: (names: string[]) => void;
  updateHabit: (id: string, name: string) => void;
  updateHabitDetails: (id: string, details: Partial<Pick<Habit, 'name' | 'category' | 'schedule'>>) => void;
  archiveHabit: (id: string) => void;
  endHabit: (id: string, effectiveDate: string) => void;
  substituteHabit: (id: string, effectiveDate: string, replacement: { name: string; category?: string; schedule?: HabitSchedule }) => void;
  toggleHabitCompletion: (id: string, date: string) => void;
  toggleHabitSkip: (id: string, date: string) => void;
  toggleHabitPause: (id: string, date: string) => void;
  addJournalEntry: (body: string, title?: string, tags?: string[]) => void;
  updateJournalDraft: (draft: Partial<JournalDraft>) => void;
  clearJournalDraft: () => void;
  saveJournalDraft: () => void;
  deleteJournalEntry: (id: string) => void;
  updateBodyProfile: (profile: Partial<BodyProfile>) => void;
  addMeal: (meal: Omit<MealLog, 'id' | 'mealDate'> & { mealDate?: string }) => void;
  deleteMeal: (id: string) => void;
  generateMealPlan: () => void;
  deleteMealPlanDay: (id: string) => void;
  clearMealPlan: () => void;
  createWorkoutPlan: (setup: WorkoutPlanSetup) => void;
  createCustomWorkoutPlan: (input: { category: WorkoutPlan['category']; sessions: WorkoutSession[]; scheduledWeekdays: number[] }) => void;
  adjustWorkoutDay: (localDate: string, adjustment: DailyWorkoutAdjustment) => void;
  adjustWorkoutPlan: (
    id: string,
    updates: Pick<WorkoutPlan, 'durationMinutes' | 'intensity' | 'adjustmentReason'>,
  ) => void;
  moveWorkoutDay: (id: string, fromIndex: number, toIndex: number) => void;
  rescheduleWorkoutDay: (id: string, fromWeekday: number, toWeekday: number) => void;
  editWorkoutDate: (planId: string, date: string, edit: WorkoutOccurrence<WorkoutSession>) => void;
  replaceWorkoutDay: (id: string, index: number, session: WorkoutSession) => void;
  completeWorkout: (workout: Omit<LocalWorkoutLog, 'id' | 'workoutDate'> & { workoutDate?: string }) => void;
  addExpense: (expense: Omit<Expense, 'id' | 'transactionDate' | 'source'> & Partial<Pick<Expense, 'transactionDate' | 'source'>>) => void;
  addBudget: (category: ExpenseCategory, limit: number) => void;
  setGroceryAllowance: (allowance: GroceryAllowance | null) => void;
  setGroceryPrice: (id: string, price: GroceryPrice) => void;
  saveDailyTask: (task: Omit<DailyTask, 'id' | 'completedOn'>, taskId?: string) => void;
  toggleDailyTask: (taskId: string, day: string) => void;
  setReminders: (reminders: ReminderSettings) => void;
  saveMoodCheckin: (mood: string, detail: string, recordId?: string) => void;
  saveQuickNote: (note: Pick<QuickNote, 'title' | 'body'>, noteId?: string) => void;
  updateBudget: (category: ExpenseCategory, limit: number) => void;
  updateMonthlyPlan: (income: number, monthlyBudget: number) => void;
  applyStarterSetup: (habits: StarterHabit[], budget: BudgetSetup | undefined) => void;
  recordIncome: (descriptor: string, amountCents: number, date: string) => void;
  saveMonthlyBill: (bill: MonthlyBill) => void;
  toggleBillPayment: (bill: MonthlyBill, date: string, existingExpenseId?: string) => void;
  reviseSavingGoal: (goalId: string, changes: Pick<SavingGoal, 'name' | 'targetAmount' | 'monthlyAmount' | 'accountType'>) => void;
  addSavingGoal: (name: string, targetAmount: number) => void;
  contributeToSavingGoal: (id: string, amount: number, options?: { operationId?: string; asset?: SavingContribution['asset'] }) => void;
  addExpensePromptFromNotification: (sourceApp: string, rawText: string) => void;
  dismissExpensePrompt: (id: string) => void;
  logExpensePrompt: (id: string, category: ExpenseCategory) => void;
  clearSyncedItem: (id: string) => void;
};

const today = () => localDateKey(new Date());
const now = () => new Date().toISOString();
const id = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

function enqueue(entity: SyncEntity, action: SyncAction, payload: unknown): SyncQueueItem {
  return { id: id('sync'), entity, action, payload, createdAt: now() };
}

function moveArrayItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex < 0 || fromIndex >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(fromIndex, 1);
  if (item === undefined) return items;
  next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, item);
  return next;
}

export const useProductionStore = create<ProductionState>()(
  persist(
    (set, get) => ({
      profileSettings: {
        displayName: '',
        toneProfile: 'gentle',
        reminderHour: 21,
        reminderMinute: 0,
        privacyMode: true,
        metricUnits: true,
        aiPersonalization: false,
        aiJournalText: false,
        aiHealthContext: false,
        aiMoneyContext: false,
      },
      bodyProfile: {
        weightKg: 75,
        heightCm: 175,
        age: 28,
        sex: 'male',
        activityLevel: 'moderate',
        goal: 'maintain',
      },
      habits: [],
      journalEntries: [],
      journalDraft: emptyJournalDraft,
      meals: [],
      mealPlan: [],
      workoutPlans: [],
      workoutLogs: [],
      workoutAdjustments: {},
      expenses: [],
      monthlyIncome: 0,
      incomeReceipts: [],
      monthlyBills: [],
      billPayments: [],
      monthlyBudget: 0,
      budgets: [],
      groceryAllowance: null,
      groceryPrices: {},
      dailyTasks: [],
      reminders: defaultReminders,
      moodCheckins: [],
      quickNotes: [],
      savingGoals: [],
      savingContributions: [],
      expensePrompts: [],
      syncQueue: [],
      updateProfileSettings: (settings) =>
        set((state) => {
          const profileSettings = { ...state.profileSettings, ...settings };
          return {
            profileSettings,
            syncQueue: [...state.syncQueue, enqueue('profile_settings', 'update', profileSettings)],
          };
        }),
      loadStarterHabits: (names) => set((state) => {
        const defaults = new Set(['habit_water', 'habit_read', 'habit_reset']);
        const edited = new Set(state.syncQueue.filter((item) => item.entity === 'habit')
          .map((item) => (item.payload as { id?: string } | undefined)?.id));
        const habits = state.habits.filter((habit) => !defaults.has(habit.id) || edited.has(habit.id) || habit.completedOn.length || habit.skippedOn?.length);
        const current = new Set(habits.map((habit) => habit.name.trim().toLowerCase()));
        for (const name of names) {
          if (current.has(name.toLowerCase())) continue;
          current.add(name.toLowerCase());
          habits.push({ id: id('habit'), name, position: habits.length, completedOn: [], skippedOn: [], activeFrom: today() });
        }
        return { habits };
      }),
      addHabit: (name, options = {}) => {
        const habitId = id('habit');
        set((state) => {
          const habit = {
            id: habitId,
            name: name.trim(),
            position: state.habits.length,
            completedOn: [],
            skippedOn: [],
            category: options.category,
            activeFrom: options.activeFrom ?? today(),
            schedule: options.schedule ?? { days: [0, 1, 2, 3, 4, 5, 6], timeWindow: 'anytime' as const, weeklyTarget: 5 },
          };
          return { habits: [...state.habits, habit], syncQueue: [...state.syncQueue, enqueue('habit', 'create', habit)] };
        });
        return habitId;
      },
      updateHabit: (habitId, name) =>
        set((state) => ({
          habits: state.habits.map((habit) => (habit.id === habitId ? { ...habit, name: name.trim() } : habit)),
          syncQueue: [...state.syncQueue, enqueue('habit', 'update', { id: habitId, name })],
        })),
      updateHabitDetails: (habitId, details) =>
        set((state) => ({
          habits: state.habits.map((habit) => (habit.id === habitId ? { ...habit, ...details, name: details.name?.trim() ?? habit.name } : habit)),
          syncQueue: [...state.syncQueue, enqueue('habit', 'update', { id: habitId, ...details })],
        })),
      archiveHabit: (habitId) =>
        set((state) => ({
          habits: state.habits.map((habit) => (habit.id === habitId ? { ...habit, activeUntil: today() } : habit)),
          syncQueue: [...state.syncQueue, enqueue('habit', 'update', { id: habitId, activeUntil: today() })],
        })),
      endHabit: (habitId, effectiveDate) =>
        set((state) => {
          const activeUntil = previousLocalDate(effectiveDate);
          const habit = state.habits.find((item) => item.id === habitId);
          if (!habit || (habit.activeUntil && habit.activeUntil <= activeUntil)) return state;
          return {
            habits: state.habits.map((habit) => (habit.id === habitId ? { ...habit, activeUntil } : habit)),
            syncQueue: [...state.syncQueue, enqueue('habit', 'update', { id: habitId, activeUntil })],
          };
        }),
      substituteHabit: (habitId, effectiveDate, replacement) =>
        set((state) => {
          const activeUntil = previousLocalDate(effectiveDate);
          const previous = state.habits.find((habit) => habit.id === habitId);
          if (!previous) return state;
          const habit: Habit = {
            id: id('habit'),
            name: replacement.name.trim(),
            position: previous.position,
            completedOn: [],
            skippedOn: [],
            category: replacement.category ?? previous.category,
            schedule: replacement.schedule ?? previous.schedule,
            activeFrom: effectiveDate,
            replacesId: habitId,
          };
          return {
            habits: [...state.habits.map((item) => (item.id === habitId ? { ...item, activeUntil } : item)), habit],
            syncQueue: [
              ...state.syncQueue,
              enqueue('habit', 'update', { id: habitId, activeUntil }),
              enqueue('habit', 'create', habit),
            ],
          };
        }),
      toggleHabitCompletion: (habitId, date) =>
        set((state) => {
          if (date > today()) return state;
          return {
            habits: state.habits.map((habit) => {
              if (habit.id !== habitId) return habit;
              const completedOn = habit.completedOn.includes(date)
                ? habit.completedOn.filter((value) => value !== date)
                : [...habit.completedOn, date];
              return {
                ...habit,
                completedOn,
                skippedOn: habit.skippedOn?.filter((value) => value !== date),
                pausedOn: habit.pausedOn?.filter((value) => value !== date),
              };
            }),
            syncQueue: [...state.syncQueue, enqueue('habit', 'update', { id: habitId, completedOn: date })],
          };
        }),
      toggleHabitSkip: (habitId, date) =>
        set((state) => ({
          habits: state.habits.map((habit) => {
            if (habit.id !== habitId) return habit;
            const skippedOn = habit.skippedOn ?? [];
            return {
              ...habit,
              completedOn: habit.completedOn.filter((value) => value !== date),
              skippedOn: isHabitSkippedOn(habit, date) ? skippedOn.filter((value) => value !== date) : [...skippedOn, date],
              pausedOn: habit.pausedOn?.filter((value) => value !== date),
            };
          }),
          syncQueue: [...state.syncQueue, enqueue('habit', 'update', { id: habitId, skippedOn: date })],
        })),
      toggleHabitPause: (habitId, date) => get().toggleHabitSkip(habitId, date),
      addJournalEntry: (body, title = '', tags = []) =>
        set((state) => {
          const entry = { id: id('journal'), title, body, tags, writtenAt: now() };
          return {
            journalEntries: [entry, ...state.journalEntries],
            syncQueue: [...state.syncQueue, enqueue('journal', 'create', entry)],
          };
        }),
      deleteJournalEntry: (entryId) =>
        set((state) => ({
          journalEntries: state.journalEntries.map((entry) =>
            entry.id === entryId ? { ...entry, deletedAt: now() } : entry,
          ),
          syncQueue: [...state.syncQueue, enqueue('journal', 'delete', { id: entryId })],
        })),
      updateJournalDraft: (draft) =>
        set((state) => ({ journalDraft: { ...state.journalDraft, ...draft } })),
      clearJournalDraft: () => set({ journalDraft: emptyJournalDraft }),
      saveJournalDraft: () =>
        set((state) => {
          const { body, prompt, tags } = state.journalDraft;
          if (!body.trim()) return state;
          const entry = {
            id: id('journal'), title: prompt ?? '', body: body.trim(), tags, writtenAt: now(),
          };
          return {
            journalEntries: [entry, ...state.journalEntries],
            journalDraft: emptyJournalDraft,
            syncQueue: [...state.syncQueue, enqueue('journal', 'create', entry)],
          };
        }),
      updateBodyProfile: (profile) => set((state) => ({ bodyProfile: { ...state.bodyProfile, ...profile } })),
      addMeal: (meal) =>
        set((state) => {
          const item = { ...meal, id: id('meal'), mealDate: meal.mealDate ?? today() };
          return { meals: [item, ...state.meals], syncQueue: [...state.syncQueue, enqueue('meal', 'create', item)] };
        }),
      deleteMeal: (mealId) =>
        set((state) => ({
          meals: state.meals.filter((meal) => meal.id !== mealId),
          syncQueue: [...state.syncQueue, enqueue('meal', 'delete', { id: mealId })],
        })),
      generateMealPlan: () =>
        set((state) => {
          const mealPlan = buildMealPlanWeek(state.bodyProfile.goal, today()).map((planDay, index) => {
            const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index];
            return {
              id: `plan_${day.toLowerCase()}`,
              day,
              ...planDay,
            };
          });
          return {
            mealPlan,
            syncQueue: [...state.syncQueue, enqueue('meal_plan', 'create', { weekOf: today(), days: mealPlan })],
          };
        }),
      deleteMealPlanDay: (planDayId) =>
        set((state) => ({
          mealPlan: state.mealPlan.filter((day) => day.id !== planDayId),
          syncQueue: [...state.syncQueue, enqueue('meal_plan', 'delete', { id: planDayId })],
        })),
      clearMealPlan: () =>
        set((state) => ({
          mealPlan: [],
          syncQueue: [...state.syncQueue, enqueue('meal_plan', 'delete', { weekOf: today(), ids: state.mealPlan.map((day) => day.id) })],
        })),
      createWorkoutPlan: ({ category, categories, level, durationMinutes, scheduledWeekdays, weeklyFocus }) =>
        set((state) => {
          const sessions = buildMixedWorkoutPlan({
            categories: categories ?? [category],
            level,
            durationMinutes,
            daysPerWeek: scheduledWeekdays.length,
            weeklyFocus,
            seed: today(),
          });
          if (!sessions.length || sessions.length !== scheduledWeekdays.length) return state;
          const plan = {
            id: id('workout'),
            categories: categories ?? [category],
            weekOf: today(),
            category,
            level,
            durationMinutes,
            scheduledWeekdays,
            weeklyFocus,
            days: sessions.map((session) => session.title),
            sessions,
            createdAt: now(),
          };
          return {
            workoutPlans: [plan, ...state.workoutPlans],
            syncQueue: [...state.syncQueue, enqueue('workout_plan', 'create', plan)],
          };
        }),
      createCustomWorkoutPlan: ({ category, sessions, scheduledWeekdays }) =>
        set((state) => {
          const selected = sessions.slice(0, scheduledWeekdays.length);
          if (!selected.length) return state;
          const plan: WorkoutPlan = { id: id('workout'), weekOf: today(), category, level: 'steady', durationMinutes: Math.round(selected.reduce((sum, session) => sum + session.durationMinutes, 0) / selected.length), scheduledWeekdays: scheduledWeekdays.slice(0, selected.length), weeklyFocus: 'momentum', days: selected.map((session) => session.title), sessions: selected, createdAt: now() };
          return { workoutPlans: [plan, ...state.workoutPlans], syncQueue: [...state.syncQueue, enqueue('workout_plan', 'create', plan)] };
        }),
      adjustWorkoutDay: (localDate, adjustment) =>
        set((state) => ({
          workoutAdjustments: { ...state.workoutAdjustments, [localDate]: adjustment },
          syncQueue: [
            ...state.syncQueue,
            enqueue('workout_plan', 'update', { localDate, ...adjustment, scope: 'day' }),
          ],
        })),
      adjustWorkoutPlan: (planId, updates) =>
        set((state) => ({
          workoutPlans: state.workoutPlans.map((plan) =>
            plan.id === planId
              ? {
                  ...plan,
                  ...updates,
                  sessions: plan.sessions?.map((session) => ({
                    ...session,
                    durationMinutes: updates.durationMinutes ?? session.durationMinutes,
                  })),
                }
              : plan,
          ),
          syncQueue: [
            ...state.syncQueue,
            enqueue('workout_plan', 'update', { id: planId, ...updates, scope: 'plan' }),
          ],
        })),
      moveWorkoutDay: (planId, fromIndex, toIndex) =>
        set((state) => ({
          workoutPlans: state.workoutPlans.map((plan) => {
            if (plan.id !== planId || fromIndex === toIndex) return plan;
            const days = moveArrayItem(plan.days, fromIndex, toIndex);
            const sessions = plan.sessions
              ? moveArrayItem(plan.sessions, fromIndex, toIndex)
              : plan.sessions;
            return { ...plan, days, sessions };
          }),
          syncQueue: [
            ...state.syncQueue,
            enqueue('workout_plan', 'update', { id: planId, fromIndex, toIndex, scope: 'order' }),
          ],
        })),
      rescheduleWorkoutDay: (planId, fromWeekday, toWeekday) =>
        set((state) => {
          const original = state.workoutPlans.find((plan) => plan.id === planId);
          if (!original) return state;
          const updated = moveWorkoutToWeekday(original, fromWeekday, toWeekday);
          if (updated === original) return state;
          return {
            workoutPlans: state.workoutPlans.map((plan) => plan.id === planId ? updated : plan),
            syncQueue: [
              ...state.syncQueue,
              enqueue('workout_plan', 'update', {
                id: planId,
                scheduledWeekdays: updated.scheduledWeekdays,
                sessions: updated.sessions,
                days: updated.days,
                scope: 'schedule',
              }),
            ],
          };
        }),
      editWorkoutDate: (planId, date, edit) =>
        set((state) => {
          const plan = state.workoutPlans[0];
          if (!plan || plan.id !== planId || date < plan.weekOf) return state;
          const index = plan.scheduledWeekdays?.indexOf(new Date(date + 'T12:00:00').getDay()) ?? -1;
          const sessionId = edit.status === 'removed' ? edit.sessionId : edit.session.id;
          if (plan.sessions?.[index]?.id !== sessionId || state.workoutLogs.some((log) =>
            log.workoutDate === date && log.plannedSessionId === sessionId)) return state;
          const dayEdits = { ...plan.dayEdits, [date]: edit };
          return {
            workoutPlans: [{ ...plan, dayEdits }, ...state.workoutPlans.slice(1)],
            syncQueue: [...state.syncQueue, enqueue('workout_plan', 'update', { id: planId, dayEdits, scope: 'date' })],
          };
        }),
      replaceWorkoutDay: (planId, index, session) =>
        set((state) => {
          const original = state.workoutPlans.find((plan) => plan.id === planId);
          if (!original) return state;
          const updated = replaceWorkoutSession(original, index, session);
          if (updated === original) return state;
          return {
            workoutPlans: state.workoutPlans.map((plan) => plan.id === planId ? updated : plan),
            syncQueue: [
              ...state.syncQueue,
              enqueue('workout_plan', 'update', {
                id: planId,
                index,
                session,
                sessions: updated.sessions,
                days: updated.days,
                scope: 'day-content',
              }),
            ],
          };
        }),
      completeWorkout: (workout) =>
        set((state) => {
          const workoutDate = workout.workoutDate ?? today();
          if (state.workoutLogs.some((log) =>
            (workout.guidedWorkoutId && log.guidedWorkoutId === workout.guidedWorkoutId) ||
            (workout.plannedSessionId && log.plannedSessionId === workout.plannedSessionId && log.workoutDate === workoutDate),
          )) return state;
          const item = {
            ...workout,
            id: id('workout_log'),
            workoutDate,
          };
          return {
            workoutLogs: [item, ...state.workoutLogs],
            syncQueue: [...state.syncQueue, enqueue('workout', 'create', item)],
          };
        }),
      addExpense: (expense) =>
        set((state) => {
          const item = {
            ...expense,
            id: id('expense'),
            transactionDate: expense.transactionDate ?? today(),
            source: expense.source ?? 'manual',
          };
          return {
            expenses: [item, ...state.expenses],
            syncQueue: [...state.syncQueue, enqueue('expense', 'create', item)],
          };
        }),
      setGroceryAllowance: (groceryAllowance) => set({ groceryAllowance }),
      setGroceryPrice: (id, price) => set((state) => ({ groceryPrices: { ...state.groceryPrices, [id]: price } })),
      saveDailyTask: (details, taskId) => set((state) => ({
        dailyTasks: taskId
          ? state.dailyTasks.map((task) => task.id === taskId ? { ...task, ...details } : task)
          : [{ ...details, id: id('task'), completedOn: null }, ...state.dailyTasks],
      })),
      toggleDailyTask: (taskId, day) => set((state) => ({
        dailyTasks: state.dailyTasks.map((task) => task.id === taskId
          ? { ...task, completedOn: task.completedOn ? null : day }
          : task),
      })),
      setReminders: (reminders) => set({ reminders }),
      saveMoodCheckin: (mood, detail, recordId) => set((state) => ({
        moodCheckins: recordId
          ? state.moodCheckins.map((item) => item.id === recordId ? { ...item, mood, detail } : item)
          : [{ id: id('mood'), date: today(), at: now(), mood, detail }, ...state.moodCheckins],
      })),
      saveQuickNote: (details, noteId) => set((state) => ({
        quickNotes: noteId
          ? state.quickNotes.map((note) => note.id === noteId ? { ...note, ...details, updatedAt: now() } : note)
          : [{ ...details, id: id('note'), createdOn: today(), updatedAt: now() }, ...state.quickNotes],
      })),
      applyStarterSetup: (habits, budget) => set((state) => ({
        habits: [...state.habits.filter((habit) => !['habit_water', 'habit_read', 'habit_reset'].includes(habit.id)), ...habits.filter((habit) => !state.habits.some((existing) => existing.id === habit.id))
          .map((habit, index): Habit => ({
            id: habit.id, name: habit.name, position: state.habits.length + index, completedOn: [],
            activeFrom: today(), pausedOn: [], schedule: { days: habit.days, timeWindow: habit.window === 'afternoon' ? 'day' : habit.window, weeklyTarget: habit.days.length },
          }))],
        monthlyIncome: budget?.incomeCents == null ? state.monthlyIncome : budget.incomeCents / 100,
        monthlyBills: [...state.monthlyBills, ...setupBills(budget).filter((item) => !state.monthlyBills.some((bill) => bill.id === item.id))],
        savingGoals: budget?.goal && !state.savingGoals.some((goal) => goal.id === budget.goal?.id)
          ? [...state.savingGoals, { id: budget.goal.id, name: budget.goal.name, currentAmount: 0,
            targetAmount: budget.goal.targetCents / 100, monthlyAmount: (budget.goal.monthlyCents ?? 0) / 100 }]
          : state.savingGoals,
      })),
      recordIncome: (name, amountCents, date) => set((state) => ({
        incomeReceipts: [...state.incomeReceipts, { id: id('income'), name, amountCents, date }],
      })),
      saveMonthlyBill: (bill) => set((state) => ({ monthlyBills: [...state.monthlyBills.filter((item) => item.id !== bill.id), bill] })),
      toggleBillPayment: (bill, date, existingExpenseId) => set((state) => {
        const key = billKey(bill.id, date.slice(0, 7));
        const found = state.billPayments.find((item) => item.key === key);
        if (found) return {
          billPayments: state.billPayments.filter((item) => item.key !== key),
          expenses: found.linkedExisting ? state.expenses : state.expenses.filter((expense) => expense.id !== found.expenseId),
        };
        const linked = existingExpenseId ? state.expenses.find((item) => item.id === existingExpenseId &&
          item.transactionDate.slice(0, 7) === date.slice(0, 7) &&
          !state.billPayments.some((payment) => payment.expenseId === item.id)) : undefined;
        const payment: Expense = { id: 'bill:' + key, merchant: bill.name, amount: bill.amountCents / 100,
          transactionDate: date, category: 'Needs', source: 'manual' };
        return {
          billPayments: [...state.billPayments, { key, expenseId: linked?.id ?? payment.id, linkedExisting: !!linked }],
          expenses: linked ? state.expenses : [payment, ...state.expenses],
        };
      }),
      reviseSavingGoal: (goalId, changes) => set((state) => ({
        savingGoals: state.savingGoals.map((goal) => goal.id === goalId ? { ...goal, ...changes } : goal),
      })),
      addBudget: (category, limit) =>
        set((state) => {
          const item = { id: id('budget'), category, limit };
          return { budgets: [...state.budgets, item], syncQueue: [...state.syncQueue, enqueue('budget', 'create', item)] };
        }),
      updateBudget: (category, limit) =>
        set((state) => {
          const existing = state.budgets.find((budget) => budget.category === category);
          const budgets = existing
            ? state.budgets.map((budget) => (budget.category === category ? { ...budget, limit } : budget))
            : [...state.budgets, { id: id('budget'), category, limit }];
          return { budgets, syncQueue: [...state.syncQueue, enqueue('budget', existing ? 'update' : 'create', { category, limit })] };
        }),
      updateMonthlyPlan: (monthlyIncome, monthlyBudget) =>
        set((state) => ({
          monthlyIncome,
          monthlyBudget,
          syncQueue: [...state.syncQueue, enqueue('budget', 'update', { monthlyIncome, monthlyBudget })],
        })),
      addSavingGoal: (name, targetAmount) =>
        set((state) => {
          const item = { id: id('goal'), name, targetAmount, currentAmount: 0 };
          return {
            savingGoals: [...state.savingGoals, item],
            syncQueue: [...state.syncQueue, enqueue('saving_goal', 'create', item)],
          };
        }),
      contributeToSavingGoal: (goalId, amount, options) =>
        set((state) => {
          const goal = state.savingGoals.find((item) => item.id === goalId);
          const contributionId = options?.operationId ?? id('contribution');
          const amountCents = Math.round(amount * 100);
          if (!goal || !Number.isFinite(amountCents) || amountCents <= 0 ||
            state.savingContributions.some((item) => item.id === contributionId)) return state;
          const date = today();
          const contribution: SavingContribution = { id: contributionId, goalId, date, amountCents, asset: options?.asset ?? 'cash' };
          const transfer: Expense = { id: contributionId, merchant: goal.name, amount: amountCents / 100,
            category: 'Savings', transactionDate: date, source: 'manual', note: 'Savings transfer' };
          return {
            savingGoals: state.savingGoals.map((item) => item.id === goalId
              ? { ...item, currentAmount: (Math.round(item.currentAmount * 100) + amountCents) / 100 } : item),
            savingContributions: [contribution, ...state.savingContributions],
            expenses: [transfer, ...state.expenses],
            syncQueue: [...state.syncQueue, enqueue('expense', 'create', transfer),
              enqueue('saving_goal', 'update', { id: goalId, contribution: amountCents / 100 })],
          };
        }),
      addExpensePromptFromNotification: (sourceApp, rawText) =>
        set((state) => {
          const parsed = parseExpenseNotification(rawText);
          const prompt = {
            id: id('prompt'),
            merchant: parsed.merchant,
            amount: parsed.amount,
            sourceApp,
            receivedAt: now(),
            rawTextPreview: rawText.slice(0, 140),
            confidence: parsed.confidence,
            status: 'pending' as const,
          };
          return {
            expensePrompts: [prompt, ...state.expensePrompts],
            syncQueue: [...state.syncQueue, enqueue('expense_prompt', 'create', prompt)],
          };
        }),
      dismissExpensePrompt: (promptId) =>
        set((state) => ({
          expensePrompts: state.expensePrompts.map((prompt) =>
            prompt.id === promptId ? { ...prompt, status: 'dismissed' } : prompt,
          ),
        })),
      logExpensePrompt: (promptId, category) => {
        const prompt = get().expensePrompts.find((item) => item.id === promptId);
        if (!prompt || !prompt.amount) return;
        get().addExpense({
          merchant: prompt.merchant,
          amount: prompt.amount,
          category,
          source: 'notification',
          transactionDate: prompt.receivedAt.slice(0, 10),
          note: `Suggested from ${prompt.sourceApp}`,
        });
        set((state) => ({
          expensePrompts: state.expensePrompts.map((item) =>
            item.id === promptId ? { ...item, status: 'logged' } : item,
          ),
        }));
      },
      clearSyncedItem: (syncId) =>
        set((state) => ({ syncQueue: state.syncQueue.filter((item) => item.id !== syncId) })),
    }),
    {
      name: 'luminary.production.store',
      skipHydration: true, storage: createJSONStorage(() => accountStorage),
      partialize: (state) => ({
        profileSettings: state.profileSettings,
        bodyProfile: state.bodyProfile,
        habits: state.habits,
        journalEntries: state.journalEntries,
        journalDraft: state.journalDraft,
        meals: state.meals,
        mealPlan: state.mealPlan,
        workoutPlans: state.workoutPlans,
        workoutLogs: state.workoutLogs,
        workoutAdjustments: state.workoutAdjustments,
        expenses: state.expenses,
        budgets: state.budgets,
        groceryAllowance: state.groceryAllowance,
        groceryPrices: state.groceryPrices,
        dailyTasks: state.dailyTasks,
        reminders: state.reminders,
        moodCheckins: state.moodCheckins,
        quickNotes: state.quickNotes,
        monthlyIncome: state.monthlyIncome,
        incomeReceipts: state.incomeReceipts,
        monthlyBills: state.monthlyBills,
        billPayments: state.billPayments,
        monthlyBudget: state.monthlyBudget,
        savingGoals: state.savingGoals,
        savingContributions: state.savingContributions,
        expensePrompts: state.expensePrompts,
        syncQueue: state.syncQueue,
      }),
    },
  ),
);
