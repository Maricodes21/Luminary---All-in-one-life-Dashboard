import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { useRecipeImage } from '@/hooks/useRecipeImage';
import { getRecipeVisualSource } from '@/lib/meals/recipeVisuals';
import { recipeImageUri } from '@/lib/meals/recipeImages';
import type { MealPlanEntry } from '@/lib/meals/types';
import { Icon } from '@/components/ui/Icon';

export function PlannedMealRow({ entry, detail, onOpen, onSwap, onRemove, disabled, logged }: {
  entry: MealPlanEntry; detail: string; onOpen?: () => void; onSwap?: () => void;
  onRemove: () => void; disabled?: boolean; logged?: boolean;
}) {
  const source = getRecipeVisualSource(entry.recipeId);
  const image = useRecipeImage({ name: entry.name, imageUri: entry.imageUri ?? recipeImageUri(entry) }, !!source);
  const openLabel = (logged ? 'View log for ' : 'Review portion for ') + entry.name;
  return <View style={styles.row}>
    <Pressable accessibilityRole={onOpen ? 'button' : undefined} disabled={!onOpen} accessibilityLabel={onOpen ? openLabel : undefined} style={styles.main} onPress={onOpen}>
      {source || image?.uri
        ? <Image source={source ?? { uri: image?.uri }} style={styles.photo} contentFit="cover" />
        : <View style={styles.photo}><Icon name="meals" /></View>}
      <View style={styles.copy}>
        <Text style={[type.bodySm, styles.muted]}>{detail}</Text>
        <Text style={[type.titleMd, styles.ink]}>{entry.name}</Text>
        {entry.nutrition && <Text style={[type.bodySm, styles.muted]}>{Math.round(entry.nutrition.calories)} kcal</Text>}
      </View>
    </Pressable>
    {onSwap && <View style={styles.controls}>
      {onOpen && <Pressable accessibilityRole="button" accessibilityLabel={(logged ? 'View log for ' : 'Log ') + entry.name} style={styles.control} onPress={onOpen}>
        <View style={[styles.button, styles.primary]}><Text style={[type.labelMd, styles.light]}>{logged ? 'Logged' : 'Log'}</Text></View>
      </Pressable>}
      {!logged && <Pressable accessibilityRole="button" accessibilityLabel={'Swap ' + entry.name} style={styles.control} onPress={onSwap}>
        <View style={styles.button}><Icon name="swap" size={15} /><Text style={[type.labelMd, styles.ink]}>Swap</Text></View>
      </Pressable>}
    </View>}
    <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled: !!disabled }}
      accessibilityLabel={(onOpen ? 'Delete ' : 'Remove ' + entry.mealType + ' ') + entry.name}
      onPress={onRemove} style={styles.remove}>
      <Icon name="trash" size={18} color={disabled ? palette.outline : palette.error} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.outlineVariant },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 78, paddingRight: 4 },
  photo: { width: '30%', maxWidth: 88, aspectRatio: 1, minHeight: 54, borderRadius: radii.md, backgroundColor: palette.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  muted: { color: palette.onSurfaceVariant },
  ink: { color: palette.primary },
  light: { color: palette.onPrimary },
  controls: { minWidth: 68 },
  control: { minHeight: 44, justifyContent: 'center' },
  button: { flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center', minHeight: 34, borderColor: palette.primary, borderWidth: 1, paddingHorizontal: 6, borderRadius: radii.sm },
  primary: { backgroundColor: palette.primary },
  remove: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
});
