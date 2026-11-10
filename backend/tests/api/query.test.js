process.env.NODE_ENV = 'test';

const { describe, test, before, after, beforeEach } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { fn, stubModule } = require('../helpers/mocks');

const embedText = fn();
const askLLM = fn();
stubModule(require.resolve('../../src/services/embedding.service'), { embedText });
stubModule(require.resolve('../../src/services/llm.service'), { askLLM });

const app = require('../../src/app');
const db = require('../helpers/db');
const { fakeVector } = require('../helpers/fakeEmbedding');

const TCP = 'Slow start begins with a small congestion window and doubles it every round trip time.';
const DNS = 'DNS translates domain names into IP addresses using a hierarchy of servers.';

async function upload(title, text) {
  const res = await request(app).post('/documents').send({ title, text });
  return res.body.documentId;
}

before(db.connect);
after(db.disconnect);
beforeEach(async () => {
  await db.clear();
  embedText.mockReset();
  embedText.mockImplementation(async text => fakeVector(text));
  askLLM.mockReset();
  askLLM.mockResolvedValue('mock answer');
});

describe('POST /query', () => {
  test('retrieves the matching chunk and passes it to the LLM', async () => {
    await upload('TCP notes', TCP);
    await upload('DNS notes', DNS);

    const res = await request(app).post('/query').send({ question: 'What is slow start?' });

    expect(res.status).toBe(200);
    expect(res.body.answer).toBe('mock answer');
    expect(res.body.sources).toHaveLength(1); // the DNS chunk scores 0 and is filtered out
    expect(res.body.sources[0]).toMatchObject({ documentTitle: 'TCP notes', chunkIndex: 0 });
    expect(res.body.sources[0].score).toBeCloseTo(1);
    expect(askLLM).toHaveBeenCalledTimes(1);
    expect(askLLM.mock.calls[0][1]).toContain('Slow start begins'); // context contains the chunk
  });

  test('does not call the LLM when nothing is relevant', async () => {
    await upload('TCP notes', TCP);

    const res = await request(app).post('/query').send({ question: 'What is the capital of France?' });

    expect(res.status).toBe(200);
    expect(res.body.answer).toMatch(/couldn't find/i);
    expect(res.body.sources).toEqual([]);
    expect(askLLM).not.toHaveBeenCalled();
  });

  test('documentId restricts the search to one document', async () => {
    const a = await upload('Doc A', TCP);
    await upload('Doc B', 'Congestion control keeps networks from collapsing under load.');

    const all = await request(app).post('/query').send({ question: 'What is slow start?' });
    expect(all.body.sources).toHaveLength(2);

    const scoped = await request(app).post('/query').send({ question: 'What is slow start?', documentId: a });
    expect(scoped.body.sources).toHaveLength(1);
    expect(scoped.body.sources[0].documentTitle).toBe('Doc A');
  });

  test('a deleted document is no longer retrieved', async () => {
    const id = await upload('TCP notes', TCP);
    await request(app).delete(`/documents/${id}`);

    const res = await request(app).post('/query').send({ question: 'What is slow start?' });
    expect(res.body.sources).toEqual([]);
    expect(askLLM).not.toHaveBeenCalled();
  });

  test('rejects invalid input', async () => {
    expect((await request(app).post('/query').send({ question: 'hi' })).status).toBe(400);
    const bad = await request(app).post('/query').send({ question: 'What is DNS?', documentId: 'abc' });
    expect(bad.status).toBe(400);
  });
});