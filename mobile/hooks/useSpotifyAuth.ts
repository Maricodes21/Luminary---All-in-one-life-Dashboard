/**
 * useSpotifyAuth — PKCE OAuth flow for Spotify.
 *
 * Uses expo-auth-session to handle the code challenge/verifier and the
 * system browser redirect. On success, exchanges the auth code for tokens
 * and persists them via lib/spotify.ts (expo-secure-store).
 *
 * Required env vars (mobile/.env):
 *   EXPO_PUBLIC_SPOTIFY_CLIENT_ID   — from Spotify Developer Dashboard
 *   EXPO_PUBLIC_SPOTIFY_REDIRECT_URI — e.g. luminary://spotify-auth
 *                                      Must be registered in the Dashboard.
 *
 * Required Spotify scopes:
 *   user-read-recently-played
 *
 * Usage:
 *   const { connect, disconnect, isConnected, isLoading, error } = useSpotifyAuth();
 */

import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRitualStore } from '@/stores/useRitualStore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isRunningInExpoGo } from 'expo';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect } from 'expo-router';
import { Platform } from 'react-native';
import { z } from 'zod';
import { saveTokens, loadTokens, clearTokens, onSpotifyConnection } from '@/lib/spotify';
import {
  createSpotifyPreviewConfig,
  startSpotifyPreviewSession,
  waitForSpotifyPreviewCode,
} from '@/lib/spotifyPreviewAuth';
import { supabase } from '@/lib/supabase';

// Required for expo-auth-session to handle the redirect on Android.
WebBrowser.maybeCompleteAuthSession();

const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';

const SCOPES = ['user-read-recently-played'];

const discovery: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.spotify.com/authorize',
  tokenEndpoint: SPOTIFY_TOKEN_URL,
};

const tokenExchangeSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number(),
});

export type SpotifyAuthState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'connected' }
  | { status: 'error'; message: string };

