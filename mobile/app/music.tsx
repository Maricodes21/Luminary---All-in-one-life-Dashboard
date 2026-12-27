import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { SpotifyDailyRecap, SpotifyRankingRow } from '@/components/spotify/SpotifyDailyRecap';
import { useProductionStore } from '@/stores/useProductionStore';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { useSpotifyAuth } from '@/hooks/useSpotifyAuth';
import { fetchRecap } from '@/lib/spotify';
import { getLocalDateKey, isSpotifyRecapEligible, LISTENING_TAGS, listeningTagLabels } from '@/lib/spotifyRecap';
import { useAuthStore } from '@/stores/useAuthStore';
import { useDailySignalsStore } from '@/stores/useDailySignalsStore';

const CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? '';

export default function MusicRecapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const date = getLocalDateKey(new Date());
  const owner = useAuthStore((state) => state.user?.id);
  const { isConnected, restoring, isLoading, connect, error: connectionError } = useSpotifyAuth();
  const mood = useProductionStore((s) => s.moodCheckins.find((item) => item.date === date));
  const moodRow = <QuickActionTile icon="heart" label={mood ? 'Your mood · ' + mood.mood : 'How do you feel?'}
    detail={mood ? 'Edit today’s mood' : 'Check in'} onPress={() => router.push({ pathname: '/mood', params: { id: mood?.id ?? '', from: 'music' } })} />;
  const [correcting, setCorrecting] = useState(false);
  const correctionButton = useRef<View>(null);
  const { data: recap, isFetching, error, refetch } = useQuery({
    queryKey: ['spotify-recap', date, owner],
    queryFn: () => fetchRecap(CLIENT_ID, date),
    enabled: Boolean(owner && isConnected),
    staleTime: 60 * 60 * 1000,
  });
  const correctedTag = useDailySignalsStore((s) => s.musicTagCorrections[date]);
  const setMusicTag = useDailySignalsStore((s) => s.setMusicTag);
  const earlyListening = recap ? `${recap.minutesListened} minutes · ${recap.trackCount} plays` : 'No plays recorded today';

  return (
    <View style={styles.root}>
      <View style={[styles.column, styles.topbar, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Go back">
          <Icon name="back" size={20} color={palette.onSurface} />
        </Pressable>
        <Text accessibilityRole="header" style={[type.headlineMd, styles.title]}>Mood & music</Text>
      </View>

      {restoring ? <ActivityIndicator accessibilityLabel="Checking Spotify connection" color={palette.primary} /> : !isConnected ? (
        <ScrollView contentContainerStyle={[styles.column, styles.content]}>
          {moodRow}
          <Card>
            <Text style={[type.titleLg, styles.title]}>Listening today</Text>
            <Text style={[type.bodyMd, styles.muted]}>Connect Spotify to see your plays and top artists.</Text>
            <Pressable disabled={isLoading} onPress={() => void connect()} style={styles.primary} accessibilityRole="button">
              <Text style={[type.labelMd, styles.onPrimary]}>{isLoading ? 'Connecting…' : 'Connect Spotify'}</Text>
            </Pressable>
            {connectionError && <Text accessibilityRole="alert" style={[type.bodyMd, styles.muted]}>{connectionError}</Text>}
          </Card>
        </ScrollView>
      ) : <ScrollView contentContainerStyle={[styles.column, styles.content, { paddingBottom: insets.bottom + spacing['2xl'] }]} showsVerticalScrollIndicator={false}>
        {moodRow}
        <Text style={[type.titleLg, styles.title]}>Listening today</Text>
        {isFetching && !recap ? <ActivityIndicator color={palette.primary} style={styles.loading} /> : null}
        {error ? (
          <Card>
            <Text style={[type.bodyMd, styles.muted]}>Your listening recap could not be loaded.</Text>
            <Pressable onPress={() => refetch()} style={styles.primary} accessibilityRole="button">
              <Text style={[type.labelMd, styles.onPrimary]}>Try again</Text>
            </Pressable>
          </Card>
        ) : null}
        {!isFetching && !error && !isSpotifyRecapEligible(recap) ? (
          <Card variant="recessed">
            <Text style={[type.titleLg, styles.title]}>{earlyListening}</Text>
            <Text style={[type.bodySm, styles.muted, styles.metadata]}>A listening tag appears after 30 minutes and five plays today.</Text>
          </Card>
        ) : null}
        {isSpotifyRecapEligible(recap) ? (
          <>
            <SpotifyDailyRecap
              recap={recap}
              correctedListeningTag={correctedTag}
              showTopTracks={false}
              listeningTagActions={(
                <>
                  <Pressable
                    ref={correctionButton}
                    onPress={() => setCorrecting((open) => !open)}
                    style={styles.secondary}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: correcting }}
                  >
                    <Icon name={correcting ? 'close' : 'edit'} size={spacing.md} color={palette.primary} />
                    <Text style={[type.titleMd, styles.accent]}>{correcting ? 'Cancel' : 'Edit listening tag'}</Text>
                  </Pressable>
                  {correcting ? (
                    <View style={styles.tags}>
                      {LISTENING_TAGS.map((tag) => {
                        const checked = tag === correctedTag;
                        return (
                          <Pressable
                            key={tag}
                            onPress={() => {
                              setMusicTag(date, tag);
                              setCorrecting(false);
                              correctionButton.current?.focus();
                            }}
                            style={[styles.tag, checked && styles.tagSelected]}
                            accessibilityRole="button"
                            accessibilityLabel={checked ? `${listeningTagLabels[tag]}, current tag` : undefined}
                          >
                            <Text style={[type.bodyMd, checked ? styles.onPrimary : styles.title]}>
                              {listeningTagLabels[tag]}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </>
              )}
            />

            <Card>
              <SectionLabel>Listening pattern</SectionLabel>
              <View style={styles.factGrid}>
                <Fact value={recap.allTracks.length} label="different tracks" />
                <Fact value={recap.allTracks[0]?.playCount ?? 1} label="most plays for one track" />
              </View>
              {recap.listeningWindows.length ? (
                <Text style={[type.bodyMd, styles.windowLabel]}>{recap.listeningWindows.join(' · ')}</Text>
              ) : null}
              {recap.firstPlayedAt && recap.lastPlayedAt ? (
                <Text style={[type.bodySm, styles.muted, styles.metadata]}>
                  First play {formatTime(recap.firstPlayedAt)} · last play {formatTime(recap.lastPlayedAt)}
                </Text>
              ) : null}
            </Card>

            <Card>
              <SectionLabel>All tracks</SectionLabel>
              <View style={styles.trackList}>
                {recap.allTracks.map((track, index) => (
                  <SpotifyRankingRow
                    key={track.id}
                    rank={index + 1}
                    name={track.name}
                    artistName={track.artistName}
                    imageUrl={track.albumImageUrl}
                    url={track.spotifyUrl}
                    playCount={track.playCount}
                  />
                ))}
              </View>
            </Card>
          </>
        ) : null}
      </ScrollView>}
    </View>
  );
}

function Fact({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.fact}>
      <Text style={[type.displaySm, styles.title]}>{value}</Text>
      <Text style={[type.labelSm, styles.muted]}>{label}</Text>
    </View>
  );
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  iconButton: { width: spacing['2xl'], height: spacing['2xl'], alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.md, gap: spacing.md },
  loading: { marginTop: spacing.xl },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
  accent: { color: palette.primary },
  onPrimary: { color: palette.onPrimary },
  metadata: { marginTop: spacing.xs },
  primary: {
    marginTop: spacing.md,
    minHeight: spacing['2xl'],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    backgroundColor: palette.primary,
  },
  secondary: {
    alignSelf: 'flex-start',
    minHeight: spacing['2xl'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  factGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  fact: { flex: 1, minWidth: 0, padding: spacing.md, borderRadius: radii.md, backgroundColor: palette.surfaceContainerHigh },
  windowLabel: { color: palette.onSurfaceVariant, marginTop: spacing.md },
  trackList: { marginTop: spacing.sm, gap: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    minHeight: spacing['2xl'],
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: palette.surfaceContainerHighest,
  },
  tagSelected: { backgroundColor: palette.primary },
});
