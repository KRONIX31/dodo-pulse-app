// Единый справочник категорий используется сервером и интерфейсом.
// Сама классификация теперь выполняется LLM в server/openrouter.js.
export const CATEGORIES = [
  'Безопасность',
  'Доставка',
  'Качество заказа',
  'Сервис',
  'Оплата и промокоды',
  'Похвала',
  'Другое',
];

export const SENTIMENTS = ['negative', 'neutral', 'positive'];

/**
 * Проверяет и нормализует результат LLM перед сохранением в хранилище.
 * Не пытается исправлять неизвестные категории или тональность автоматически:
 * некорректный ответ модели должен приводить к ошибке, а не к ложной классификации.
 */
export function normalizeClassification(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Модель вернула некорректный результат классификации.');
  }

  const { category, sentiment, confidence, critical, reason } = value;
  const numericConfidence = Number(confidence);

  if (!CATEGORIES.includes(category)) {
    throw new Error('Модель вернула неизвестную категорию.');
  }
  if (!SENTIMENTS.includes(sentiment)) {
    throw new Error('Модель вернула некорректную тональность.');
  }
  if (!Number.isFinite(numericConfidence) || numericConfidence < 0 || numericConfidence > 100) {
    throw new Error('Модель вернула некорректную оценку уверенности.');
  }
  if (typeof critical !== 'boolean') {
    throw new Error('Модель не указала признак критичности обращения.');
  }
  if (typeof reason !== 'string' || !reason.trim()) {
    throw new Error('Модель не объяснила результат классификации.');
  }

  return {
    category,
    sentiment,
    confidence: Math.round(numericConfidence),
    // Критичный сигнал имеет смысл только для негативного обращения.
    critical: critical && sentiment === 'negative',
    reason: reason.trim().slice(0, 320),
  };
}

// Для ручной смены категории мы намеренно не задаём тональность:
// категория сама по себе не говорит о том, положительный отзыв или отрицательный.
export function isValidCategory(category) {
  return CATEGORIES.includes(category);
}
