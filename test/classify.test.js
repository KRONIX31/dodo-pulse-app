import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, SENTIMENTS, isValidCategory, normalizeClassification } from '../shared/classify.js';

const validResult = {
  category: 'Качество заказа',
  sentiment: 'negative',
  confidence: 84,
  critical: false,
  reason: 'Гость жалуется на холодную пиццу.',
};

test('справочник содержит категории MVP', () => {
  assert.ok(CATEGORIES.includes('Безопасность'));
  assert.ok(CATEGORIES.includes('Сервис'));
  assert.ok(CATEGORIES.includes('Доставка'));
  assert.equal(CATEGORIES.at(-1), 'Другое');
  assert.deepEqual(SENTIMENTS, ['negative', 'neutral', 'positive']);
});

test('валидный ответ модели нормализуется', () => {
  assert.deepEqual(normalizeClassification(validResult), validResult);
});

test('неизвестная категория отклоняется', () => {
  assert.throws(() => normalizeClassification({ ...validResult, category: 'Проблемы' }));
});

test('некорректная тональность отклоняется', () => {
  assert.throws(() => normalizeClassification({ ...validResult, sentiment: 'mixed' }));
});

test('уверенность ограничена диапазоном 0–100', () => {
  assert.throws(() => normalizeClassification({ ...validResult, confidence: 120 }));
});

test('критичный признак не сохраняется для позитивного отзыва', () => {
  const result = normalizeClassification({ ...validResult, sentiment: 'positive', critical: true });
  assert.equal(result.critical, false);
});

test('ручной справочник принимает только известные категории', () => {
  assert.equal(isValidCategory('Безопасность'), true);
  assert.equal(isValidCategory('Другая категория'), false);
});
