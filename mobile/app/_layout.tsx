/**
 * Root layout — providers, fonts, splash control, auth gate.
 *
 * Auth routing logic:
 *   no session              → /onboarding/welcome
 *   session + incomplete    → last persisted onboarding step
 *   session + complete      → /(tabs)
 *
 * The gate runs once hydration is complete (supabase session restored from
 * AsyncStorage + profile fetched). Until then the splash screen stays visible.
 */
import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { palette } from '@luminary/design-system';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useMealsBootstrap } from '@/hooks/useMealsBootstrap';
import { useMealsStore } from '@/stores/useMealsStore';
import { clearMealPhotoCache } from '@/lib/meals/photos';
import { loadCachedOnboardingStatus, saveCachedOnboardingStatus } from '@/lib/authProfileCache';
import { resolveProfileRestore, routeForAuthState } from '@/lib/authRouting';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { usePersonalizationStore } from '@/stores/usePersonalizationStore';
import { loadPersistedReflections } from '@/lib/personalizationPersistence';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { PwaBootstrap } from '@/components/web/PwaBootstrap';
import type { StoreApi } from 'zustand';
import { switchAccountStorage } from '@/lib/accountStorage';
import { useProductionStore } from '@/stores/useProductionStore';
import { useRitualStore } from '@/stores/useRitualStore';
import { useGuidedWorkoutStore } from '@/stores/useGuidedWorkoutStore';
import { useDecisionStore } from '@/stores/useDecisionStore';
import { useDailySignalsStore } from '@/stores/useDailySignalsStore';
import { useSignalStore } from '@/stores/useSignalStore';
import { useCameraReviewStore } from '@/stores/useCameraReviewStore';
import { useMealDescriptionDraft } from '@/stores/useMealDescriptionDraft';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useTrackerReminders } from '@/hooks/useTrackerReminders';
import { useTrackerPreferenceSync } from '@/hooks/useTrackerPreferenceSync';
import { useGrowthStore } from '@/stores/useGrowthStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    },
  },
});

function privateStore<State>(store: StoreApi<State> & { persist: { rehydrate: () => void | Promise<void> } }) {
  return {
    reset: () => store.setState(store.getInitialState(), true),
    hydrate: () => store.persist.rehydrate(),
  };
}

const privateStores = [
  privateStore(useProductionStore),
  privateStore(useOnboardingStore),
  privateStore(useRitualStore),
  privateStore(useGuidedWorkoutStore),
  privateStore(useDecisionStore),
  privateStore(useDailySignalsStore),
  privateStore(useSignalStore),
  privateStore(usePersonalizationStore),
  privateStore(useGrowthStore),
  privateStore(useTrackerPreferences),
];

