import { useState } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { MealScreen } from '@/components/meals/MealScreen';
import { GoalButton } from '@/components/growth/GoalButton';
import { ChoiceRow, PreferenceField, PreferenceNote, ToggleChoice } from '@/components/onboarding/TrackerEditors';
import { ClockField } from '@/components/onboarding/TimeFields';
import { clockFormat, type ReminderTracker } from '@/lib/trackerReminders';
import { requestPermissions } from '@/lib/notifications';
import { useProductionStore } from '@/stores/useProductionStore';

const trackers: { key: ReminderTracker; label: string }[] = [
  { key: 'meals', label: 'Meals' }, { key: 'habits', label: 'Habits' }, { key: 'workouts', label: 'Workouts' },
  { key: 'bills', label: 'Bills' }, { key: 'tasks', label: 'Tasks' },
];
export default function RemindersScreen() {
  const router = useRouter();
  const saved = useProductionStore((s) => s.reminders);
  const apply = useProductionStore((s) => s.setReminders);
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState('');
  const valid = clockFormat.test(draft.quietStart) && clockFormat.test(draft.quietEnd);
  const save = async () => {
    if (!valid) return;
    apply(draft);
    if (Platform.OS !== 'web' && Object.values(draft.enabled).some(Boolean)) {
      const allowed = await requestPermissions().catch(() => false);
      // Trigger reconciliation after the operating system prompt closes.
      apply({ ...draft });
      if (!allowed) {
        setStatus('Notifications are off on this device. The reminders are still visible in Plan.');
        return;
      }
    }
    router.back();
  };
  return <MealScreen title="Reminders & quiet hours">
    <PreferenceField title="Remind me about">
      <ChoiceRow>{trackers.map(({ key, label }) => <ToggleChoice key={key} label={label} checked={!!draft.enabled[key]}
        onPress={() => setDraft({ ...draft, enabled: { ...draft.enabled, [key]: !draft.enabled[key] } })} />)}</ChoiceRow>
    </PreferenceField>
    <PreferenceField title="Quiet hours">
      <ClockField label="Quiet hours start" value={draft.quietStart} onChange={(quietStart) => setDraft({ ...draft, quietStart })} />
      <ClockField label="Quiet hours end" value={draft.quietEnd} onChange={(quietEnd) => setDraft({ ...draft, quietEnd })} />
      <PreferenceNote>Use 24-hour times. Reminders due during this window wait until it ends.</PreferenceNote>
    </PreferenceField>
    {status ? <PreferenceNote>{status}</PreferenceNote> : null}
    {Platform.OS === 'web' ? <PreferenceNote>Local notifications are available in the mobile build.</PreferenceNote> : null}
    <GoalButton label="Save reminders" primary disabled={!valid} onPress={() => void save()} />
  </MealScreen>;
}
