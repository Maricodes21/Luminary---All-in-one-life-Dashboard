import type { ReactNode } from 'react';
import {
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ImageStyle,
  type ViewStyle,
} from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { getSpotifyListeningDescription, type ListeningTag, type SpotifyRecap } from '@/lib/spotifyRecap';

type SpotifyDailyRecapProps = {
  recap: SpotifyRecap;
  compact?: boolean;
  moodLabel?: string;
  onEditMood?: () => void;
  correctedListeningTag?: ListeningTag | null;
  listeningTagActions?: ReactNode;
  showTopTracks?: boolean;
  onOpenSummary?: () => void;
};

export function SpotifyDailyRecap({
  recap,
  compact = false,
  moodLabel,
  onEditMood,
  correctedListeningTag,
  listeningTagActions,
  showTopTracks = true,
  onOpenSummary,
}: SpotifyDailyRecapProps) {
  const description = getSpotifyListeningDescription(recap, correctedListeningTag);

  if (compact) {
    return (
      <LuminaryHomeRecap
        recap={recap}
        description={moodLabel ?? description} onEditMood={onEditMood}
        onOpenSummary={onOpenSummary}
      />
    );
  }

  return (
    <Card variant="featured">
      <View style={styles.recapHeader}>
        <SectionLabel>Listening tag</SectionLabel>
        <SpotifyAttribution />
      </View>
      <Text accessibilityLiveRegion="polite" aria-live="polite" style={[type.headlineSm, styles.listeningDescription]}>
        {description}
      </Text>
      {listeningTagActions}
      <ListeningStats recap={recap} />
      <EditorialRecap recap={recap} showTopTracks={showTopTracks} />
    </Card>
  );
}

function SpotifyAttribution() {
  return (
    <View style={styles.spotifyMark}>
      <View style={styles.spotifyDot} />
      <Text style={[type.labelSm, styles.spotifyAttribution]}>Spotify</Text>
    </View>
  );
}

