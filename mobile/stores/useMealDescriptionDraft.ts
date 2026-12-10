import { create } from 'zustand';
import type { MealDescriptionDraft } from '@/lib/meals/descriptionParser';

type Draft = { owner: string; value: MealDescriptionDraft };

export const useMealDescriptionDraft = create<{
  draft: Draft | null;
  stage: (draft: Draft) => void;
  clear: () => void;
}>((set) => ({
  draft: null,
  stage: (draft) => set({ draft }),
  clear: () => set({ draft: null }),
}));
