import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { accountStorage } from '@/lib/accountStorage';
import type { PreferenceKey, TrackerPreferences } from '@/lib/trackerPreferences';

type Pending = { [K in PreferenceKey]?: string };
type PreferencesState = {
  values: TrackerPreferences;
  pending: Pending;
  apply: (values: TrackerPreferences) => void;
  hydrateValues: (values: TrackerPreferences) => void;
  acknowledge: (key: PreferenceKey, revision: string) => void;
};

export const useTrackerPreferences = create<PreferencesState>()(persist((set) => ({
  values: {},
  pending: {},
  apply: (values) => set((state) => {
    const pending = { ...state.pending };
    for (const key of Object.keys(values) as PreferenceKey[]) {
      const prior = new Date(pending[key] ?? 0).getTime();
      pending[key] = new Date(Math.max(Date.now(), prior + 1)).toISOString();
    }
    return { values: { ...state.values, ...values }, pending };
  }),
  hydrateValues: (values) => set((state) => ({
    values: {
      ...state.values,
      ...Object.fromEntries(Object.entries(values).filter(([key]) => !state.pending[key as PreferenceKey])),
    },
  })),
  acknowledge: (key, revision) => set((state) => {
    if (state.pending[key] !== revision) return state;
    const pending = { ...state.pending };
    delete pending[key];
    return { pending };
  }),
}), {
  name: 'luminary.tracker-preferences.v1',
  skipHydration: true,
  storage: createJSONStorage(() => accountStorage),
  partialize: (state) => ({ values: state.values, pending: state.pending }),
}));
