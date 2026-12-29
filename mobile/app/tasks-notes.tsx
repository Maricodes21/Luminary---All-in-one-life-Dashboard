import { useEffect, useState } from 'react';
import { Pressable, Text, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { ClockField } from '@/components/onboarding/TimeFields';
import { Icon } from '@/components/ui/Icon';
import { GoalButton } from '@/components/growth/GoalButton';
import { MealScreen } from '@/components/meals/MealScreen';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { DateField } from '@/components/ui/DateField';
import { Card } from '@/components/ui/Card';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { clockFormat } from '@/lib/trackerReminders';
import { localDateKey } from '@/lib/meals/dates';
import { useProductionStore } from '@/stores/useProductionStore';

type Draft = { kind: 'task' | 'note'; id?: string; title: string; detail: string; reminder?: string };
const blank = (kind: Draft['kind']): Draft => ({ kind, title: '', detail: '' });

export default function TasksNotesScreen() {
  const { taskId, noteId, date, capture, view: initialView } = useLocalSearchParams<{ date?: string; taskId?: string; noteId?: string; view?: string; capture?: string }>();
  const tasks = useProductionStore((s) => s.dailyTasks);
  const notes = useProductionStore((s) => s.quickNotes);
  const saveTask = useProductionStore((s) => s.saveDailyTask);
  const saveNote = useProductionStore((s) => s.saveQuickNote);
  const toggle = useProductionStore((s) => s.toggleDailyTask);
  const [view, setView] = useState<'all' | 'task' | 'note'>(initialView === 'task' || initialView === 'note' ? initialView : 'all');
  const [draft, setDraft] = useState<Draft | null>(() => capture === 'task' ? { ...blank('task'), detail: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '' } : capture === 'note' ? blank('note') : null);
  const [search, setSearch] = useState('');
  const today = localDateKey(new Date());
  const selectedTask = tasks.find((task) => task.id === taskId);
  const selectedNote = notes.find((note) => note.id === noteId);
  useEffect(() => {
    if (selectedTask) setDraft({ kind: 'task', id: selectedTask.id, title: selectedTask.title, detail: selectedTask.dueDate ?? '', reminder: selectedTask.reminderTime ?? '' });
    else if (selectedNote) setDraft({ kind: 'note', id: selectedNote.id, title: selectedNote.title, detail: selectedNote.body });
  }, [selectedTask, selectedNote]);

  useEffect(() => {
    if (initialView === 'task' || initialView === 'note') setView(initialView);
  }, [initialView]);
  const taskRows = [...tasks].sort((a,b) => Number(!!a.completedOn) - Number(!!b.completedOn) ||
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const noteRows = view === 'all' ? notes : notes.filter((note) =>
    (note.title + ' ' + note.body).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const save = () => {
    if (!draft) return;
    if (draft.kind === 'task' && draft.title.trim()) {
      if (draft.reminder && (!draft.detail || !clockFormat.test(draft.reminder))) return;
      saveTask({ title: draft.title.trim(), dueDate: draft.detail || null, reminderTime: draft.reminder || null }, draft.id);
    } else if (draft.kind === 'note' && draft.detail.trim()) {
      saveNote({ title: draft.title.trim(), body: draft.detail.trim() }, draft.id);
    } else return;
    if (!draft.id) setView(draft.kind);
    setDraft(null);
  };

  return (
    <MealScreen title="Tasks and Notes">
      <View style={styles.tabs}>
        {(['all', 'task', 'note'] as const).map((key, i) => <Pressable key={key} accessibilityRole="button"
          accessibilityState={{ selected: view === key }} onPress={() => setView(key)}
          style={[styles.tab, { flex: i === 0 ? 1.9 : 1 }, view === key && styles.active]}>
          <Text style={[type.titleMd, { textAlign: 'center', color: view === key ? palette.onPrimary : palette.primary }]}>{['Tasks and Notes', 'Tasks', 'Notes'][i]}</Text>
        </Pressable>)}
      </View>
      <View style={styles.actions}>
        {view !== 'note' ? <GoalButton label="Add task" onPress={() => setDraft(blank('task'))} /> : null}
        {view !== 'task' ? <GoalButton label="New note" onPress={() => setDraft(blank('note'))} /> : null}
      </View>
      {view !== 'note' ? (
        <Card style={styles.list}>
          <Text accessibilityRole="header" style={[type.titleMd, styles.title]}>{view === 'all' ? 'Tasks' : 'All Tasks'}</Text>
          {!taskRows.length ? <Text style={[type.bodyMd, styles.muted]}>No tasks here yet.</Text> : null}
          {taskRows.map((task) => <View key={task.id} style={styles.taskRow}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!task.completedOn }}
              accessibilityLabel={'Mark ' + task.title + (task.completedOn ? ' incomplete' : ' done')}
              style={styles.check} onPress={() => toggle(task.id, today)}>
              <View style={[styles.circle, task.completedOn && styles.active]}>
                {task.completedOn && <Icon name="check" size={16} color={palette.onPrimary} />}
              </View>
            </Pressable>
            <Pressable style={styles.taskBody} accessibilityRole="button"
              onPress={() => setDraft({ kind: 'task', id: task.id, title: task.title, detail: task.dueDate ?? '', reminder: task.reminderTime ?? '' })}>
              <Text style={[type.titleLg, styles.title, task.completedOn && { textDecorationLine: 'line-through' }]}>{task.title}</Text>
              <Text style={[type.bodyMd, styles.muted]}>{task.completedOn ? 'Completed' : [task.dueDate ? 'Due ' + (task.dueDate === today ? 'today' : task.dueDate) : 'No due date', task.reminderTime].filter(Boolean).join(' · ')}</Text>
            </Pressable>
          </View>)}
        </Card>
      ) : null}
      {view !== 'task' ? (
        <Card style={styles.list}>
          <Text accessibilityRole="header" style={[type.titleMd, styles.title]}>{view === 'all' ? 'Notes' : 'All Notes'}</Text>
          {view === 'note' ? <TextInput accessibilityLabel="Search notes" value={search} onChangeText={setSearch}
            placeholder="Search notes" placeholderTextColor={palette.onSurfaceVariant} style={[type.bodyMd, styles.input]} /> : null}
          {!noteRows.length ? <Text style={[type.bodyMd, styles.muted]}>No notes here yet.</Text> : null}
          {noteRows.map((note) => <QuickActionTile key={note.id} icon="journal"
            label={note.title || 'Quick note'} detail={note.createdOn}
            onPress={() => setDraft({ kind: 'note', id: note.id, title: note.title, detail: note.body })} />)}
        </Card>
      ) : null}
      {draft ? (
        <ActionSheet visible title={draft.kind === 'task' ? 'Task' : 'Note'} onClose={() => setDraft(null)}>
          <TextInput accessibilityLabel="Title" value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })}
            placeholder={draft.kind === 'task' ? 'Task name' : 'Title (optional)'} placeholderTextColor={palette.onSurfaceVariant}
            maxLength={100} style={[type.bodyMd, styles.input]} />
          {draft.kind === 'task' ? <>
            <DateField label="Due date" value={draft.detail} onChange={(detail) => setDraft({ ...draft, detail })} />
            {draft.detail ? <ClockField label="Reminder time (optional)" value={draft.reminder} onChange={(reminder) => setDraft({ ...draft, reminder })} /> : null}
            {draft.reminder ? <GoalButton label="Clear reminder" onPress={() => setDraft({ ...draft, reminder: '' })} /> : null}
            {draft.reminder && !clockFormat.test(draft.reminder) ? <Text style={[type.bodySm, styles.muted]}>Enter a 24-hour time, for example 09:00.</Text> : null}
            {draft.detail ? <GoalButton label="Clear due date" onPress={() => setDraft({ ...draft, detail: '', reminder: '' })} /> : null}
          </> : (
            <TextInput accessibilityLabel="Note body" value={draft.detail}
              onChangeText={(detail) => setDraft({ ...draft, detail })} placeholder="Write a note"
              placeholderTextColor={palette.onSurfaceVariant} multiline maxLength={5000}
              style={[type.bodyMd, styles.input, styles.note]} />
          )}
          <GoalButton label={draft.kind === 'task' ? 'Save task' : 'Save note'} onPress={save}
            disabled={!(draft.kind === 'task' ? draft.title : draft.detail).trim() || (!!draft.reminder && !clockFormat.test(draft.reminder))} primary />
        </ActionSheet>
      ) : null}
    </MealScreen>
  );
}

const styles = StyleSheet.create({
  taskRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  taskBody: { flex: 1, minHeight: 48, justifyContent: 'center' },
  check: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 23, height: 23, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderColor: palette.primary, borderWidth: 1.5 },
  tabs: { flexDirection: 'row', borderRadius: 14, backgroundColor: palette.surfaceContainer },
  tab: { minHeight: 46, alignItems: 'center', justifyContent: 'center', padding: 5, borderRadius: 14 },
  active: { backgroundColor: palette.primary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  list: { gap: spacing.sm },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
  input: { minHeight: 48, padding: spacing.md, backgroundColor: palette.surfaceContainer, color: palette.onSurface, borderRadius: radii.sm },
  note: { minHeight: 120, textAlignVertical: 'top' },
});
