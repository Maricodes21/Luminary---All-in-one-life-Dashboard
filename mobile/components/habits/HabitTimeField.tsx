import { ChoiceGroup } from '@/components/ui/ChoiceGroup';
import { HABIT_TIME_WINDOWS } from '@/lib/habits';
import type { HabitSchedule } from '@/stores/useProductionStore';

const options = [...HABIT_TIME_WINDOWS, { value: 'anytime', label: 'No time' }] as const;

type TimeWindow = HabitSchedule['timeWindow'];

export function HabitTimeField({ value, onChange }: { value: TimeWindow; onChange: (value: TimeWindow) => void }) {
  return (
    <ChoiceGroup
      label="Time of day (optional)"
      value={value}
      options={options}
      onChange={(window) => onChange(window === value ? 'anytime' : window)}
    />
  );
}
