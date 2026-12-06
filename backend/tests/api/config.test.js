process.env.NODE_ENV = 'test';

const { test } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { fn, stubModule } = require('../helpers/mocks');

stubModule(require.resolve('../../src/services/embedding.service'), { embedText: fn() });
stubModule(require.resolve('../../src/services/llm.service'), { askLLM: fn() });

const app = require('../../src/app');

test('GET /config exposes the demo limits without needing a session', async () => {
  const res = await request(app).get('/config');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ maxDocsPerSession: 3, sessionTtlHours: 24, maxUploadMb: 5, maxPdfPages: 20 });
});