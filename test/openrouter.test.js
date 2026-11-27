import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyReviewsWithAI } from '../server/openrouter.js';

test('OpenRouter получает обезличенный текст и возвращает проверенную классификацию', async () => {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.OPENROUTER_API_KEY;
  const previousModel = process.env.OPENROUTER_MODEL;
  const previousLogSetting = process.env.LOG_REDACTED_REVIEWS;
  const previousConsoleInfo = console.info;
  const logMessages = [];

  process.env.OPENROUTER_API_KEY = 'test-key';
  process.env.OPENROUTER_MODEL = 'baidu/ernie-5.5-flash-preview:free';
  process.env.LOG_REDACTED_REVIEWS = 'true';
  console.info = (...args) => logMessages.push(args.join(' '));

  let capturedRequest;
  globalThis.fetch = async (url, options) => {
    capturedRequest = { url, options, body: JSON.parse(options.body) };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        model: 'baidu/ernie-5.5-flash-preview:free',
        choices: [{
          message: {
            content: JSON.stringify({
              results: [{
                id: 501,
                category: 'Качество заказа',
                sentiment: 'negative',
                confidence: 86,
                critical: false,
                reason: 'Гость жалуется на холодную пиццу.',
              }],
            }),
          },
        }],
      }),
    };
  };

  try {
    const result = await classifyReviewsWithAI([{
      id: 501,
      text: 'Холодная пицца. Заказ № AB1234, телефон +7 999 123-45-67, почта guest@example.com.',
    }]);

    const sentReview = JSON.parse(capturedRequest.body.messages[1].content).reviews[0];
    assert.equal(capturedRequest.url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(capturedRequest.body.response_format.type, 'json_schema');
    assert.match(sentReview.text, /\[номер скрыт\]/);
    assert.match(sentReview.text, /\[телефон скрыт\]/);
    assert.match(sentReview.text, /\[email скрыт\]/);
    assert.equal(result.model, 'baidu/ernie-5.5-flash-preview:free');
    assert.equal(result.results[0].category, 'Качество заказа');
    assert.equal(result.results[0].confidence, 86);

    assert.equal(logMessages.length, 1);
    assert.match(logMessages[0], /\[email скрыт\]/);
    assert.match(logMessages[0], /\[телефон скрыт\]/);
    assert.match(logMessages[0], /\[номер скрыт\]/);
    assert.doesNotMatch(logMessages[0], /guest@example\.com|999 123-45-67|AB1234/);
  } finally {
    globalThis.fetch = previousFetch;
    console.info = previousConsoleInfo;
    if (previousKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = previousModel;
    if (previousLogSetting === undefined) delete process.env.LOG_REDACTED_REVIEWS;
    else process.env.LOG_REDACTED_REVIEWS = previousLogSetting;
  }
});

test('без API-ключа классификация не подменяется rule-based ответом', async () => {
  const previousKey = process.env.OPENROUTER_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  try {
    await assert.rejects(
      () => classifyReviewsWithAI([{ id: 1, text: 'Отличная пицца' }]),
      (error) => error.code === 'AI_NOT_CONFIGURED' && error.statusCode === 503,
    );
  } finally {
    if (previousKey !== undefined) process.env.OPENROUTER_API_KEY = previousKey;
  }
});
