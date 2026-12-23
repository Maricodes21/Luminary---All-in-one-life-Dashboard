import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { spacing } from '@luminary/design-system';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { QuickActionTile } from '@/components/ui/QuickActionTile';

const destinations = [
  { icon: 'meals', title: 'Meals', detail: 'Log food or find a recipe', route: '/(tabs)/meals' },
  { icon: 'health', title: 'Health', detail: 'Plan or record movement', route: '/(tabs)/health' },
  { icon: 'money', title: 'Money', detail: 'Log spending or plan savings', route: '/(tabs)/money' },
  { icon: 'journal', title: 'Journal', detail: 'Write or read a note', route: '/(tabs)/journal' },
] as const;

export default function LogScreen() {
  const router = useRouter();
  return (
    <WorkspaceScreen title="Trackers">
      <View style={styles.list}>
        <QuickActionTile icon="journal" label="Tasks & notes" detail="Capture a task or a note" onPress={() => router.push('/tasks-notes')} />
        <QuickActionTile icon="headphones" label="Mood & music" onPress={() => router.push('/mood')} />
        <QuickActionTile icon="calendar" label="History" detail="Review dated records" onPress={() => router.push('/history')} />
        {destinations.map(({ icon, title, detail, route }) => (
          <QuickActionTile key={title} icon={icon} label={title} detail={detail} onPress={() => router.navigate(route)} />
        ))}
      </View>
    </WorkspaceScreen>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.sm } });
