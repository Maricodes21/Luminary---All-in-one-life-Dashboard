import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { preferenceSchemas, type PreferenceKey, type TrackerPreferences } from '@/lib/trackerPreferences';
import { useAuthStore } from '@/stores/useAuthStore';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';

export function useTrackerPreferenceSync(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let running = false;
    let initialized = false;
    const active = () => !stopped && useAuthStore.getState().user?.id === userId;
    async function flush() {
      if (!initialized || running || !active()) return;
      running = true;
      try {
        while (active()) {
          const { pending, values } = useTrackerPreferences.getState();
          const key = (Object.keys(pending) as PreferenceKey[])[0];
          if (!key) break;
          const revision = pending[key];
          const result = await supabase.rpc('save_tracker_preference', {
            pref_section: key, pref_settings: values[key], pref_revision: revision,
          });
          if (result.error || !revision) break;
          if (active()) useTrackerPreferences.getState().acknowledge(key, revision);
        }
      } finally {
        running = false;
      }
    }
    async function refresh() {
      try {
        const { data } = await supabase.from('tracker_preferences').select('section, settings').eq('user_id', userId);
        if (!active() || !data) return;
        const values: TrackerPreferences = {};
        for (const row of data) {
          if (row.section === 'work') {
            const parsed = preferenceSchemas.work.safeParse(row.settings);
            if (parsed.success) values.work = parsed.data;
          } else if (row.section === 'meals') {
            const parsed = preferenceSchemas.meals.safeParse(row.settings);
            if (parsed.success) values.meals = parsed.data;
          } else if (row.section === 'workouts') {
            const parsed = preferenceSchemas.workouts.safeParse(row.settings);
            if (parsed.success) values.workouts = parsed.data;
          }
        }
        useTrackerPreferences.getState().hydrateValues(values);
      } finally {
        initialized = true;
        await flush();
      }
    }
    const unsubscribe = useTrackerPreferences.subscribe((state, previous) => {
      if (state.pending !== previous.pending) void flush().catch(() => {});
    });
    const retry = () => { void flush().catch(() => {}); };
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') retry(); });
    const browser = Platform.OS === 'web' && typeof window !== 'undefined' ? window : null;
    browser?.addEventListener('online', retry);
    void refresh().catch(() => {});
    return () => {
      stopped = true;
      unsubscribe();
      listener.remove();
      browser?.removeEventListener('online', retry);
    };
  }, [userId]);
}
