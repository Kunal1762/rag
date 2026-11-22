process.env.NODE_ENV = 'test';
process.env.MAX_DOCS_PER_SESSION = '2'; // read when the app loads, so set it first

const { describe, test, before, after, beforeEach } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { fn, stubModule } = require('../helpers/mocks');

const embedText = fn();
const askLLM = fn();
stubModule(require.resolve('../../src/services/embedding.service'), { embedText });
stubModule(require.resolve('../../src/services/llm.service'), { askLLM });

const app = require('../../src/app');
const Chunk = require('../../src/models/chunk.model');
const Document = require('../../src/models/document.model');
const db = require('../helpers/db');
const { fakeVector } = require('../helpers/fakeEmbedding');
const { as, A, B } = require('../helpers/session');

const TCP = 'Slow start begins with a small congestion window and doubles it every round trip time.';
const ask = 'What is slow start?';

before(db.connect);
after(db.disconnect);
beforeEach(async () => {
  await db.clear();
  embedText.mockReset();
  embedText.mockImplementation(async text => fakeVector(text));
  askLLM.mockReset();
  askLLM.mockResolvedValue('mock answer');
});

// what a seed script will do: a shared, never-expiring, read-only document
async function addSample(title, text) {
  const doc = await Document.create({ ownerId: 'sample', title, text, chunkCount: 1 });
  await Chunk.create({
    ownerId: 'sample', documentId: doc._id, documentTitle: title,
    chunkIndex: 0, text, vector: fakeVector(text),
  });
  return doc._id.toString();
}

describe('session header', () => {
  test('is required', async () => {
    expect((await request(app).get('/documents')).status).toBe(400);
    expect((await request(app).post('/query').send({ question: ask })).status).toBe(400);
  });

  test('must be a valid UUID', async () => {
    const res = await request(app).get('/documents').set('X-Session-Id', 'not-a-uuid');
    expect(res.status).toBe(400);
  });
});

describe('isolation between sessions', () => {
  test("one session cannot list another session's documents", async () => {
    await as(app, A).post('/documents').send({ title: 'A doc', text: TCP });
    const res = await as(app, B).get('/documents');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('cannot delete it, and it survives the attempt', async () => {
    const created = await as(app, A).post('/documents').send({ title: 'A doc', text: TCP });
    const res = await as(app, B).delete(`/documents/${created.body.documentId}`);
    expect(res.status).toBe(404);
    expect(await Document.countDocuments()).toBe(1);
  });

  test('cannot retrieve it by querying, even with its documentId', async () => {
    const created = await as(app, A).post('/documents').send({ title: 'A doc', text: TCP });

    const plain = await as(app, B).post('/query').send({ question: ask });
    expect(plain.body.sources).toEqual([]);

    const targeted = await as(app, B).post('/query').send({ question: ask, documentId: created.body.documentId });
    expect(targeted.body.sources).toEqual([]);
    expect(askLLM).not.toHaveBeenCalled();

    const owner = await as(app, A).post('/query').send({ question: ask });
    expect(owner.body.sources).toHaveLength(1);
  });
});

describe('sample documents', () => {
  test('are visible and searchable for everyone, but cannot be deleted', async () => {
    const id = await addSample('Sample TCP notes', TCP);

    const list = await as(app, B).get('/documents');
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ title: 'Sample TCP notes', sample: true });
    expect(list.body[0].ownerId).toBeUndefined();

    const answer = await as(app, B).post('/query').send({ question: ask });
    expect(answer.body.sources).toHaveLength(1);

    expect((await as(app, B).delete(`/documents/${id}`)).status).toBe(404);
    expect(await Document.countDocuments()).toBe(1);
  });
});

describe('limits and expiry', () => {
  test('a session can only hold MAX_DOCS_PER_SESSION documents, and the cap fails fast', async () => {
    await as(app, A).post('/documents').send({ title: 'one', text: TCP });
    await as(app, A).post('/documents').send({ title: 'two', text: TCP });

    const embedCallsBefore = embedText.mock.calls.length;
    const third = await as(app, A).post('/documents').send({ title: 'three', text: TCP });

    expect(third.status).toBe(403);
    expect(third.body.error).toMatch(/limit/i);
    expect(embedText.mock.calls.length).toBe(embedCallsBefore); // no embedding calls were spent
  });

  test("another session isn't affected by the cap", async () => {
    await as(app, A).post('/documents').send({ title: 'one', text: TCP });
    await as(app, A).post('/documents').send({ title: 'two', text: TCP });
    const res = await as(app, B).post('/documents').send({ title: 'mine', text: TCP });
    expect(res.status).toBe(201);
  });

  test('session documents and chunks expire in about 24 hours; samples never do', async () => {
    const created = await as(app, A).post('/documents').send({ title: 'A doc', text: TCP });
    const doc = await Document.findById(created.body.documentId).lean();
    const chunk = await Chunk.findOne({ documentId: doc._id }).lean();

    for (const expiresAt of [doc.expiresAt, chunk.expiresAt]) {
      const hours = (expiresAt - Date.now()) / 3600000;
      expect(hours).toBeGreaterThan(23.9);
      expect(hours).toBeLessThan(24.1);
    }

    const sample = await Document.findById(await addSample('Sample', TCP)).lean();
    expect(sample.expiresAt).toBeNull();
  });
});