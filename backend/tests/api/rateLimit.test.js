process.env.NODE_ENV = 'development'; // the limiter is active in every environment except 'test'

const { test } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { fn, stubModule } = require('../helpers/mocks');

stubModule(require.resolve('../../src/services/embedding.service'), { embedText: fn() });
stubModule(require.resolve('../../src/services/llm.service'), { askLLM: fn() });

const app = require('../../src/app');

test('returns 429 after 30 requests in a minute', async () => {
  for (let i = 0; i < 30; i++) {
    expect((await request(app).get('/nothing')).status).toBe(404);
  }
  const blocked = await request(app).get('/nothing');
  expect(blocked.status).toBe(429);
  expect(blocked.body.error).toMatch(/too many requests/i);
});