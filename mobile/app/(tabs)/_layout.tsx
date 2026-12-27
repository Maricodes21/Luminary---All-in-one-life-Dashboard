import { Tabs } from 'expo-router';
import { View, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, glass, radii, spacing, type } from '@luminary/design-system';
import { Icon } from '@/components/ui/Icon';

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={styles.host}>
      <Tabs backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: true,
          tabBarLabelStyle: { ...type.bodySm, paddingBottom: 2 },
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.onSurfaceVariant,
          tabBarActiveBackgroundColor: palette.surfaceContainer,
          tabBarItemStyle: { borderRadius: radii.md, marginHorizontal: spacing.xs, overflow: 'hidden' },
          tabBarStyle: {
            borderTopWidth: 0,
            backgroundColor: palette.surface,
            height: spacing['3xl'] + bottom,
            paddingBottom: spacing.xs + bottom,
            paddingTop: spacing.xs,
          },
          tabBarBackground: () => (
            <BlurView intensity={glass.intensity} tint={glass.tint} style={StyleSheet.absoluteFill}>
              <View style={[StyleSheet.absoluteFill, { backgroundColor: glass.fallbackBackground }]} />
            </BlurView>
          ),
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Today',
            tabBarIcon: ({ color }) => <Icon name="home" color={color} />,
          }}
        />
        <Tabs.Screen name="plan" options={{
          title: 'Plan',
          tabBarIcon: ({ color }) => <Icon name="calendar" color={color} />,
        }} />
        <Tabs.Screen
          name="log"
          options={{
            title: 'Trackers',
            tabBarIcon: ({ color }) => <Icon name="grid" color={color} />,
          }}
        />
        <Tabs.Screen
          name="growth"
          options={{
            title: 'Growth',
            tabBarIcon: ({ color }) => <Icon name="trend" color={color} />,
          }}
        />
        <Tabs.Screen name="profile" options={{ href: null }} />
        <Tabs.Screen name="journal" options={{ href: null }} />
        <Tabs.Screen name="meals" options={{ href: null }} />
        <Tabs.Screen name="health" options={{ href: null }} />
        <Tabs.Screen name="money" options={{ href: null }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, backgroundColor: palette.surface },
});
