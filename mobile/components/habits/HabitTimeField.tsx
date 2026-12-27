import { SelectField } from '@/components/onboarding/SelectField';
import { windowGroups } from '@/lib/dayWindows';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';

export function HabitTimeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const work = useTrackerPreferences((state) => state.values.work);
  const options = windowGroups(work).map((item) => ({ value: item.id, label: item.name }));
  if (!options.some((item) => item.value === value)) options.push({ value, label: value === 'work' ? 'Work · hours unset' : 'Any time' });
  return <SelectField label="Time window" value={value} options={options} onChange={onChange} />;
}
