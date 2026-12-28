import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { Icon } from '@/components/ui';
import { GoalButton } from '@/components/growth/GoalButton';
import { plannedTime } from '@/lib/meals/planPresentation';
import type { MealTimes } from '@/lib/trackerPreferences';
import { ClockField } from './TimeFields';

const meals = ['breakfast', 'lunch', 'snack', 'dinner'] as const;

export function MealTimesEditor({ times, onChange, expanded = false }: {
  times?: MealTimes; onChange: (times?: MealTimes) => void; expanded?: boolean;
}) {
  const [open, setOpen] = useState(expanded);
  return <View style={{ gap: 12 }}>
    {!expanded && (
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel="Meal times" onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 10 }}>
        <Icon name="clock" />
        <View style={{ flex: 1 }}>
          <Text style={[type.titleLg, { color: palette.primary }]}>Meal times</Text>
          <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
            {times ? meals.map((key) => plannedTime(key, times)).join(' · ') : 'Optional · Set your usual eating times'}
          </Text>
        </View>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><Icon name="chevron" size={16} /></View>
      </Pressable>
    )}
    {open && <View style={{ padding: 14, gap: 14, borderRadius: radii.md, backgroundColor: palette.surfaceContainerLow }}>
      <Text style={[type.bodyMd, { color: palette.onSurfaceVariant }]}>
        These times apply every day to current and future plans. Meals during a shift appear under Work.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {meals.map((key) => <View key={key} style={{ flex: 1, minWidth: '45%' }}>
          <ClockField label={key[0].toUpperCase() + key.slice(1)} value={plannedTime(key, times)}
            onChange={(value) => onChange({ ...times, [key]: value })} />
        </View>)}
      </View>
      {times && <GoalButton label="Reset meal times" onPress={() => onChange(undefined)} />}
    </View>}
  </View>;
}
