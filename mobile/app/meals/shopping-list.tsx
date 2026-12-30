import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { estimateGroceries, formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { shiftDay } from '@/lib/growth';
import { localDateKey } from '@/lib/meals/dates';
import { useProductionStore } from '@/stores/useProductionStore';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { NumberField } from '@/components/ui';
import { GoalButton } from '@/components/growth/GoalButton';
import { MealScreen } from '@/components/meals/MealScreen';
import { Icon } from '@/components/ui/Icon';
import { shoppingPrices, buildShoppingList, groupShoppingList, type ShoppingCategory, type ShoppingItem } from '@/lib/meals/shoppingList';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

const categories: ShoppingCategory[] = ['Produce', 'Protein', 'Dairy', 'Pantry', 'Frozen', 'Other'];

export default function ShoppingListScreen() {
  const user = useMealsStore(activeMealsUser);
  const { id, week } = useLocalSearchParams<{ id?: string; week?: string }>();
  const plan = (id ? user?.plans.find((plan) => plan.id === id) : user?.plans[0]) ?? null;
  const allowance = useProductionStore((state) => state.groceryAllowance);
  const expenses = useProductionStore((state) => state.expenses);
  const savedPrices = useProductionStore((state) => state.groceryPrices);
  const prices = useMemo(() => shoppingPrices(savedPrices), [savedPrices]);
  const setPrice = useProductionStore((state) => state.setGroceryPrice);
  const [weekOffset, setWeekOffset] = useState(() => Math.min(Math.ceil((plan?.periodDays ?? 7) / 7) - 1, Math.max(0, Number.parseInt(week ?? '0', 10) || 0)));
  const [pricing, setPricing] = useState<ShoppingItem | null>(null);
  const [priceDraft, setPriceDraft] = useState({ pack: '', rand: '', pantry: '' });
  const isMonth = (plan?.periodDays ?? 0) > 7;
  const from = plan ? shiftDay(new Date(plan.weekOf + 'T12:00:00'), weekOffset * 7) : null;
  const fromKey = from ? localDateKey(from) : '';
  const through = from ? localDateKey(shiftDay(from, 7)) : '';
  const lastDay = plan ? localDateKey(shiftDay(new Date(plan.weekOf + 'T12:00:00'), (plan.periodDays ?? 7) - 1)) : '';
  const items = useMemo(() => {
    if (!plan) return [];
    return buildShoppingList(isMonth
      ? { ...plan, entries: plan.entries.filter((entry) => entry.localDate >= fromKey && entry.localDate < through) }
      : plan);
  }, [plan, isMonth, fromKey, through]);
  const ingredients = useMemo(() => groupShoppingList(items), [items]);
  const estimate = estimateGroceries(items, prices);
  const today = localDateKey(new Date());
  const estimateDate = fromKey > today ? fromKey : today;
  const available = allowance ? groceryRemaining(allowance, expenses, estimateDate) : null;
  const unitCount = Number(priceDraft.pack.replace(',', '.'));
  const priceRand = Number(priceDraft.rand.replace(',', '.'));
  const pantry = Number(priceDraft.pantry.replace(',', '.'));
  const priceValid = Number.isFinite(unitCount) && unitCount > 0 && priceDraft.rand.trim() &&
    Number.isFinite(priceRand) && priceRand >= 0 && Number.isFinite(pantry) && pantry >= 0;
  const [checked, setChecked] = useState<string[]>([]);
  const [openCategories, setOpenCategories] = useState<ShoppingCategory[]>(['Produce']);
  const sections = categories
    .map((title) => ({ title, data: ingredients.filter((item) => item.category === title) }))
    .filter((section) => section.data.length);
  const collected = ingredients.filter((item) => checked.includes(item.id)).length;
  const progress = ingredients.length ? collected / ingredients.length : 0;
  return (
    <MealScreen
      title="Shopping list"
      subtitle={plan ? `${plan.title} · ${ingredients.length} ingredients` : 'Build a meal plan first'}
    >
      {isMonth && from ? (
        <View style={styles.line}>
          <GoalButton label="Previous shop" disabled={weekOffset === 0} onPress={() => { setWeekOffset(weekOffset - 1); setChecked([]); }} />
          <Text style={[type.bodyMd, styles.title]}>{from.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text>
          <GoalButton label="Next shop" disabled={through > lastDay} onPress={() => { setWeekOffset(weekOffset + 1); setChecked([]); }} />
        </View>
      ) : null}
      {items.length ? (
        <>
          <View style={styles.summary}>
            <View style={styles.line}>
              <View style={styles.copy}>
                <Text style={[type.titleMd, styles.title]}>{formatRand(estimate.knownCents)} in priced packs</Text>
                {!!estimate.missing && <Text style={[type.bodySm, styles.muted]}>{estimate.missing} quantities need prices</Text>}
                {available != null ? <Text style={[type.bodySm, styles.muted]}>
                {formatRand(available)} {estimateDate > today ? 'planned' : 'left'} for this {allowance?.period}
              </Text> : null}
              </View>
              <Icon name="receipt" size={24} />
            </View>
            <View style={styles.line}>
              <Text style={[type.titleMd, styles.title]}>{Math.round(progress * 100)}% collected</Text>
              <Text style={[type.bodySm, styles.muted]}>{collected} / {ingredients.length} items</Text>
            </View>
            <View style={styles.track}><View style={[styles.progress, { width: `${progress * 100}%` }]} /></View>
          </View>
          <View style={styles.categories}>
            {sections.map((section) => {
              const open = openCategories.includes(section.title);
              const completed = section.data.filter((item) => checked.includes(item.id)).length;
              return (
                <View key={section.title} style={styles.categoryCard}>
                  <Pressable
                    onPress={() =>
                      setOpenCategories((current) =>
                        current.includes(section.title)
                          ? current.filter((title) => title !== section.title)
                          : [...current, section.title],
                      )
                    }
                    style={styles.categoryHeader}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                  >
                    <View style={styles.copy}>
                      <Text style={[type.titleMd, styles.title]}>{section.title}</Text>
                      <Text style={[type.bodySm, styles.muted]}>
                        {completed}/{section.data.length} collected
                      </Text>
                    </View>
                    <Text style={[type.titleLg, styles.chevron]}>{open ? '−' : '+'}</Text>
                  </Pressable>
                  {open
                    ? section.data.map((item) => {
                        const done = checked.includes(item.id);
                        return (
                          <View key={item.id} style={styles.ingredient}>
                            <Pressable
                              onPress={() =>
                                setChecked((current) =>
                                  current.includes(item.id)
                                    ? current.filter((id) => id !== item.id)
                                    : [...current, item.id],
                                )
                              }
                              style={styles.row}
                              accessibilityRole="checkbox"
                              aria-checked={done}
                              accessibilityState={{ checked: done }}
                            >
                              <View style={[styles.check, done && styles.checkDone]}>
                                {done ? (
                                  <Icon name="check" size={16} color={palette.onPrimary} />
                                ) : null}
                              </View>
                              <View style={styles.copy}>
                                <Text style={[type.titleMd, done ? styles.done : styles.title]}>
                                  {item.name}
                                </Text>
                                <Text style={[type.bodySm, styles.muted]}>
                                  {item.quantities.map((part) => formatQuantity(part.quantity, part.unit)).join(' + ')}
                                  {item.quantities.length === 1 && ' · ' + item.quantities[0].mealCount +
                                    (item.quantities[0].mealCount === 1 ? ' meal' : ' meals')}
                                </Text>
                              </View>
                            </Pressable>
                            <View style={styles.prices}>
                              {item.quantities.map((part) => (
                                <Pressable key={part.id} style={styles.priceButton} accessibilityRole="button"
                                  accessibilityLabel={(prices[part.id] ? 'Edit pack price' : 'Add pack price') + ' for ' + item.name + ' in ' + part.unit}
                                  onPress={() => {
                                    const existing = prices[part.id];
                                    setPriceDraft(existing
                                      ? { pack: String(existing.packQuantity), rand: String(existing.priceCents / 100), pantry: String(existing.onHand) }
                                      : { pack: '', rand: '', pantry: '' });
                                    setPricing(part);
                                  }}>
                                  {prices[part.id]
                                    ? <Text style={[type.labelMd, styles.title]}>{formatRand(prices[part.id].priceCents)}</Text>
                                    : <Icon name="receipt" size={18} color={palette.onSurfaceVariant} />}
                                  {item.quantities.length > 1 && <Text style={[type.bodySm, styles.muted]}>{part.unit}</Text>}
                                </Pressable>
                              ))}
                            </View>
                          </View>
                        );
                      })
                    : null}
                </View>
              );
            })}
          </View>
        </>
      ) : (
        <View style={styles.empty}>
          <Text style={[type.titleMd, styles.title]}>No ingredients yet</Text>
          <Text style={[type.bodySm, styles.muted]}>
            Generate a meal plan to build one combined list.
          </Text>
        </View>
      )}
      <ActionSheet visible={!!pricing} title={pricing ? pricing.name + ' · ' + pricing.unit : 'Pack price'} onClose={() => setPricing(null)}>
        <NumberField label="Pack size" value={priceDraft.pack} onChangeText={(pack) => setPriceDraft({ ...priceDraft, pack })}
          min={0} unit={pricing?.unit} showStepper={false} />
        <NumberField label="Price per pack" value={priceDraft.rand} onChangeText={(rand) => setPriceDraft({ ...priceDraft, rand })}
          min={0} unit="R" showStepper={false} />
        <NumberField label="On hand" value={priceDraft.pantry} onChangeText={(pantry) => setPriceDraft({ ...priceDraft, pantry })}
          min={0} unit={pricing?.unit} showStepper={false} />
        <GoalButton label="Save pack price" primary disabled={!priceValid} onPress={() => {
          if (!pricing || !priceValid) return;
          setPrice(pricing.id, { packQuantity: unitCount, priceCents: Math.round(priceRand * 100), onHand: pantry, recordedOn: today });
          setPricing(null);
        }} />
      </ActionSheet>
    </MealScreen>
  );
}

function formatQuantity(quantity: number, unit: string) {
  if (!quantity) return unit === 'item' ? 'As needed' : unit;
  const plural = quantity > 1 && ['cup', 'can', 'item', 'slice', 'clove'].includes(unit);
  return String(quantity) + ' ' + unit + (plural ? 's' : '');
}
const styles = StyleSheet.create({
  summary: { backgroundColor: palette.surfaceContainerLow, padding: spacing.md, borderRadius: radii.md, gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  track: { height: spacing.sm, backgroundColor: palette.surfaceContainerHighest, borderRadius: radii.pill, overflow: 'hidden' },
  progress: { height: '100%', backgroundColor: palette.primary },
  prices: { gap: spacing.xs, paddingVertical: spacing.xs, alignItems: 'flex-end', paddingHorizontal: spacing.xs, maxWidth: '42%' },
  priceButton: { flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.sm, minHeight: spacing['2xl'],
    minWidth: spacing['2xl'], alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm, backgroundColor: palette.surfaceContainerLow },
  ingredient: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.outlineVariant },
  categories: { gap: spacing.sm },
  categoryCard: { overflow: 'hidden', borderRadius: radii.sm },
  categoryHeader: {
    minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.sm, backgroundColor: palette.surfaceContainer,
  },
  chevron: { color: palette.primary },
  row: { flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
  check: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    borderWidth: 1, borderColor: palette.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDone: { backgroundColor: palette.primary },
  copy: { flex: 1 },
  title: { color: palette.onSurface },
  done: { color: palette.onSurfaceVariant, textDecorationLine: 'line-through' },
  muted: { color: palette.onSurfaceVariant, marginTop: 2 },
  empty: { padding: spacing.lg, alignItems: 'center', gap: spacing.xs },
});
