import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMealDescription, previewMealDescription, reconcileMealDescription } from './descriptionParser';

test('meal descriptions become editable measured parts', () => {
  assert.deepEqual(parseMealDescription('150 g chicken, one cup rice and 80 grams broccoli'), [
    { name: 'chicken', quantity: '150', unit: 'g' },
    { name: 'rice', quantity: '1', unit: 'cup' },
    { name: 'broccoli', quantity: '80', unit: 'g' },
  ]);
});

test('review preserves measured ingredients, exclusions and unknown portions', () => {
  assert.deepEqual(previewMealDescription('Half a kota with chips and two eggs, no cheese'), {
    items: [
      { name: 'kota', quantity: '0.5', unit: 'serving' },
      { name: 'chips', quantity: '', unit: '' },
      { name: 'eggs', quantity: '2', unit: 'piece' },
    ],
    exclusions: ['cheese'],
  });
});

test('AI drafts cannot silently alter a matched explicit amount or restore an exclusion', () => {
  const draft = reconcileMealDescription(previewMealDescription('150 g chicken, no cheese'), {
    items: [
      { name: 'Chicken', quantity: '1', unit: 'serving' },
      { name: 'cheese', quantity: '50', unit: 'g' },
    ],
    exclusions: [],
  });
  assert.deepEqual(draft.items, [{ name: 'Chicken', quantity: '150', unit: 'g' }]);
  assert.deepEqual(draft.exclusions, ['cheese']);
});

test('explicit cooking state survives a less specific AI food name', () => {
  const draft = reconcileMealDescription(previewMealDescription('150 g boiled broccoli'), {
    items: [{ name: 'broccoli', quantity: '200', unit: 'g' }], exclusions: [],
  });
  assert.deepEqual(draft.items, [{ name: 'boiled broccoli', quantity: '150', unit: 'g' }]);
});
