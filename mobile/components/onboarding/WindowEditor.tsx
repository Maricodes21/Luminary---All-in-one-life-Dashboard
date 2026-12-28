import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { palette, type } from '@luminary/design-system';
import { ActionSheet, Icon } from '@/components/ui';
import { GoalButton } from '@/components/growth/GoalButton';
import { defaultWindows, usualWorkdays, windowTime } from '@/lib/dayWindows';
import { makeUuid } from '@/lib/meals/state';
import { emptyWork, workScheduleSchema, type DayWindow, type TrackerPreferences } from '@/lib/trackerPreferences';
import { PreferenceNote, PreferenceText, TrackerEditor } from './TrackerEditors';
import { Hours } from './TimeFields';

export function WindowEditor({ values, onChange, used }: {
  values: TrackerPreferences; onChange: (next: TrackerPreferences) => void; used: string[];
}) {
  const [draft, edit] = useState<DayWindow | null>(null);
  const [workOpen, setWorkOpen] = useState(false);
  const work = values.work ?? emptyWork;
  const windows = work.windows ?? defaultWindows;
  const update = (next: DayWindow[]) => onChange({ ...values, work: { ...work, windows: next } });
  const exists = windows.some((item) => item.id === draft?.id);
  const removable = exists && !defaultWindows.some((item) => item.id === draft?.id);
  const next = draft ? [...windows.filter((w) => w.id !== draft.id), { ...draft, name: draft.name.trim() }] : windows;
  const valid = workScheduleSchema.safeParse({ ...emptyWork, windows: next }).success;
  const workDays = usualWorkdays(work).length;
  return <View style={{ gap: 10 }}>
    <PreferenceNote>These windows appear in Habits and Plan, even when empty. Work appears on scheduled days.</PreferenceNote>
    {[...windows].sort((a,b) => a.start.localeCompare(b.start)).map((item) =>
      <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Edit ' + item.name}
        onPress={() => edit(item)} style={{ flexDirection: 'row', minHeight: 48, alignItems: 'center', gap: 8 }}>
        <Text style={[type.titleLg, { flex: 1, color: palette.primary }]}>{item.name}</Text>
        <PreferenceNote>{windowTime(item)}</PreferenceNote><Icon name="edit" size={18} />
      </Pressable>)}
    <GoalButton label="Add window" disabled={windows.length >= 20}
      onPress={() => edit({ id: makeUuid(), name: '', start: '17:00', end: '18:00' })} />
    <GoalButton label={workOpen ? 'Close work hours' : workDays ? 'Edit work hours' : 'Add work hours'}
      onPress={() => setWorkOpen(!workOpen)} />
    {workOpen && <TrackerEditor section="work" values={values} onChange={onChange} />}
    {draft && <ActionSheet visible title={exists ? 'Edit window' : 'New window'} onClose={() => edit(null)}>
      <PreferenceText label="Window name" value={draft.name} onChange={(name) => edit({ ...draft, name: name.slice(0,32) })} />
      <Hours value={draft} change={({ start, end }) => edit({ ...draft, start, end })} />
      {!valid && draft.name.trim() && draft.start !== draft.end ?
        <PreferenceNote>Choose a unique name. Use Work hours for the Work window.</PreferenceNote> : null}
      <GoalButton label="Apply window" primary disabled={!valid} onPress={() => { update(next); edit(null); }} />
      {removable && (used.includes(draft.id) ? <PreferenceNote>Move its habits to another window before removing this one.</PreferenceNote> :
        <GoalButton label="Remove window" onPress={() => { update(windows.filter((w) => w.id !== draft.id)); edit(null); }} />)}
    </ActionSheet>}
  </View>;
}
