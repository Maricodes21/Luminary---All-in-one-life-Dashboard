import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { useProductionStore } from '@/stores/useProductionStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { Icon } from './Icon';

export function TrackerTitle({ title }: { title: string }) {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 375;
  const profile = useProductionStore((state) => state.profileSettings.displayName);
  const account = useAuthStore((state) => state.displayName);
  const initial = (account?.trim() || profile?.trim())?.[0]?.toUpperCase();
  return <View style={styles.group}>
    <View style={styles.row}>
      <Icon name="sun" size={25} />
      <Text style={[type.headlineSm, styles.title]}>Luminary</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Profile" style={[styles.button, styles.avatar]}
        onPress={() => router.push('/(tabs)/profile')}>
        {initial ? <Text style={[type.titleLg, styles.ink]}>{initial}</Text> : <Icon name="profile" />}
      </Pressable>
    </View>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[type.displayMd, styles.title, narrow && styles.narrow]}>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="All trackers" style={[styles.button, styles.pill]}
        onPress={() => router.navigate('/(tabs)/log')}>
        <Icon name="grid" size={19} />
        <Text style={[type.titleSm, styles.ink]}>All trackers</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  title: { flexGrow: 1, color: palette.primary, letterSpacing: -1 },
  ink: { color: palette.primary },
  button: { minHeight: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainer },
  narrow: { fontSize: 29, lineHeight: 35 },
  pill: { borderRadius: radii.md, flexDirection: 'row', paddingHorizontal: 10, gap: 6 },
  avatar: { width: 42, borderRadius: radii.pill },
});
