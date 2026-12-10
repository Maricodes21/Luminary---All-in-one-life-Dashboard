import { accountStorage } from '@/lib/accountStorage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  buildGuidedWorkoutSteps,
  secondsRemaining,
  type GuidedWorkoutStep,
} from '@/lib/guidedWorkout';
import type { WorkoutCategory, WorkoutSession } from '@/lib/workoutPlanning';

export type ActiveGuidedWorkout = {
  id: string;
  planId?: string;
  session: WorkoutSession;
  category: WorkoutCategory;
  steps: GuidedWorkoutStep[];
  currentStepIndex: number;
  currentSet: number;
  pendingNextSet?: number;
  status: 'active' | 'finished';
  isPaused: boolean;
  remainingSeconds: number;
  stepEndsAt: number | null;
  activeSeconds: number;
  activeSince: number | null;
  startedAt: string;
  finishedAt?: string;
  loggedAt?: string;
  skippedStepIds: string[];
  completedExerciseStepIds?: string[];
};

type GuidedWorkoutState = {
  active: ActiveGuidedWorkout | null;
  startWorkout: (input: {
    planId?: string;
    session: WorkoutSession;
    category: WorkoutCategory;
  }) => void;
  pauseWorkout: () => void;
  resumeWorkout: () => void;
  nextStep: (skipped?: boolean) => void;
  finishWorkout: () => void;
  previousStep: () => void;
  markLogged: () => void;
  clearWorkout: () => void;
};

export const useGuidedWorkoutStore = create<GuidedWorkoutState>()(
  persist(
    (set) => ({
      active: null,
      startWorkout: ({ planId, session, category }) =>
        set({ active: createActiveWorkout(planId, session, category) }),
      pauseWorkout: () =>
        set((state) => {
          if (!state.active || state.active.isPaused || state.active.status !== 'active')
            return state;
          const activeSeconds =
            (state.active.activeSeconds ?? 0) + elapsedSince(state.active.activeSince ?? null);
          return {
            active: {
              ...state.active,
              isPaused: true,
              remainingSeconds: secondsRemaining(
                state.active.stepEndsAt,
                state.active.remainingSeconds,
              ),
              stepEndsAt: null,
              activeSeconds,
              activeSince: null,
            },
          };
        }),
      resumeWorkout: () =>
        set((state) => {
          if (!state.active || !state.active.isPaused || state.active.status !== 'active')
            return state;
          const current = state.active.steps[state.active.currentStepIndex];
          return {
            active: {
              ...state.active,
              isPaused: false,
              stepEndsAt:
                current?.mode === 'timer'
                  ? Date.now() + state.active.remainingSeconds * 1000
                  : null,
              activeSince: Date.now(),
            },
          };
        }),
      nextStep: (skipped = false) => set((state) => moveStep(state, 1, skipped)),
      finishWorkout: () => set((state) => finishActiveWorkout(state)),
      previousStep: () => set((state) => moveStep(state, -1, false)),
      markLogged: () =>
        set((state) =>
          state.active
            ? { active: { ...state.active, loggedAt: new Date().toISOString() } }
            : state,
        ),
      clearWorkout: () => set({ active: null }),
    }),
    { name: 'luminary.guided-workout.v1', skipHydration: true, storage: createJSONStorage(() => accountStorage) },
  ),
);

function createActiveWorkout(
  planId: string | undefined,
  session: WorkoutSession,
  category: WorkoutCategory,
): ActiveGuidedWorkout {
  const steps = buildGuidedWorkoutSteps(session);
  const first = steps[0];
  const remainingSeconds = first?.durationSeconds ?? 0;
  return {
    id: `guided_${session.id}_${Date.now()}`,
    ...(planId ? { planId } : {}),
    session,
    category,
    steps,
    currentStepIndex: 0,
    currentSet: 1,
    status: 'active',
    isPaused: false,
    remainingSeconds,
    stepEndsAt: first?.mode === 'timer' ? Date.now() + remainingSeconds * 1000 : null,
    activeSeconds: 0,
    activeSince: Date.now(),
    startedAt: new Date().toISOString(),
    skippedStepIds: [],
    completedExerciseStepIds: [],
  };
}