export function useSpotifyAuth() {
  const owner = useAuthStore((state) => state.user?.id);
  const connecting = useRef<string | undefined>(undefined);
  const queryClient = useQueryClient();
  const [restoredOwner, setRestoredOwner] = useState<string | undefined>(undefined);
  const [authState, setAuthState] = useState<SpotifyAuthState>({ status: 'idle' });
  const isExpoGoPreview = isRunningInExpoGo();

  const clientId = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? '';
  const webBasePath = process.env.EXPO_BASE_URL ?? '';
  const nativeRedirectUri =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? `${window.location.origin}${webBasePath}/spotify-callback${webBasePath ? '/' : ''}`
      : process.env.EXPO_PUBLIC_SPOTIFY_REDIRECT_URI ??
        AuthSession.makeRedirectUri({ scheme: 'luminary', path: 'spotify-callback' });
  const previewConfig = createSpotifyPreviewConfig(
    process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    process.env.EXPO_PUBLIC_SPOTIFY_PREVIEW_REDIRECT_URI,
  );

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId,
      scopes: SCOPES,
      usePKCE: true,
      redirectUri: nativeRedirectUri,
    },
    discovery,
  );

  useEffect(() => onSpotifyConnection((userId, connected) => {
    if (owner !== userId) return;
    setAuthState(connected ? { status: 'connected' } : { status: 'idle' });
    if (!connected) {
      queryClient.removeQueries({ queryKey: ['spotify-recap'] });
      useRitualStore.getState().clearRecap();
    }
  }), [owner, queryClient]);

  // Refresh when returning from another screen that can change the connection.
  useFocusEffect(useCallback(() => {
    let active = true;
    loadTokens(owner).then((tokens) => {
      if (active) setAuthState((previous) => previous.status === 'loading'
        ? previous
        : tokens ? { status: 'connected' } : previous.status === 'connected' ? { status: 'idle' } : previous);
    }).catch(() => {
      if (active) setAuthState({ status: 'error', message: 'Could not restore Spotify on this device. Please reconnect.' });
    }).finally(() => { if (active) setRestoredOwner(owner); });
    return () => { active = false; };
  }, [owner]));

  // Handle the redirect response from Spotify.
  useEffect(() => {
    const requestedBy = connecting.current;
    if (!response || !requestedBy || requestedBy !== owner) return;
    connecting.current = undefined;

    if (response.type === 'cancel' || response.type === 'dismiss') {
      setAuthState({ status: 'idle' });
      return;
    }

    if (response.type === 'error') {
      setAuthState({
        status: 'error',
        message: response.error?.message ?? 'Spotify declined the request.',
      });
      return;
    }

    if (response.type === 'success') {
      const { code } = response.params;
      const codeVerifier = request?.codeVerifier;

      if (!code || !codeVerifier) {
        setAuthState({ status: 'error', message: 'Missing auth code or PKCE verifier.' });
        return;
      }

      setAuthState({ status: 'loading' });
      exchangeCodeForTokens({ code, codeVerifier, clientId, redirectUri: nativeRedirectUri })
        .then(async (tokens) => {
          await saveTokens(tokens, requestedBy);
          setAuthState({ status: 'connected' });
        })
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : 'Token exchange failed.';
          setAuthState({ status: 'error', message });
        });
    }
  }, [response, request, clientId, nativeRedirectUri, owner]);

  const connect = useCallback(async () => {
    if (!owner) return;
    if (!clientId) {
      setAuthState({
        status: 'error',
        message: 'Spotify is not configured for this preview yet.',
      });
      return;
    }

    setAuthState({ status: 'loading' });
    try {
      if (isExpoGoPreview) {
        if (!previewConfig) {
          throw new Error('Spotify preview connection is not configured yet.');
        }

        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) {
          throw new Error('Please sign in to Luminary before connecting Spotify.');
        }

        const previewRequest = new AuthSession.AuthRequest({
          clientId,
          scopes: SCOPES,
          usePKCE: true,
          redirectUri: previewConfig.redirectUri,
          responseType: AuthSession.ResponseType.Code,
        });
        const authorizationUrl = await previewRequest.makeAuthUrlAsync(discovery);
        const codeVerifier = previewRequest.codeVerifier;
        if (!previewRequest.state || !codeVerifier) {
          throw new Error('Spotify could not prepare a secure connection. Please try again.');
        }

        await startSpotifyPreviewSession({
          endpoint: previewConfig.endpoint,
          accessToken,
          state: previewRequest.state,
        });

        const browserResult = await WebBrowser.openBrowserAsync(authorizationUrl);
        const code = await waitForSpotifyPreviewCode({
          endpoint: previewConfig.endpoint,
          accessToken,
          state: previewRequest.state,
          // Android reports "opened" immediately; iOS waits until the sheet closes.
          maxAttempts: browserResult.type === 'opened' ? 120 : 5,
        });

        const tokens = await exchangeCodeForTokens({
          code,
          codeVerifier,
          clientId,
          redirectUri: previewConfig.redirectUri,
        });
        await saveTokens(tokens, owner);
        setAuthState({ status: 'connected' });
        return;
      }

      connecting.current = owner;
      await promptAsync();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Spotify could not connect just now.';
      setAuthState({ status: 'error', message });
    }
  }, [promptAsync, clientId, isExpoGoPreview, previewConfig, owner]);

  const disconnect = useCallback(async () => {
    try { await clearTokens(); }
    catch { setAuthState({ status: 'error', message: 'Could not clear Spotify on this device.' }); return; }
    setAuthState({ status: 'idle' });
  }, []);

  return {
    connect,
    disconnect,
    restoring: !!owner && restoredOwner !== owner,
    isConnected: !!owner && restoredOwner === owner && authState.status === 'connected',
    isLoading: authState.status === 'loading',
    error: authState.status === 'error' ? authState.message : null,
    /** True once the active preview path has enough configuration to begin. */
    ready: isExpoGoPreview ? Boolean(clientId && previewConfig) : !!request,
  };
}

// ─── Token exchange ────────────────────────────────────────────────────────────

async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
  redirectUri: string;
}) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.clientId,
    code_verifier: params.codeVerifier,
  });

  const res = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error('Spotify could not complete sign-in. Please try again.');
  }

  const json = await res.json();
  const parsed = tokenExchangeSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error('Token exchange: unexpected response shape from Spotify.');
  }

  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token,
    expiresAt: Date.now() + parsed.data.expires_in * 1000,
  };
}
