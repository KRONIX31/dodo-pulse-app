import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureStore, getReviews, saveReviews, resetReviews } from './store.js';
import { CATEGORIES, isValidCategory } from '../shared/classify.js';
import { AIProviderError, classifyReviewsWithAI } from './openrouter.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(rootDir, '../dist');

app.use(express.json({ limit: '100kb' }));

const SOURCES = ['Яндекс Карты', '2ГИС', 'Приложение', 'Соцсети'];
const STATUSES = ['new', 'done'];
const DEFAULT_AI_MODEL = 'baidu/ernie-5.5-flash-preview:free';

function validateSourceUrl(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.trim().length > 2000) {
    throw new Error('Ссылка на исходный отзыв должна быть не длиннее 2000 символов.');
  }

  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error('Укажите корректную ссылку на исходный отзыв.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Ссылка должна начинаться с http:// или https://.');
  }
  return parsed.toString();
}

function makeAIFields(classification, model, timestamp = new Date().toISOString()) {
  return {
    ...classification,
    classificationSource: 'ai',
    aiModel: model,
    analyzedAt: timestamp,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    aiConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    aiModel: process.env.OPENROUTER_MODEL || DEFAULT_AI_MODEL,
  });
});

app.get('/api/reviews', async (_req, res, next) => {
  try {
    const reviews = await getReviews();
    res.json({ reviews });
  } catch (error) {
    next(error);
  }
});

// Новый отзыв сначала проходит LLM-классификацию, и только после успешного
// ответа сохраняется. Rule-based подмена при недоступности ИИ не используется.
app.post('/api/reviews', async (req, res, next) => {
  try {
    const { source, branch, text, sourceUrl } = req.body || {};
    const cleanText = typeof text === 'string' ? text.trim() : '';

    if (!cleanText || cleanText.length > 1200) {
      return res.status(400).json({ message: 'Текст отзыва должен содержать от 1 до 1200 символов.' });
    }
    if (!SOURCES.includes(source)) {
      return res.status(400).json({ message: 'Выберите источник отзыва.' });
    }
    if (typeof branch !== 'string' || !branch.trim() || branch.trim().length > 100) {
      return res.status(400).json({ message: 'Укажите пиццерию.' });
    }

    let cleanSourceUrl;
    try {
      cleanSourceUrl = validateSourceUrl(sourceUrl);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }

    const id = (await getReviews()).reduce((max, item) => Math.max(max, Number(item.id) || 0), 100) + 1;
    const { results, model } = await classifyReviewsWithAI([{ id, text: cleanText }]);
    const analysis = results[0];

    const review = {
      id,
      date: new Date().toISOString().slice(0, 10),
      source,
      branch: branch.trim(),
      text: cleanText,
      sourceUrl: cleanSourceUrl,
      ...makeAIFields(analysis, model),
      status: 'new',
    };

    const reviews = await getReviews();
    // Повторно вычисляем ID после AI-вызова, чтобы не перезаписать запись,
    // если за время ожидания другой запрос добавил отзыв.
    review.id = reviews.reduce((max, item) => Math.max(max, Number(item.id) || 0), 100) + 1;
    reviews.unshift(review);
    await saveReviews(reviews);
    res.status(201).json({ review });
  } catch (error) {
    if (error instanceof AIProviderError) {
      return res.status(error.statusCode).json({ message: error.message, code: error.code });
    }
    next(error);
  }
});

// Переанализирует демонстрационный набор одним пакетным обращением к LLM.
// Ручные исправления управляющего не перезаписываются.
app.post('/api/reviews/reclassify', async (_req, res, next) => {
  try {
    const reviews = await getReviews();
    const candidates = reviews.filter((review) => review.classificationSource !== 'human');

    if (candidates.length === 0) {
      return res.json({ reviews, processed: 0, model: null });
    }

    const { results, model } = await classifyReviewsWithAI(candidates.map(({ id, text }) => ({ id, text })));
    const byId = new Map(results.map((item) => [item.id, item]));
    const analyzedAt = new Date().toISOString();

    const updated = reviews.map((review) => {
      const classification = byId.get(review.id);
      if (!classification) return review;

      // Повторная классификация не меняет рабочий статус.
      // Ручные исправления категории по-прежнему защищены от перезаписи выше.
      const nextStatus = review.status === 'done' ? 'done' : 'new';

      return {
        ...review,
        ...makeAIFields(classification, model, analyzedAt),
        status: nextStatus,
      };
    });

    await saveReviews(updated);
    res.json({ reviews: updated, processed: candidates.length, model });
  } catch (error) {
    if (error instanceof AIProviderError) {
      return res.status(error.statusCode).json({ message: error.message, code: error.code });
    }
    next(error);
  }
});

app.patch('/api/reviews/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { status, category } = req.body || {};
    const hasStatus = typeof status === 'string';
    const hasCategory = typeof category === 'string';

    if (!Number.isInteger(id) || (!hasStatus && !hasCategory)) {
      return res.status(400).json({ message: 'Некорректный запрос.' });
    }
    if (hasStatus && !STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Некорректный статус.' });
    }
    if (hasCategory && !isValidCategory(category)) {
      return res.status(400).json({ message: 'Некорректная категория.' });
    }

    const reviews = await getReviews();
    const index = reviews.findIndex((item) => item.id === id);
    if (index === -1) return res.status(404).json({ message: 'Отзыв не найден.' });

    const updates = {};
    if (hasStatus) updates.status = status;
    if (hasCategory) {
      updates.category = category;
      updates.classificationSource = 'human';
      updates.aiModel = null;
      updates.analyzedAt = new Date().toISOString();
      updates.confidence = 100;
      updates.reason = 'Категория исправлена управляющим вручную. Тональность и критичность сохранены отдельно.';
    }

    reviews[index] = { ...reviews[index], ...updates };
    await saveReviews(reviews);
    res.json({ review: reviews[index] });
  } catch (error) {
    next(error);
  }
});

app.delete('/api/reviews/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ message: 'Некорректный запрос.' });
    }

    const reviews = await getReviews();
    const index = reviews.findIndex((item) => item.id === id);
    if (index === -1) return res.status(404).json({ message: 'Отзыв не найден.' });

    const [removed] = reviews.splice(index, 1);
    await saveReviews(reviews);
    res.json({ deleted: removed.id });
  } catch (error) {
    next(error);
  }
});

app.post('/api/reset', async (_req, res, next) => {
  try {
    const reviews = await resetReviews();
    res.json({ reviews });
  } catch (error) {
    next(error);
  }
});

app.use('/api', (_req, res) => res.status(404).json({ message: 'Метод API не найден.' }));

// В production Express отдаёт собранный React-клиент из папки dist.
app.use(express.static(distDir));
app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'), (error) => {
    if (error) res.status(503).send('Сначала соберите клиент командой npm run build.');
  });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: 'Не удалось выполнить запрос. Попробуйте ещё раз.' });
});

await ensureStore();
app.listen(PORT, () => {
  console.log(`Dodo Pulse API запущен: http://localhost:${PORT}`);
  console.log(`ИИ-классификация: ${process.env.OPENROUTER_API_KEY ? 'настроена' : 'не настроена (добавьте OPENROUTER_API_KEY в .env)'}`);
});