function LuminaryHomeRecap({
  recap,
  description,
  onEditMood,
  onOpenSummary,
}: {
  recap: SpotifyRecap;
  description: string;
  onEditMood?: () => void;
  onOpenSummary?: () => void;
}) {
  const tracks = recap.topTracks.slice(0, 4);
  const artists = recap.topArtists.slice(0, 4);
  const trackNames = tracks.map((track) => track.name).join(' · ');
  const artistNames = artists.map((artist) => artist.name).join(' · ');
  return (
    <Card variant="featured" padding="md" style={styles.homeCard}>
      <Pressable accessibilityRole="button" onPress={onOpenSummary} disabled={!onOpenSummary}>
      <View style={styles.ambientGlow} pointerEvents="none" />
      <View style={styles.recapHeader}>
        <Text accessibilityRole="header" style={[type.headlineMd, styles.title, styles.homeTitle]}>{onEditMood ? 'Mood & music' : 'Listening today'}</Text>
        <SpotifyAttribution />
      </View>

      <View style={styles.homeRecapBody}>
        <View style={styles.coverGrid} aria-hidden>
          {[0, 1].map((row) => (
            <View key={row} style={styles.coverRow}>
              {[0, 1].map((column) => {
                const track = tracks[row * 2 + column];
                return track ? (
                  <Artwork
                    key={track.id}
                    imageUrl={track.albumImageUrl}
                    fallback={track.name.charAt(0)}
                    style={styles.coverArtwork}
                    radius={radii.sm}
                  />
                ) : (
                  <View key={`empty-${row}-${column}`} style={styles.coverPlaceholder}>
                    <Text style={[type.labelSm, styles.mutedText]}>♪</Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.listeningPanel}>
          <SectionLabel>{onEditMood ? 'Your mood' : 'Listening tag'}</SectionLabel>
          <Text style={[type.headlineSm, styles.listeningDescription]}>{description}</Text>
        </View>
      </View>

      <View style={styles.rankingList}>
        {trackNames ? (
          <View style={styles.rankingRow}>
            <Text style={[type.labelSm, styles.rankingLabel]}>Top tracks</Text>
            <Text style={[type.labelSm, styles.rankingCopy]}>
              {trackNames}
            </Text>
          </View>
        ) : null}
        {artistNames ? (
          <View style={styles.rankingRow}>
            <Text style={[type.labelSm, styles.rankingLabel]}>Top artists</Text>
            <Text style={[type.labelSm, styles.rankingCopy]}>
              {artistNames}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.homeFooter}>
        <Metric value={recap.minutesListened} label="minutes" />
        <Metric value={recap.trackCount} label="plays" />
        {onOpenSummary ? (
          <View style={styles.summaryButton}>
            <Text style={[type.labelSm, styles.summaryButtonText]}>See listening details →</Text>
          </View>
        ) : null}
      </View>
      </Pressable>
      {onEditMood && <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }} onPress={onEditMood}>
        <Text style={[type.titleMd, styles.title]}>{description === 'Check in' ? 'Check in with your mood' : 'Edit mood'}</Text>
      </Pressable>}
    </Card>
  );
}

function Metric({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.metric}>
      <Text style={[type.titleLg, styles.metricValue]}>{value}</Text>
      <Text style={[type.labelSm, styles.metricLabel]}>{label}</Text>
    </View>
  );
}

function EditorialRecap({ recap, showTopTracks }: { recap: SpotifyRecap; showTopTracks: boolean }) {
  return (
    <>
      {recap.topArtists.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel>Top artists</SectionLabel>
          {recap.topArtists.slice(0, 4).map((artist, index) => (
            <SpotifyRankingRow
              key={artist.id}
              rank={index + 1}
              name={artist.name}
              imageUrl={artist.imageUrl}
              url={artist.spotifyUrl}
              playCount={artist.playCount}
            />
          ))}
        </View>
      ) : null}

      {showTopTracks && recap.topTracks.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel>On repeat</SectionLabel>
          {recap.topTracks.slice(0, 4).map((track, index) => (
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
      ) : null}
    </>
  );
}

function ListeningStats({ recap }: { recap: SpotifyRecap }) {
  const stats = [
    { value: recap.minutesListened, label: 'minutes' },
    { value: recap.artistCount, label: 'artists' },
    { value: recap.trackCount, label: 'plays' },
  ];
  return (
    <View style={styles.statsRow}>
      {stats.map((stat) => (
        <View key={stat.label} style={styles.statTile}>
          <Text style={[type.displaySm, styles.statValue]}>
            {stat.value}
          </Text>
          <Text style={[type.labelSm, styles.statLabel]}>
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Artwork({
  imageUrl,
  fallback,
  style,
  radius,
}: {
  imageUrl?: string;
  fallback: string;
  style: StyleProp<ImageStyle & ViewStyle>;
  radius: number;
}) {
  return imageUrl ? (
    <Image
      source={{ uri: imageUrl }}
      style={[style, { borderRadius: radius }]}
      resizeMode="cover"
      accessible={false}
    />
  ) : (
    <View style={[style, styles.artworkFallback, { borderRadius: radius }]} aria-hidden>
      <Text style={[type.titleLg, styles.mutedText]}>{fallback}</Text>
    </View>
  );
}

export function SpotifyRankingRow({
  rank,
  name,
  artistName,
  imageUrl,
  url,
  playCount,
}: {
  rank: number;
  name: string;
  artistName?: string;
  imageUrl?: string;
  url?: string;
  playCount: number;
}) {
  const plays = `${playCount} ${playCount === 1 ? 'play' : 'plays'}`;
  const content = (
    <>
      <Text style={[type.labelSm, styles.rank]}>{rank}</Text>
      <Artwork imageUrl={imageUrl} fallback={name.charAt(0)} style={styles.rowArtwork} radius={radii.sm} />
      <View style={styles.rowName}>
        <Text style={[type.titleMd, styles.title]}>{name}</Text>
        {artistName ? <Text style={[type.bodySm, styles.mutedText]}>{artistName}</Text> : null}
      </View>
      <Text style={[type.bodySm, styles.mutedText, styles.playCount]}>{plays}</Text>
    </>
  );

  if (!url) return <View style={styles.detailRow}>{content}</View>;

  const linkProps = Platform.OS === 'web'
    ? { href: url, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } }
    : {
        onPress: () => {
          Linking.openURL(url).catch((error: unknown) => console.warn('[SpotifyDailyRecap] link error', error));
        },
      };

  return (
    <Pressable
      {...linkProps}
      accessibilityRole="link"
      accessibilityLabel={`${rank}. ${name}${artistName ? ` by ${artistName}` : ''}, ${plays}`}
      accessibilityHint="Opens in Spotify"
      style={({ pressed }) => [styles.detailRow, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  recapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: { color: palette.onSurface },
  homeTitle: { flexShrink: 1 },
  spotifyAttribution: { color: palette.tertiary },
  homeCard: { backgroundColor: palette.surfaceContainerHigh, overflow: 'hidden' },
  ambientGlow: {
    position: 'absolute',
    top: -spacing['3xl'],
    right: -spacing['3xl'],
    width: 144,
    height: 144,
    borderRadius: radii.pill,
    backgroundColor: palette.primaryContainer,
    opacity: 0.08,
  },
  spotifyMark: {
    minHeight: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  spotifyDot: {
    width: spacing.xs,
    height: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: palette.tertiary,
  },
  homeRecapBody: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  coverGrid: { flex: 0.82, maxWidth: spacing['3xl'] * 2, alignSelf: 'center', gap: spacing.xs },
  coverRow: { flexDirection: 'row', gap: spacing.xs },
  coverArtwork: { flex: 1, aspectRatio: 1 },
  coverPlaceholder: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainerHighest,
  },
  listeningPanel: { flex: 1.18, minWidth: 0, justifyContent: 'center', paddingLeft: spacing.xs },
  listeningDescription: { color: palette.primary, marginTop: spacing.xs },
  rankingList: { gap: spacing.sm, marginTop: spacing.md },
  rankingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  rankingLabel: { width: spacing['3xl'], color: palette.onSurfaceVariant },
  rankingCopy: {
    flex: 1,
    minWidth: 0,
    color: palette.onSurface,
    textTransform: 'none',
    letterSpacing: 0,
  },
  homeFooter: {
    minHeight: spacing['2xl'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  metric: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  metricValue: { color: palette.onSurface },
  metricLabel: { color: palette.onSurfaceVariant },
  summaryButton: {
    flex: 1,
    minWidth: 0,
    minHeight: spacing['2xl'],
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  summaryButtonText: { color: palette.primary, textAlign: 'right' },
  section: { marginTop: spacing.lg, gap: spacing.sm },
  detailRow: {
    minHeight: spacing['2xl'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerHighest,
  },
  rank: { minWidth: spacing.md, color: palette.primary, textAlign: 'center' },
  rowArtwork: { width: spacing.xl, height: spacing.xl },
  rowName: { flex: 1, minWidth: 0 },
  playCount: { maxWidth: spacing['3xl'], textAlign: 'right' },
  mutedText: { color: palette.onSurfaceVariant },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  statTile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerHighest,
  },
  statValue: { color: palette.onSurface },
  statLabel: { color: palette.onSurfaceVariant, textAlign: 'center' },
  artworkFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHighest,
  },
  pressed: { opacity: 0.72 },
});
