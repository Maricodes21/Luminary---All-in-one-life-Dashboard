import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { HabitTimeField } from '@/components/habits/HabitTimeField';
import { SelectField } from '@/components/onboarding/SelectField';
import { DateField } from '@/components/ui/DateField';
import { Icon } from '@/components/ui/Icon';
import { habitCategories } from '../../lib/habitPresets';
import { isHabitActiveOn, localDateFromKey, localDateKey, nextLocalDate } from '@/lib/habits';
import { assignedWindow, usualWorkdays, windowGroups } from '@/lib/dayWindows';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useProductionStore, type HabitSchedule } from '@/stores/useProductionStore';

const dayChoices = [
  { value: 1, label: 'Mon', day: 'Monday' },
  { value: 2, label: 'Tue', day: 'Tuesday' },
  { value: 3, label: 'Wed', day: 'Wednesday' },
  { value: 4, label: 'Thu', day: 'Thursday' },
  { value: 5, label: 'Fri', day: 'Friday' },
  { value: 6, label: 'Sat', day: 'Saturday' },
  { value: 0, label: 'Sun', day: 'Sunday' },
] as const;
const categoryChoices = habitCategories.map((item) => ({ value: item, label: item }));

export default function NewHabit() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { replaceId, effectiveDate, from, windowId } = useLocalSearchParams<{ from?: string; windowId?: string; replaceId?: string; effectiveDate?: string }>();
  const existing = useProductionStore((state) => state.habits.find((habit) => habit.id === replaceId));
  const addHabit = useProductionStore((state) => state.addHabit);
  const substituteHabit = useProductionStore((state) => state.substituteHabit);
  const today = localDateKey(new Date());
  const earliestDate = existing ? nextLocalDate(today) : today;
  const [name, setName] = useState('');
  const [category, setCategory] = useState(existing?.category ?? 'Mind');
  const work = useTrackerPreferences((state) => state.values.work);
  const [timeWindow, setTimeWindow] = useState<HabitSchedule['timeWindow']>(() =>
    existing?.schedule?.timeWindow ?? assignedWindow(windowGroups(work), windowId));
  const [days, setDays] = useState<number[]>(() => {
    if (existing?.schedule) return existing.schedule.days;
    const usual = windowId === 'work' ? usualWorkdays(work) : [1, 2, 3, 4, 5];
    const initialDay = localDateFromKey(effectiveDate && effectiveDate >= earliestDate ? effectiveDate : today).getDay();
    return windowId ? [...new Set([...usual, initialDay])] : usual;
  });
  const [weeklyTarget, setWeeklyTarget] = useState(existing?.schedule?.weeklyTarget ?? 5);
  const [activeFrom, setActiveFrom] = useState(() => effectiveDate && effectiveDate >= earliestDate ? effectiveDate : earliestDate);
  const [error, setError] = useState('');
  const target = Math.min(weeklyTarget, days.length);

  function toggleDay(day: number) {
    setError('');
    setDays((current) => current.includes(day) ? current.filter((value) => value !== day) : [...current, day]);
  }

  function save() {
    const trimmed = name.trim();
    if (!trimmed) { setError('Give this habit a name.'); return; }
    if (!days.length) { setError('Choose at least one scheduled day.'); return; }
    if (activeFrom < earliestDate || localDateKey(localDateFromKey(activeFrom)) !== activeFrom) {
      setError(existing ? 'Choose tomorrow or a later date.' : 'Choose today or a later date.');
      return;
    }
    if (replaceId && (!existing || !isHabitActiveOn(existing, activeFrom))) {
      setError('Choose a date when the original habit is active.');
      return;
    }
    const schedule = { days, timeWindow, weeklyTarget: target };
    if (existing) substituteHabit(existing.id, activeFrom, { name: trimmed, category, schedule });
    else addHabit(trimmed, { category, schedule, activeFrom });
    if (from === 'plan' && router.canGoBack()) router.back();
    else router.dismissTo('/habits');
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing['2xl'] }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Back">
            <Icon name="back" />
          </Pressable>
          <Text accessibilityRole="header" style={[type.displaySm, styles.title]}>{replaceId ? 'Substitute habit' : 'New habit'}</Text>
        </View>
        {existing ? <Text style={[type.bodyMd, styles.muted]}>Replace {existing.name} from the date you choose. Earlier history will stay.</Text> : null}

        <View style={styles.formCard}>
          <View style={styles.field}>
            <Text style={[type.bodySm, styles.muted]}>Habit name</Text>
            <TextInput
              value={name}
              onChangeText={(value) => { setName(value); setError(''); }}
              placeholder="Pack lunch before bed"
              placeholderTextColor={palette.onSurfaceVariant}
              style={[type.bodyMd, styles.input]}
              accessibilityLabel="Habit name"
            />
          </View>
          <SelectField label="Category" value={category} options={categoryChoices} onChange={setCategory} />
          <HabitTimeField value={timeWindow} onChange={(id) => {
            setTimeWindow(id);
            const suggested = usualWorkdays(work);
            if (id === 'work' && suggested.length) { setDays(suggested); setWeeklyTarget(suggested.length); }
          }} />
          <View style={styles.field}>
            <Text style={[type.labelSm, styles.muted]}>Scheduled days</Text>
            <View style={styles.dayRow}>
              {dayChoices.map(({ value, label, day }) => {
                const selected = days.includes(value);
                return (
                  <Pressable
                    key={value}
                    onPress={() => toggleDay(value)}
                    style={[styles.dayChip, selected && styles.dayChipSelected]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`Schedule ${day}`}
                  >
                    <Text style={[type.bodySm, selected ? styles.onPrimary : styles.muted]}>{label.slice(0,2)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {days.length > 1 ? (
            <SelectField
              label="Weekly target"
              value={target}
              options={Array.from({ length: days.length }, (_, index) => ({ value: index + 1, label: `${index + 1}` }))}
              onChange={setWeeklyTarget}
            />
          ) : null}
          <DateField
            label={existing ? 'Substitute from' : 'Start date'}
            value={activeFrom}
            onChange={(date) => { setActiveFrom(date); setError(''); }}
            minimumDate={localDateFromKey(earliestDate)}
          />
        </View>

        {error ? <Text style={[type.bodySm, styles.error]} accessibilityRole="alert">{error}</Text> : null}
        <Pressable onPress={save} style={styles.saveButton} accessibilityRole="button">
          <Text style={[type.titleMd, styles.onPrimary]}>{replaceId ? 'Use this substitute' : 'Add habit'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconButton: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHigh },
  title: { color: palette.onSurface, flexShrink: 1 },
  muted: { color: palette.onSurfaceVariant },
  onPrimary: { color: palette.onPrimary },
  formCard: { gap: spacing.lg },
  field: { gap: spacing.sm },
  input: { minHeight: spacing['2xl'], paddingHorizontal: spacing.md, borderRadius: radii.md, color: palette.onSurface, backgroundColor: palette.surfaceContainerHigh },
  dayRow: { flexDirection: 'row', gap: 3 },
  dayChip: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm, backgroundColor: palette.surfaceContainerHigh },
  dayChipSelected: { backgroundColor: palette.primary },
  error: { color: palette.error },
  saveButton: { minHeight: spacing['2xl'], alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, backgroundColor: palette.primary },
});
