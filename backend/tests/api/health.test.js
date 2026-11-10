process.env.NODE_ENV = 'test';

const { test, after } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { fn, stubModule } = require('../helpers/mocks');

stubModule(require.resolve('../../src/services/embedding.service'), { embedText: fn() });
stubModule(require.resolve('../../src/services/llm.service'), { askLLM: fn() });

const app = require('../../src/app');
const db = require('../helpers/db');

after(db.disconnect);

test('reports degraded while the database is not connected, then ok once it is', async () => {
  const notYet = await request(app).get('/health');
  expect(notYet.status).toBe(503);
  expect(notYet.body).toEqual({ status: 'degraded', db: 'disconnected' });

  await db.connect();
  const connected = await request(app).get('/health');
  expect(connected.status).toBe(200);
  expect(connected.body).toEqual({ status: 'ok', db: 'connected' });
});