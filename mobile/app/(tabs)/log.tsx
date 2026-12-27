import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useMemo } from 'react';
import { localDateKey } from '@/lib/meals/dates';
import { habitDayLog } from '@/lib/habits';
import { useProductionStore } from '@/stores/useProductionStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useAuthStore } from '@/stores/useAuthStore';

const tiles = [
  { icon: 'meals', label: 'Meals', detail: 'Diary & meal plan', route: '/(tabs)/meals' },
  { icon: 'gym', label: 'Workouts', detail: 'Sessions & plans', route: '/(tabs)/health' },
  { icon: 'check', label: 'Habits', detail: 'Routines & windows', route: '/habits' },
  { icon: 'money', label: 'Budget', detail: 'Bills & savings', route: '/(tabs)/money' },
  { icon: 'tasks', label: 'To-dos', detail: 'Lists & reminders', route: { pathname: '/tasks-notes', params: { view: 'task' } } },
  { icon: 'edit', label: 'Notes', detail: 'Quick notes', route: { pathname: '/tasks-notes', params: { view: 'note' } } },
] as const;

function Arrow() {
  return <View style={styles.arrow}><Icon name="back" size={17} /></View>;
}

export default function LogScreen() {
  const router = useRouter();
  const name = useAuthStore((s) => s.displayName);
  const today = localDateKey(new Date());
  const meals = useMealsStore(activeMealsUser)?.meals;
  const habits = useProductionStore((s) => s.habits);
  const recent = useMemo(() => [
    ...(meals ?? []).filter((meal) => meal.localDate === today).sort((a, b) => b.consumedAt.localeCompare(a.consumedAt)).slice(0, 3)
      .map((meal) => ({ id: meal.id, title: meal.name, detail: meal.mealType + ' · ' + Math.round(meal.nutrition.calories) + ' kcal',
        icon: 'meals' as IconName, route: { pathname: meal.components?.length ? '/meals/manual-parts' : '/meals/manual', params: { id: meal.id } } as Href })),
    ...habitDayLog(habits, today).entries.filter(({ done }) => done).map(({ habit }) => ({
      id: habit.id, title: habit.name, detail: 'Habit completed', icon: 'check' as IconName, route: '/habits' as Href })),
  ].slice(0, 3), [habits, meals, today]);
  return <WorkspaceScreen title="Trackers" masthead={<View style={styles.brand}>
    <Icon name="sun" size={24} /><Text style={[type.headlineLg, styles.ink]}>Luminary</Text>
  </View>} action={<Pressable accessibilityRole="button" accessibilityLabel="Profile" style={styles.avatar} onPress={() => router.push('/(tabs)/profile')}>
    {name?.trim() ? <Text style={[type.headlineSm, styles.ink]}>{name.trim()[0].toUpperCase()}</Text> : <Icon name="profile" />}
  </Pressable>}>
    <View style={styles.grid}>
      {tiles.map(({ icon, label, detail, route }) =>
        <Pressable key={label} accessibilityRole="button" style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          onPress={() => router.navigate(route)}>
          <View style={styles.row}><Icon name={icon} size={30} /><Arrow /></View>
          <Text style={[type.titleLg, styles.ink]}>{label}</Text>
          <Text style={[type.bodySm, styles.detail]}>{detail}</Text>
        </Pressable>)}
    </View>
    <Pressable style={styles.line} accessibilityRole="button" onPress={() => router.push('/mood')}>
      <Icon name="headphones" size={24} /><Text style={[type.titleLg, styles.flex, styles.ink]}>Mood & music</Text><Arrow />
    </Pressable>
    <View style={styles.line}>
      <Text accessibilityRole="header" style={[type.headlineMd, styles.flex, styles.ink]}>Recent activity</Text>
      <Pressable style={styles.history} accessibilityRole="button" onPress={() => router.push('/history')}>
        <Text style={[type.titleMd, styles.ink]}>History</Text><Arrow />
      </Pressable>
    </View>
    {recent.map((item) => <Pressable key={item.icon + item.id} accessibilityRole="button" style={styles.line} onPress={() => router.push(item.route)}>
      <Icon name={item.icon} size={26} />
      <View style={styles.flex}><Text style={[type.titleMd, styles.ink]}>{item.title}</Text><Text style={[type.bodyMd, styles.detail]}>{item.detail}</Text></View>
      <Arrow />
    </Pressable>)}
    {!recent.length && <Text style={[type.bodyMd, styles.detail]}>No meals or habits logged today.</Text>}
    <Pressable style={styles.line} accessibilityRole="button" onPress={() => router.navigate('/(tabs)/journal')}>
      <Icon name="journal" /><Text style={[type.titleLg, styles.flex, styles.ink]}>Journal</Text><Arrow />
    </Pressable>
  </WorkspaceScreen>;
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 44, height: 44, borderRadius: radii.pill, backgroundColor: palette.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginHorizontal: -4 },
  tile: { flexGrow: 1, flexBasis: '47%', padding: 14, gap: 3, minHeight: 108, backgroundColor: palette.surfaceContainer, borderRadius: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  detail: { color: palette.onSurfaceVariant },
  flex: { flex: 1 },
  ink: { color: palette.primary },
  pressed: { backgroundColor: palette.surfaceContainerHigh },
  arrow: { transform: [{ rotate: '180deg' }] },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 58, gap: 10, borderBottomWidth: 1, borderColor: palette.outlineVariant, paddingBottom: 10 },
  history: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
});
