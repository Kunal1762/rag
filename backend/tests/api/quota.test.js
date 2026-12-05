process.env.NODE_ENV = 'test';
process.env.TRUST_PROXY = '1';          // use X-Forwarded-For as the client IP, like behind Render
process.env.IP_DAILY_CALLS = '3';
process.env.GLOBAL_DAILY_CALLS = '5';

const { test, before, after, beforeEach } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { fn, stubModule } = require('../helpers/mocks');

const embedText = fn();
const askLLM = fn();
stubModule(require.resolve('../../src/services/embedding.service'), { embedText });
stubModule(require.resolve('../../src/services/llm.service'), { askLLM });

const app = require('../../src/app');
const Document = require('../../src/models/document.model');
const Usage = require('../../src/models/usage.model');
const db = require('../helpers/db');
const { fakeVector } = require('../helpers/fakeEmbedding');
const { A, B } = require('../helpers/session');

const TCP = 'Slow start begins with a small congestion window and doubles it every round trip time.';
const BIG = Array.from({ length: 1500 }, () => 'word').join(' '); // ~7500 characters, well over 3 chunks

const post = (url, ip, session = A) =>
  request(app).post(url).set('X-Session-Id', session).set('X-Forwarded-For', ip);

before(db.connect);
after(db.disconnect);
beforeEach(async () => {
  await db.clear();
  embedText.mockReset();
  embedText.mockImplementation(async text => fakeVector(text));
  askLLM.mockReset();
  askLLM.mockResolvedValue('mock answer');
});

test('a network that used its daily allowance gets a friendly 429', async () => {
  await post('/documents', '1.1.1.1').send({ title: 'TCP', text: TCP });            // 1 unit (1 chunk)
  const ok = await post('/query', '1.1.1.1').send({ question: 'What is slow start?' }); // 2 units
  expect(ok.status).toBe(200);

  const blocked = await post('/query', '1.1.1.1').send({ question: 'What is slow start?' });
  expect(blocked.status).toBe(429);
  expect(blocked.body.error).toMatch(/tomorrow/i);
  expect(askLLM).toHaveBeenCalledTimes(1);
});

test('an upload is charged one unit per chunk, before any embedding call is made', async () => {
  const res = await post('/documents', '1.1.1.1').send({ title: 'Big', text: BIG });
  expect(res.status).toBe(429);
  expect(embedText).not.toHaveBeenCalled();
  expect(await Document.countDocuments()).toBe(0);
});

test('every network has its own allowance', async () => {
  await post('/documents', '1.1.1.1').send({ title: 'TCP', text: TCP });
  await post('/query', '1.1.1.1').send({ question: 'What is slow start?' });          // 1.1.1.1 is now at its cap

  const other = await post('/documents', '2.2.2.2', B).send({ title: 'Mine', text: TCP });
  expect(other.status).toBe(201);
});

test('when the global budget runs out, everyone gets a 503 and nobody is charged for it', async () => {
  await post('/documents', '1.1.1.1').send({ title: 'TCP', text: TCP });              // global 1
  await post('/query', '1.1.1.1').send({ question: 'What is slow start?' });          // global 3
  await post('/documents', '2.2.2.2', B).send({ title: 'Mine', text: TCP });          // global 4

  const res = await post('/query', '2.2.2.2', B).send({ question: 'What is slow start?' }); // embed ok (5), LLM exceeds
  expect(res.status).toBe(503);
  expect(res.body.error).toMatch(/capacity/i);
  expect(askLLM).toHaveBeenCalledTimes(1); // only the first visitor's call

  const day = new Date().toISOString().slice(0, 10);
  const counter = await Usage.findOne({ key: `ip:2.2.2.2:${day}` }).lean();
  expect(counter.count).toBe(2); // upload + question embedding; the refused LLM call was refunded
});