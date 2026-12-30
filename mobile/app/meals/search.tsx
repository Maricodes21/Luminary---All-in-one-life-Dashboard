import { foodRegion } from '@/lib/meals/foodRegion';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { MealCard } from '@/components/meals/MealCard';
import { MealScreen } from '@/components/meals/MealScreen';
import { Icon } from '@/components/ui/Icon';
import { foodGroup, parseFoodQuery } from '@/lib/meals/foodRanking';
import { foodWeights, searchPortion } from '@/lib/meals/foodPortions';
import { offlineMatches, searchFoods } from '@/lib/meals/search';
import type { FoodSearchResult } from '@/lib/meals/types';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

export default function FoodSearchScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodSearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const requestSequence = useRef(0);
  const user = useMealsStore(activeMealsUser);
  const locale = `en-${foodRegion()}`;

  const runSearch = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (trimmed.length < 2) return;
      const requestId = ++requestSequence.current;
      setLoading(true);
      const initial = offlineMatches(trimmed, user?.meals ?? []);
      setResults(initial.slice(0, 20));
      const found = await searchFoods(trimmed, locale, user?.meals ?? [], { initial });
      if (requestId !== requestSequence.current) return;
      setResults(found);
      setSearched(true);
      setLoading(false);
    },
    [locale, user?.meals],
  );

  useEffect(() => {
    if (query.trim().length < 2) {
      requestSequence.current += 1;
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    const timeout = setTimeout(() => {
      void runSearch(query);
    }, 350);
    return () => clearTimeout(timeout);
  }, [query, runSearch]);

  const request = parseFoodQuery(query);
  const choose = (result: FoodSearchResult) => {
    const portion = searchPortion(result, request);
    const nutrition = portion?.nutrition ?? result.nutrition;
    router.push({
      pathname: '/meals/manual',
      params: {
        name: result.name,
        calories: nutrition?.calories?.toString() ?? '',
        protein: nutrition?.proteinG?.toString() ?? '',
        carbs: nutrition?.carbsG?.toString() ?? '',
        fat: nutrition?.fatG?.toString() ?? '',
        quantity: portion?.quantity.toString(),
        unit: portion?.unit,
        weights: JSON.stringify(foodWeights(result)),
        imageUri: result.imageUri,
        providerId: result.providerId,
        source: result.source,
        sourceUrl: result.sourceUrls?.[0],
        retrievedAt: result.retrievedAt,
      },
    });
  };

  return (
    <MealScreen title="Search food">
      <View style={styles.searchRow}>
        <Icon name="search" size={19} color={palette.onSurfaceVariant} />
        <TextInput
          value={query}
          onChangeText={(value) => {
            requestSequence.current += 1;
            setQuery(value);
            setResults([]);
            setSearched(false);
            setLoading(false);
          }}
          onSubmitEditing={() => void runSearch(query)}
          returnKeyType="search"
          autoFocus
          placeholder="Try oats, Bokomo, or burger patty"
          accessibilityLabel="Search food"
          placeholderTextColor={palette.onSurfaceVariant}
          style={styles.input}
        />
        {loading ? (
          <ActivityIndicator color={palette.primary} />
        ) : (
          <Pressable onPress={() => void runSearch(query)} style={styles.go} accessibilityRole="button" accessibilityLabel="Search">
            <Icon name="search" size={18} color={palette.onPrimary} />
          </Pressable>
        )}
      </View>
      <View style={styles.list}>
        {results.map((result, index) => {
          const portion = searchPortion(result, request);
          const group = foodGroup(request.name, result);
          return (
            <View key={`${result.source}-${result.id}`} style={styles.result}>
              {(!index || foodGroup(request.name, results[index - 1]) !== group) && (
                <Text style={[type.titleMd, { color: palette.onSurface, marginTop: spacing.sm }]}>{group}</Text>
              )}
              {result.aiAssisted ? (
                <View style={styles.aiMatch}>
                  <Icon name="sparkles" size={16} color={palette.primary} />
                  <View style={styles.aiMatchCopy}>
                    <Text style={[type.labelMd, { color: palette.onSurface }]}>
                      AI-assisted match
                    </Text>
                    <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
                      Luminary interpreted your wording
                      {result.interpretedQuery ? ` as “${result.interpretedQuery}”` : ''}. Nutrition
                      still comes from the source below.
                    </Text>
                  </View>
                </View>
              ) : null}
              <MealCard
                featured={index === 0 && group === 'Best match'}
                title={result.name}
                imageUri={result.imageUri}
                nutrition={portion?.nutrition ?? result.nutrition}
                detail={[result.brand, portion && `${portion.quantity} ${portion.unit}`, result.source === 'usda' && 'USDA', result.source === 'cofid' && 'CoFID'].filter(Boolean).join(' · ')}
                onPress={() => choose(result)}
              />
              {request.unit && portion && portion.unit !== request.unit && (
                <Text style={[type.bodySm, styles.sourceNote]}>
                  No {request.unit} conversion available. Review the listed portion.
                </Text>
              )}
              {result.source === 'grounded_web' ? (
                <View style={styles.sourceRow}>
                  <Text style={[type.bodySm, styles.sourceNote]}>
                    Online estimate. Check the portion.
                  </Text>
                  {result.sourceUrls?.[0] ? (
                    <Pressable
                      onPress={() => void Linking.openURL(result.sourceUrls![0])}
                      style={styles.sourceLink}
                      accessibilityRole="link"
                    >
                      <Text style={[type.labelSm, { color: palette.primary }]}>View source</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {searched && !results.length && !loading ? (
        <View style={styles.noResults}>
          <Text style={[type.titleMd, { color: palette.onSurface }]}>No verified match yet</Text>
          <Text style={[type.bodySm, { color: palette.onSurfaceVariant, textAlign: 'center' }]}>
            Add what you know now. Unknown macros will stay blank instead of being invented.
          </Text>
          <Pressable
            onPress={() => router.push({ pathname: '/meals/manual', params: { name: query } })}
            style={styles.manual}
          >
            <Text style={[type.labelMd, { color: palette.onPrimary }]}>Open manual entry</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/meals/submit-food', params: { name: query } })}
            style={styles.submit}
          >
            <Text style={[type.labelSm, { color: palette.primary }]}>Submit a food record</Text>
          </Pressable>
        </View>
      ) : null}
    </MealScreen>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.surfaceContainer,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: palette.onSurface,
    fontSize: 15,
    paddingVertical: spacing.sm,
  },
  go: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { gap: spacing.sm },
  result: { gap: spacing.xs },
  aiMatch: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainerHigh,
    padding: spacing.sm,
  },
  aiMatchCopy: { flex: 1, gap: spacing.xs },
  sourceNote: { color: palette.onSurfaceVariant, paddingHorizontal: spacing.sm },
  sourceRow: { gap: spacing.xs, paddingBottom: spacing.sm },
  sourceLink: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
  },
  noResults: {
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radii.sm,
    padding: spacing.lg,
  },
  manual: {
    minHeight: 46,
    justifyContent: 'center',
    backgroundColor: palette.primary,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.lg,
  },
  submit: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.md },
});
