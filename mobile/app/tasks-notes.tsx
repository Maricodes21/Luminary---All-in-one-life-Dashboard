import { useEffect, useState } from 'react';
import { Text, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';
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
  const { taskId, noteId, capture, view: initialView } = useLocalSearchParams<{ taskId?: string; noteId?: string; view?: string; capture?: string }>();
  const tasks = useProductionStore((s) => s.dailyTasks);
  const notes = useProductionStore((s) => s.quickNotes);
  const saveTask = useProductionStore((s) => s.saveDailyTask);
  const saveNote = useProductionStore((s) => s.saveQuickNote);
  const toggle = useProductionStore((s) => s.toggleDailyTask);
  const [view, setView] = useState<'today' | 'task' | 'note'>(initialView === 'task' || initialView === 'note' ? initialView : 'today');
  const [draft, setDraft] = useState<Draft | null>(() => capture === 'task' || capture === 'note' ? blank(capture) : null);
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
  const taskRows = view === 'today' ? tasks.filter((task) => task.dueDate === today) : tasks;
  const noteRows = view === 'today' ? notes.slice(0, 3) : notes.filter((note) =>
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
    <MealScreen title="Tasks & notes">
      <View style={styles.actions}>
        <GoalButton label="Due today" primary={view === 'today'} onPress={() => setView('today')} />
        <GoalButton label="All to-dos" primary={view === 'task'} onPress={() => setView('task')} />
        <GoalButton label="All notes" primary={view === 'note'} onPress={() => setView('note')} />
      </View>
      <View style={styles.actions}>
        {view !== 'note' ? <GoalButton label="Add task" onPress={() => setDraft(blank('task'))} /> : null}
        {view !== 'task' ? <GoalButton label="New note" onPress={() => setDraft(blank('note'))} /> : null}
      </View>
      {view !== 'note' ? (
        <Card style={styles.list}>
          <Text accessibilityRole="header" style={[type.titleMd, styles.title]}>{view === 'today' ? 'Due today' : 'To-dos'}</Text>
          {!taskRows.length ? <Text style={[type.bodyMd, styles.muted]}>No tasks here yet.</Text> : null}
          {taskRows.map((task) => <View key={task.id} style={styles.actions}>
            <QuickActionTile icon={task.completedOn ? 'check' : 'calendar'} label={task.title}
              detail={task.completedOn ? 'Completed' : task.dueDate ?? 'No due date'}
              onPress={() => setDraft({ kind: 'task', id: task.id, title: task.title, detail: task.dueDate ?? '', reminder: task.reminderTime ?? '' })} />
            <GoalButton label={task.completedOn ? 'Reopen' : 'Mark done'} onPress={() => toggle(task.id, today)} />
          </View>)}
        </Card>
      ) : null}
      {view !== 'task' ? (
        <Card style={styles.list}>
          <Text accessibilityRole="header" style={[type.titleMd, styles.title]}>Quick notes</Text>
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
            {draft.detail ? <TextInput accessibilityLabel="Reminder time" value={draft.reminder ?? ''}
                onChangeText={(reminder) => setDraft({ ...draft, reminder })} placeholder="Reminder time (optional, 09:00)"
                placeholderTextColor={palette.onSurfaceVariant} style={[type.bodyMd, styles.input]} /> : null}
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  list: { gap: spacing.sm },
  title: { color: palette.onSurface },
  muted: { color: palette.onSurfaceVariant },
  input: { minHeight: 48, padding: spacing.md, backgroundColor: palette.surfaceContainer, color: palette.onSurface, borderRadius: radii.sm },
  note: { minHeight: 120, textAlignVertical: 'top' },
});
