import { saveRecordsCopy } from '@/lib/recordsExport';
import { GoalButton } from '@/components/growth/GoalButton';
import { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { palette, spacing, radii, type } from '@luminary/design-system';
import { ClockField } from '@/components/onboarding/TimeFields';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { scheduleEveningReminder } from '@/lib/notifications';
import { compactAiConfigured } from '@/lib/ai/localGateway';
import { supabase } from '@/lib/supabase';
import { useSpotifyAuth } from '@/hooks/useSpotifyAuth';
import { useAuthStore } from '@/stores/useAuthStore';
import { useProductionStore } from '@/stores/useProductionStore';


export default function SettingsScreen() {
  return <ProfileSettingsScreen />;
}

export function ProfileSettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const spotify = useSpotifyAuth();
  const session = useAuthStore((s) => s.session);
  const authDisplayName = useAuthStore((s) => s.displayName);
  const setDisplayName = useAuthStore((s) => s.setDisplayName);
  const profileSettings = useProductionStore((s) => s.profileSettings);
  const updateProfileSettings = useProductionStore((s) => s.updateProfileSettings);
  const [displayName, setDisplayNameInput] = useState(
    authDisplayName?.trim() || profileSettings.displayName ||
      (authDisplayName == null && typeof session?.user.user_metadata?.display_name === 'string'
        ? session.user.user_metadata.display_name.trim() : ''),
  );
  const [reminderHour, setReminderHour] = useState(profileSettings.reminderHour);
  const [reminderMinute, setReminderMinute] = useState(profileSettings.reminderMinute);
  const [aiPersonalization, setAiPersonalization] = useState(
    profileSettings.aiPersonalization ?? false,
  );
  const [aiJournalText, setAiJournalText] = useState(profileSettings.aiJournalText ?? false);
  const [aiHealthContext, setAiHealthContext] = useState(profileSettings.aiHealthContext ?? false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    const cleanName = displayName.trim();
    setSaving(true);
    setStatus(null);
    updateProfileSettings({
      displayName: cleanName,
      reminderHour,
      reminderMinute,
      aiPersonalization,
      aiJournalText,
      aiHealthContext,
    });
    setDisplayName(cleanName);

    try {
      if (Platform.OS !== 'web' && (reminderHour !== profileSettings.reminderHour || reminderMinute !== profileSettings.reminderMinute)) {
        await scheduleEveningReminder(reminderHour, reminderMinute);
      }
      if (session?.user.id) {
        const { error } = await supabase.from('profiles').upsert({
          user_id: session.user.id,
          display_name: cleanName || null,
          reminder_hour: reminderHour,
          reminder_minute: reminderMinute,
        });
        if (error) throw new Error(error.message);
        const consentRows = [
          ['ai_personalization', aiPersonalization, ['derived_first_party_signals']],
          ['ai_journal_text', aiJournalText, ['raw_journal_text']],
          ['ai_health', aiHealthContext, ['workout_completion']],
        ] as const;
        const { error: consentError } = await supabase.from('integration_consents').upsert(
          consentRows.map(([integration, enabled, scope]) => ({
            user_id: session.user.id,
            integration,
            scope: [...scope],
            consent_copy_version: 'luminary-ai-v2',
            granted_at: new Date().toISOString(),
            revoked_at: enabled ? null : new Date().toISOString(),
          })),
          { onConflict: 'user_id,integration' },
        );
        if (consentError) throw new Error(consentError.message);
      }
      setStatus('Settings saved.');
    } catch (error) {
      console.warn('[profile] Settings sync failed', error);
      setStatus('Saved on this device. Sync is unavailable.');
    } finally {
      setSaving(false);
    }
  };

  const onSignOut = async () => {
    await spotify.disconnect();
    await supabase.auth.signOut();
    router.replace('/onboarding/welcome');
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="Close settings"
        >
          <Icon name="close" size={18} color={palette.onSurface} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[type.displayMd, { color: palette.primary }]}>
            Profile
          </Text>
        </View>
      </View>

      <Card>
        <SectionLabel>Identity</SectionLabel>
        <TextInput
          value={displayName}
          onChangeText={setDisplayNameInput}
          placeholder="Preferred name"
          accessibilityLabel="Display name"
          placeholderTextColor={palette.onSurfaceVariant}
          style={styles.input}
        />
      </Card>

      <Card>
        <View style={{ gap: 8, marginBottom: spacing.md }}>
          <GoalButton label="Tracker preferences" onPress={() => router.push('/tracker-preferences')} />
          <GoalButton label="Reminders & quiet hours" onPress={() => router.push('/reminders')} />
        </View>
        <SectionLabel>Evening reminder</SectionLabel>
        {Platform.OS === 'web' ? <Text style={[type.bodyMd, { color: palette.onSurfaceVariant, marginTop: spacing.sm }]}>
          Reminders are available in the mobile app.
        </Text> : <>
          <Pressable onPress={() => setReminderOpen(!reminderOpen)} accessibilityRole="button"
            accessibilityState={{ expanded: reminderOpen }} style={styles.settingAction}>
            <Text style={[type.titleMd, { color: palette.onSurface }]}>{formatTime(reminderHour, reminderMinute)}</Text>
            <Text style={[type.titleMd, { color: palette.primary }]}>Change time</Text>
          </Pressable>
        {reminderOpen ? <View style={styles.reminderFields}>
          <ClockField label="Evening reminder time" value={formatTime(reminderHour, reminderMinute)}
            onChange={(value) => {
              const [hour, minute] = value.split(':').map(Number);
              setReminderHour(hour);
              setReminderMinute(minute);
              setReminderOpen(false);
            }} />
        </View> : null}
        </>}
      </Card>

      <Card>
        <SectionLabel>Privacy</SectionLabel>
        <Text style={[type.bodyMd, { color: palette.onSurfaceVariant, marginTop: spacing.sm }]}>
          Some logs sync to your account. Goal settings and habit check-offs stay on this device.
        </Text>
      </Card>

      <Card>
        <SectionLabel>Optional AI reflection</SectionLabel>
        <Text
          style={[type.bodySm, { color: palette.onSurfaceVariant, marginVertical: spacing.sm }]}
        >
          {compactAiConfigured()
            ? 'Choose what to include when you request an evening reflection.'
            : 'Evening reflection AI is unavailable in this build. You can save your choices.'}
        </Text>
        <ToggleRow
          label="AI reflections"
          detail="Use your check-in and log summaries to draft a reflection when you ask."
          value={aiPersonalization}
          onValueChange={setAiPersonalization}
        />
        <ToggleRow
          label="Include journal entries"
          detail="Use excerpts from up to three notes from that day. Journal tags can guide a reflection with this off."
          value={aiJournalText}
          onValueChange={setAiJournalText}
          disabled={!aiPersonalization}
        />
        <ToggleRow
          label="Include workout check-off"
          detail="Use whether you logged a workout that day, for example to ask how it felt."
          value={aiHealthContext}
          onValueChange={setAiHealthContext}
          disabled={!aiPersonalization}
        />
      </Card>

      <View style={styles.actionGrid}>
        <QuickActionTile
          icon="profile"
          label="Personalization"
          detail="See what Luminary uses"
          onPress={() => router.push('/personalization')}
        />
        <QuickActionTile
          icon="sparkles"
          label="Spotify"
          detail={
            spotify.isConnected
              ? 'Connected for listening recaps'
              : 'Connect music for listening recaps'
          }
          disabled={spotify.restoring || spotify.isLoading}
          status={spotify.restoring ? 'Checking connection…' : spotify.isLoading ? 'Connecting…' : spotify.isConnected ? 'Tap to disconnect' : 'Tap to connect'}
          onPress={spotify.isConnected ? spotify.disconnect : spotify.connect}
        />
        <QuickActionTile
          icon="health"
          label="Health data"
          detail="Device sync is unavailable in this build"
          onPress={() => router.push('/(tabs)/health')}
        />
      </View>

      {spotify.error ? (
        <Text style={[type.bodySm, { color: palette.error }]}>{spotify.error}</Text>
      ) : null}
      {status ? <Text style={[type.bodySm, { color: palette.primary }]}>{status}</Text> : null}

      <Pressable
        onPress={onSave} accessibilityRole="button"
        disabled={saving}
        style={[styles.primaryButton, saving && { opacity: 0.72 }]}
      >
        {saving ? (
          <ActivityIndicator color={palette.onPrimary} />
        ) : (
            <Text style={[type.titleMd, { color: palette.onPrimary }]}>Save settings</Text>
        )}
      </Pressable>

      <QuickActionTile icon="download" label="Export device records" detail="Save your records as a JSON file"
        onPress={() => void saveRecordsCopy().then((saved) => setExportStatus(saved ? 'Records exported.' : 'Export cancelled.'))
          .catch(() => setExportStatus('Your records could not be exported. Try again.'))} />
      {exportStatus ? <Text accessibilityLiveRegion="polite" style={[type.bodySm, { color: palette.onSurfaceVariant }]}>{exportStatus}</Text> : null}
      <Pressable onPress={onSignOut} accessibilityRole="button" style={styles.secondaryButton}>
        <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function ToggleRow({
  label,
  detail,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  detail: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable style={styles.toggleRow} accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={detail}
      disabled={disabled} accessibilityState={{ checked: value, disabled }} onPress={() => onValueChange(!value)}>
      <View style={{ flex: 1 }}>
        <Text style={[type.labelMd, { color: palette.onSurface }]}>{label}</Text>
        <Text style={[type.bodySm, { color: palette.onSurfaceVariant, marginTop: 2 }]}>
          {detail}
        </Text>
      </View>
      <View style={[styles.track, value && styles.trackOn]} accessible={false}>
        <View style={styles.thumb} />
      </View>
    </Pressable>
  );
}

function formatTime(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  settingAction: { minHeight: spacing['2xl'], flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHigh,
  },
  input: {
    color: palette.onSurface,
    backgroundColor: palette.surfaceContainerHighest,
    borderRadius: radii.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  reminderFields: { gap: spacing.md, marginTop: spacing.md },
  track: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: palette.onSurfaceVariant },
  trackOn: { alignItems: 'flex-end', backgroundColor: palette.primary },
  thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: palette.onPrimary },
  toggleRow: { minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  primaryButton: {
    backgroundColor: palette.primary,
    borderRadius: radii.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  secondaryButton: {
    backgroundColor: palette.surfaceContainerHigh,
    borderRadius: radii.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
});
