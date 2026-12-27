import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MealScreen } from '@/components/meals/MealScreen';
import { GoalButton } from '@/components/growth/GoalButton';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { ChoiceRow, PreferenceField, PreferenceNote, PreferenceText, ToggleChoice } from '@/components/onboarding/TrackerEditors';
import { ALL_MOOD_LABELS } from '@/lib/mood';
import { useProductionStore } from '@/stores/useProductionStore';

const first = ['joyful', 'peaceful', 'focused', 'anxious', 'drained'];
const label = (value: string) => value.slice(0, 1).toUpperCase() + value.slice(1);

export default function MoodScreen() {
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const records = useProductionStore((state) => state.moodCheckins);
  const save = useProductionStore((state) => state.saveMoodCheckin);
  const existing = records.find((item) => item.id === id);
  const customLabel = existing && !ALL_MOOD_LABELS.some((name) => name === existing.mood) ? existing.mood : '';
  const [mood, setMood] = useState(customLabel ? '' : existing?.mood ?? '');
  const [detail, setDetail] = useState(existing?.detail ?? '');
  const [expanded, setExpanded] = useState(!!existing && !first.includes(existing.mood));
  const [custom, setCustom] = useState(customLabel);
  return <MealScreen title="Mood & music">
    <PreferenceField title="How do you feel?">
      <ChoiceRow>{(expanded ? ALL_MOOD_LABELS : first).map((item) => <ToggleChoice key={item}
        label={label(item)} checked={mood === item} onPress={() => { setMood(item); setCustom(''); }} />)}</ChoiceRow>
      <GoalButton label={expanded ? 'Show fewer moods' : 'More moods'} onPress={() => setExpanded(!expanded)} />
      {expanded ? <PreferenceText label="Your own label" value={custom} onChange={(text) => { setCustom(text.slice(0, 40)); setMood(''); }} /> : null}
      {mood || custom.trim() ? <PreferenceText label="Add a detail (optional)" value={detail} onChange={(text) => setDetail(text.slice(0, 500))} /> : null}
      <GoalButton label="Save mood" primary disabled={!(mood || custom.trim())} onPress={() => {
        save(custom.trim() || mood, detail.trim(), existing?.id);
        router.back();
      }} />
    </PreferenceField>
    {!existing && records[0] ? <PreferenceNote>Last check-in · {label(records[0].mood)}</PreferenceNote> : null}
    {from !== 'music' && <QuickActionTile icon="headphones" label="Listening today" detail="Open your Spotify recap" onPress={() => router.push('/music')} />}
  </MealScreen>;
}
