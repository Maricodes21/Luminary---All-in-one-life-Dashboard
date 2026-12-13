import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { MultiChoiceField } from '@/components/ui';
import { moodCopy } from '@/lib/mood';
import { nextJournalPrompt, selectJournalPrompts } from '@/lib/journal';
import { writeJournalEntry } from '@/lib/ritual';
import { useRitualStore } from '@/stores/useRitualStore';

const TAG_CHIPS = ['music', 'work', 'body', 'people', 'home', 'mind'] as const;

export function JournalStep() {
  const mood = useRitualStore((state) => state.mood);
  const moodEventId = useRitualStore((state) => state.moodEventId);
  const journalText = useRitualStore((state) => state.journalText);
  const journalTags = useRitualStore((state) => state.journalTags);
  const setJournalText = useRitualStore((state) => state.setJournalText);
  const setJournalTags = useRitualStore((state) => state.setJournalTags);
  const setJournalAdded = useRitualStore((state) => state.setJournalAdded);
  const setStage = useRitualStore((state) => state.setStage);
  const [isSaving, setIsSaving] = useState(false);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);

  const initialPrompt = mood ? `What made you feel ${moodCopy[mood.label].display.toLowerCase().replace(/[.!?]$/, '')} today?`
    : 'What would you like to remember about today?';

  async function handleCapture() {
    if (!journalText.trim()) {
      setActiveError('Write one line first, or skip Journal.');
      return;
    }
    setActiveError(null);
    setIsSaving(true);
    try {
      await writeJournalEntry({ body: journalText.trim(), tags: journalTags, moodEventId });
      setJournalAdded(true);
      setStage('habits');
    } catch {
      setActiveError("We couldn't save that. Try again?");
    } finally {
      setIsSaving(false);
    }
  }

  function handleSkip() {
    setJournalAdded(false);
    setStage('habits');
  }

  return (
    <View style={styles.container}>
      <View style={styles.composer}>
        <Text accessibilityLiveRegion="polite" style={[type.headlineSm, styles.title]}>{prompt ?? initialPrompt}</Text>
        <Pressable accessibilityRole="button" style={styles.textButton} onPress={() =>
          setPrompt(nextJournalPrompt(selectJournalPrompts({ now: new Date(), entries: [], limit: 12 }), prompt ?? initialPrompt))}>
          <Text style={[type.titleMd, styles.accent]}>Another prompt</Text>
        </Pressable>
        <TextInput
          value={journalText}
          onChangeText={(text) => {
            setJournalText(text);
            if (activeError) setActiveError(null);
          }}
          placeholder="Write a note"
          placeholderTextColor={palette.onSurfaceVariant}
          multiline
          textAlignVertical="top"
          style={[type.headlineSm, styles.input]}
          accessibilityLabel="Journal entry"
        />
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: tagsOpen }} style={styles.textButton}
          onPress={() => setTagsOpen(!tagsOpen)}>
          <Text style={[type.titleMd, styles.accent]}>{tagsOpen ? 'Hide tags' : journalTags.length ? `Tags (${journalTags.length})` : 'Add tags'}</Text>
        </Pressable>
        {tagsOpen ? <MultiChoiceField
          label="Tags"
          value={journalTags}
          suggestions={[...TAG_CHIPS]}
          onChange={setJournalTags}
          allowCustom
          customPlaceholder="Add a tag"
        /> : null}
      </View>

      {activeError ? <Text style={[type.bodySm, styles.error]}>{activeError}</Text> : null}
      <View style={styles.actionRow}>
        <Pressable
          onPress={handleSkip}
          disabled={isSaving}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={[type.titleMd, styles.title]}>Skip</Text>
        </Pressable>
        <Pressable
          onPress={handleCapture}
          disabled={isSaving}
          style={({ pressed }) => [styles.primaryButton, (pressed || isSaving) && styles.disabled]}
          accessibilityRole="button"
        >
          {isSaving ? (
            <ActivityIndicator color={palette.onPrimary} />
          ) : (
            <Text style={[type.titleMd, styles.primaryText]}>Save note</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  textButton: { minHeight: spacing['2xl'], justifyContent: 'center', alignSelf: 'flex-start' },
  composer: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: palette.surfaceContainerLow,
  },
  input: {
    minHeight: 160,
    padding: spacing.md,
    borderRadius: radii.md,
    color: palette.onSurface,
    backgroundColor: palette.surfaceContainerLowest,
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  secondaryButton: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerLow,
  },
  primaryButton: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    backgroundColor: palette.primary,
  },
  title: { color: palette.onSurface },
  accent: { color: palette.primary },
  primaryText: { color: palette.onPrimary },
  error: { color: palette.error },
  pressed: { opacity: 0.74 },
  disabled: { opacity: 0.48 },
});