export default function RootLayout() {
  const [fontWaitExpired, setFontWaitExpired] = useState(false);
  const [fontsLoaded, fontError] = useFonts({
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const {
    session,
    onboardingStatus,
    authResolving,
    beginSessionResolution,
    setAuthSnapshot,
    setHydrated,
    hydrated,
  } = useAuthStore();
  const onboardingStoreHydrated = useOnboardingStore((state) => state.hasHydrated);
  const onboardingResumeStep = useOnboardingStore((state) => state.currentStep);
  const router = useRouter();
  const segments = useSegments();
  useMealsBootstrap();
  useTrackerReminders(session?.user.id ?? null, authResolving || !hydrated);
  useTrackerPreferenceSync(authResolving ? null : session?.user.id ?? null);
  useOfflineSync(authResolving ? null : session?.user.id ?? null);

  useEffect(() => {
    const timeout = setTimeout(() => setFontWaitExpired(true), 3000);
    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (fontError) {
      console.warn('[fonts] Falling back to system fonts', fontError);
    }
  }, [fontError]);

  const appReady = fontsLoaded || !!fontError || fontWaitExpired;

  // Subscribe to Supabase auth state and mirror into the store.
  useEffect(() => {
    let cancelled = false;
    let resolutionVersion = 0;
    const hydrationTimeout = setTimeout(() => {
      if (!cancelled) {
        console.warn('[auth] Session restore timed out; continuing without a restored session.');
        const current = useAuthStore.getState();
        if (current.authResolving) setAuthSnapshot(current.session, 'unknown', current.displayName);
        setHydrated(true);
      }
    }, 5000);

    async function syncSessionProfile(
      nextSession: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session'],
    ) {
      if (cancelled) return;
      const current = useAuthStore.getState();
      const nextOwner = nextSession?.user.id ?? null;
      const previousOwner = current.session?.user.id ?? null;
      if (nextOwner && nextOwner === previousOwner && !current.authResolving &&
          current.onboardingStatus !== 'unknown') {
        current.setSession(nextSession);
        return;
      }
      const currentResolution = ++resolutionVersion;
      beginSessionResolution(nextSession);
      if (nextOwner !== previousOwner) {
        void queryClient.cancelQueries();
        queryClient.clear();
        useMealsStore.getState().setActiveUser(null);
        useCameraReviewStore.getState().clear();
        useMealDescriptionDraft.getState().clear();
        void clearMealPhotoCache().catch(() => {});
      }
      await switchAccountStorage(nextOwner, privateStores);
      if (cancelled || currentResolution !== resolutionVersion) return;
      useOnboardingStore.getState().setHasHydrated(true);
      useRitualStore.getState().setHasHydrated(true);

      if (!nextSession?.user) {
        setAuthSnapshot(null, 'incomplete', null);
        return;
      }

      const cachedStatus = await loadCachedOnboardingStatus(nextSession.user.id).catch(() => null);

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('onboarding_complete, display_name, goals')
        .eq('user_id', nextSession.user.id)
        .maybeSingle();

      if (error) {
        console.warn('[auth] Profile restore failed', error.message);
      }

      if (!cancelled && currentResolution === resolutionVersion) {
        const restoredStatus = resolveProfileRestore({
          remoteComplete:
            typeof profile?.onboarding_complete === 'boolean' ? profile.onboarding_complete : null,
          profileError: !!error,
          cachedStatus,
        });
        useMealsStore.getState().setActiveUser(nextSession.user.id);
        if (restoredStatus === 'complete') {
          useGrowthStore.getState().seed(profile?.goals ?? useOnboardingStore.getState().goals);
        }
        void loadPersistedReflections(nextSession.user.id)
          .then((reflections) => {
            if (!cancelled && currentResolution === resolutionVersion) {
              usePersonalizationStore.getState().hydrateReflections(reflections);
            }
          })
          .catch((reflectionError) =>
            console.warn('[personalization] Reflection restore failed', reflectionError),
          );
        // A cleared Identity should stay blank after reopening, even if a sign-up name remains in metadata.
        setAuthSnapshot(nextSession, restoredStatus, profile ? profile.display_name ?? '' : null);
        if (restoredStatus !== 'unknown') {
          void saveCachedOnboardingStatus(nextSession.user.id, restoredStatus).catch(() => {});
        }
      }
    }

    // Restore session from AsyncStorage on first load.
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        await syncSessionProfile(data.session ?? null);
      })
      .catch((error) => {
        console.warn('[auth] Session restore failed', error);
        setAuthSnapshot(null, 'unknown', null);
      })
      .finally(() => {
        if (!cancelled) {
          clearTimeout(hydrationTimeout);
          setHydrated(true);
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void syncSessionProfile(nextSession);
    });

    return () => {
      cancelled = true;
      clearTimeout(hydrationTimeout);
      listener.subscription.unsubscribe();
    };
  }, [beginSessionResolution, setAuthSnapshot, setHydrated]);

  // Route guard — runs after hydration and font load.
  useEffect(() => {
    if (!hydrated || !appReady || !onboardingStoreHydrated || authResolving) return;

    SplashScreen.hideAsync().catch(() => {});

    const destination = routeForAuthState({
      hasSession: !!session,
      onboardingStatus,
      firstSegment: segments[0],
      resumeStep: onboardingResumeStep,
    });

    if (destination) router.replace(destination);
  }, [
    hydrated,
    appReady,
    onboardingStoreHydrated,
    authResolving,
    segments,
    router,
    session,
    onboardingStatus,
    onboardingResumeStep,
  ]);

  // Hold render until fonts + hydration are both done to avoid flash.
  if (!appReady || !hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.surface }}>
      <PwaBootstrap />
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: palette.surface },
            }}
          >
            <Stack.Protected guard={!authResolving && !!session && onboardingStatus === 'complete'}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="ritual"
              options={{ presentation: 'modal', animation: 'fade_from_bottom' }}
            />
            <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="personalization" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="music" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="habits" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="meals" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="tracker-preferences" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="savings" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="mood" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="reminders" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="history" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="tasks-notes" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="grocery-budget" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="health/workout" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="health/library" options={{ animation: 'slide_from_right' }} />
            </Stack.Protected>
            <Stack.Screen name="spotify-callback" options={{ animation: 'fade' }} />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="+not-found" />
          </Stack>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