function moveStep(
  state: GuidedWorkoutState,
  direction: 1 | -1,
  skipped: boolean,
): Partial<GuidedWorkoutState> {
  const active = state.active;
  if (!active || active.status !== 'active') return state;
  const currentStep = active.steps[active.currentStepIndex];
  const totalSets = currentStep?.kind === 'exercise' ? Math.max(1, currentStep.totalSets ?? 1) : 1;
  const currentSet = active.currentSet ?? 1;
  if (!skipped && currentStep?.kind === 'exercise' && direction === 1 && currentSet < totalSets) {
    const rest = active.steps[active.currentStepIndex + 1];
    if (rest?.kind === 'rest') {
      const remainingSeconds = rest.durationSeconds ?? 30;
      return {
        active: {
          ...active,
          currentStepIndex: active.currentStepIndex + 1,
          pendingNextSet: currentSet + 1,
          isPaused: false,
          remainingSeconds,
          stepEndsAt: Date.now() + remainingSeconds * 1000,
        },
      };
    }
    const remainingSeconds = currentStep.durationSeconds ?? 0;
    return {
      active: {
        ...active,
        currentSet: currentSet + 1,
        isPaused: false,
        remainingSeconds,
        stepEndsAt: currentStep.mode === 'timer' ? Date.now() + remainingSeconds * 1000 : null,
      },
    };
  }
  if (currentStep?.kind === 'rest' && direction === 1 && active.pendingNextSet) {
    const exercise = active.steps[active.currentStepIndex - 1];
    const remainingSeconds = exercise?.durationSeconds ?? 0;
    return {
      active: {
        ...active,
        currentStepIndex: active.currentStepIndex - 1,
        currentSet: active.pendingNextSet,
        pendingNextSet: undefined,
        isPaused: false,
        remainingSeconds,
        stepEndsAt: exercise?.mode === 'timer' ? Date.now() + remainingSeconds * 1000 : null,
      },
    };
  }
  if (currentStep?.kind === 'exercise' && direction === -1 && currentSet > 1) {
    const remainingSeconds = currentStep.durationSeconds ?? 0;
    return {
      active: {
        ...active,
        currentSet: currentSet - 1,
        isPaused: false,
        remainingSeconds,
        stepEndsAt: currentStep.mode === 'timer' ? Date.now() + remainingSeconds * 1000 : null,
      },
    };
  }
  const nextIndex = active.currentStepIndex + direction;
  const completedExerciseStepIds =
    direction === 1 && !skipped && currentStep?.kind === 'exercise'
      ? Array.from(new Set([...(active.completedExerciseStepIds ?? []), currentStep.id]))
      : active.completedExerciseStepIds;
  const skippedStepIds = skipped
    ? [
        ...new Set(
          [...active.skippedStepIds, active.steps[active.currentStepIndex]?.id].filter(
            (id): id is string => !!id,
          ),
        ),
      ]
    : active.skippedStepIds;
  const activeSeconds = (active.activeSeconds ?? 0) + elapsedSince(active.activeSince ?? null);
  if (nextIndex >= active.steps.length) {
    return {
      active: {
        ...active,
        status: 'finished',
        currentStepIndex: active.steps.length,
        currentSet: 1,
        isPaused: false,
        remainingSeconds: 0,
        stepEndsAt: null,
        activeSeconds,
        activeSince: null,
        finishedAt: new Date().toISOString(),
        skippedStepIds,
        completedExerciseStepIds,
      },
    };
  }
  const boundedIndex = Math.max(0, nextIndex);
  const next = active.steps[boundedIndex];
  const remainingSeconds = next?.durationSeconds ?? 0;
  return {
    active: {
      ...active,
      currentStepIndex: boundedIndex,
      currentSet:
        direction === -1 && next?.kind === 'exercise' ? Math.max(1, next.totalSets ?? 1) : 1,
      pendingNextSet: undefined,
      isPaused: false,
      remainingSeconds,
      stepEndsAt: next?.mode === 'timer' ? Date.now() + remainingSeconds * 1000 : null,
      activeSeconds,
      activeSince: Date.now(),
      skippedStepIds,
      completedExerciseStepIds,
    },
  };
}

function elapsedSince(value: number | null) {
  return value == null ? 0 : Math.max(0, Math.floor((Date.now() - value) / 1000));
}

function finishActiveWorkout(state: GuidedWorkoutState): Partial<GuidedWorkoutState> {
  if (!state.active || state.active.status !== 'active') return state;
  const active = state.active;
  const currentStep = active.steps[active.currentStepIndex];
  if (currentStep?.kind !== 'exercise' ||
      active.currentSet !== (currentStep.totalSets ?? 1) ||
      active.steps.slice(active.currentStepIndex + 1).some((step) => step.kind === 'exercise')) {
    return state;
  }
  const activeSeconds = (active.activeSeconds ?? 0) + elapsedSince(active.activeSince ?? null);
  return {
    active: {
      ...active,
      status: 'finished',
      currentStepIndex: state.active.steps.length,
      currentSet: 1,
      pendingNextSet: undefined,
      isPaused: false,
      remainingSeconds: 0,
      stepEndsAt: null,
      activeSeconds,
      activeSince: null,
      finishedAt: new Date().toISOString(),
      completedExerciseStepIds: Array.from(new Set([
        ...(active.completedExerciseStepIds ?? []),
        currentStep.id,
      ])),
    },
  };
}
