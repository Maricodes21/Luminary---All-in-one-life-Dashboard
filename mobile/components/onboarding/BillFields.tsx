import { billTypes, type BillType } from '@/lib/budgetLedger';
import { SelectField } from './SelectField';

const days = Array.from({ length: 31 }, (_, i) => ({ label: 'Day ' + (i + 1), value: i + 1 }));
const categories = billTypes.map((value) => ({ value, label: value }));

export function BillFields({ category, day, setCategory, setDay }: {
  category?: BillType; day: number; setCategory: (value: BillType) => void; setDay: (day: number) => void;
}) {
  return <>
    <SelectField label="Bill type" value={category ?? 'Other'} options={categories} onChange={setCategory} />
    <SelectField label="Monthly due date" value={day} options={days} onChange={setDay} />
  </>;
}
