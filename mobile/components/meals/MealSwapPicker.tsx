import type { CatalogRecipe } from '@/lib/meals/catalog';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { Icon } from '@/components/ui/Icon';
import { useRecipeImage } from '@/hooks/useRecipeImage';
import { recipeImageUri } from '@/lib/meals/recipeImages';
import { getRecipeVisualSource } from '@/lib/meals/recipeVisuals';
import type { MealPlanEntry } from '@/lib/meals/types';

function Photo({ name, id, uri }: { name: string; id?: string; uri?: string | null }) {
  const local = getRecipeVisualSource(id);
  const image = useRecipeImage({ name, imageUri: uri ?? undefined }, !!local);
  return local || image?.uri
    ? <Image source={local ?? { uri: image?.uri }} style={styles.photo} contentFit="cover" />
    : <View style={styles.photo}><Icon name="meals" /></View>;
}

export function MealSwapPicker({ entry, options, onConfirm, onCancel, note }: {
  entry: MealPlanEntry;
  options: CatalogRecipe[];
  onConfirm: (recipe: CatalogRecipe) => void;
  onCancel?: () => void;
  note?: string;
}) {
  const [selection, setSelection] = useState<string>();
  const [showAll, setShowAll] = useState(false);
  const chosen = options.find((recipe) => recipe.id === selection);
  const difference = chosen && entry.nutrition
    ? Math.round(chosen.nutrition.calories) - Math.round(entry.nutrition.calories) : null;
  return <View style={styles.picker}>
    {onCancel && <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancel}>
      <Icon name="back" size={18} /><Text style={[type.titleMd, styles.ink]}>Back to review</Text>
    </Pressable>}
    <View style={styles.current}>
      <Text style={[type.labelMd, styles.ink]}>Current meal</Text>
      <View style={styles.row}>
        <Photo name={entry.name} id={entry.recipeId} uri={entry.imageUri ?? recipeImageUri(entry)} />
        <View style={styles.copy}>
          <Text style={[type.titleLg, styles.ink]}>{entry.name}</Text>
          {entry.nutrition && <Text style={[type.bodyMd, styles.muted]}>{Math.round(entry.nutrition.calories)} kcal</Text>}
        </View>
      </View>
    </View>
    {note && <Text style={[type.bodySm, styles.muted]}>{note}</Text>}
    {options.length ? <>
      <Text accessibilityRole="header" style={[type.titleMd, styles.heading]}>Choose a replacement</Text>
      <View accessibilityRole="radiogroup">
        {options.slice(0, showAll ? undefined : 4).map((recipe) => {
          const selected = recipe.id === selection;
          const energy = Math.round(recipe.nutrition.calories) + ' kcal';
          return <Pressable key={recipe.id} accessibilityRole="radio" aria-checked={selected} accessibilityState={{ checked: selected }}
            accessibilityLabel={recipe.name + ', ' + energy} onPress={() => setSelection(recipe.id)}
            style={[styles.row, selected && styles.selected]}>
            <Photo name={recipe.name} id={recipe.id} uri={recipeImageUri(recipe)} />
            <View style={styles.copy}>
              <Text style={[type.titleMd, styles.ink]}>{recipe.name}</Text>
              <Text style={[type.bodySm, styles.muted]}>{energy} · {recipe.prepMinutes + recipe.cookMinutes} min</Text>
            </View>
            <View style={[styles.radio, selected && styles.checked]}>
              {selected && <Icon name="check" size={16} color={palette.onPrimary} />}
            </View>
          </Pressable>;
        })}
      </View>
      {options.length > 4 && !showAll && !chosen &&
        <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} style={styles.cancel}>
          <Text style={[type.titleMd, styles.ink]}>See all {options.length} options</Text>
        </Pressable>}
      {difference != null && <Text accessibilityLiveRegion="polite" style={[type.titleMd, styles.ink]}>
        {difference === 0 ? 'Same calories' : Math.abs(difference) + ' kcal ' + (difference > 0 ? 'more' : 'less')}
      </Text>}
      <GoalButton primary label="Swap meal" disabled={!chosen} onPress={() => { if (chosen) onConfirm(chosen); }} />
    </> : onCancel ? <Text style={[type.bodyMd, styles.muted]}>No other recipes fit these preferences.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  picker: { gap: spacing.sm },
  current: { backgroundColor: palette.surfaceContainerLow, paddingTop: spacing.sm, paddingHorizontal: spacing.sm, borderRadius: radii.md },
  cancel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: spacing['2xl'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
  photo: { width: 60, height: 56, borderRadius: radii.sm, backgroundColor: palette.surfaceContainer, justifyContent: 'center', alignItems: 'center' },
  copy: { flex: 1, gap: spacing.xs },
  ink: { color: palette.primary },
  muted: { color: palette.onSurfaceVariant },
  heading: { color: palette.primary, backgroundColor: palette.surfaceContainer, padding: spacing.sm, borderRadius: radii.sm },
  radio: { width: spacing.lg, height: spacing.lg, borderRadius: radii.pill, borderWidth: 1, borderColor: palette.outline, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: palette.surfaceContainer, borderRadius: radii.sm },
  checked: { backgroundColor: palette.primary, borderColor: palette.primary },
});
