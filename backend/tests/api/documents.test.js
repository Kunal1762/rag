process.env.NODE_ENV = 'test'; // switches off the rate limiters (Jest used to set this for us)

const { describe, test, before, after, beforeEach } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { fn, spyOn, stubModule } = require('../helpers/mocks');

// Fake the Gemini wrappers BEFORE the app loads, so the real SDKs never run
const embedText = fn();
stubModule(require.resolve('../../src/services/embedding.service'), { embedText });
stubModule(require.resolve('../../src/services/llm.service'), { askLLM: fn() });

const app = require('../../src/app');
const Chunk = require('../../src/models/chunk.model');
const Document = require('../../src/models/document.model');
const db = require('../helpers/db');
const { fakeVector } = require('../helpers/fakeEmbedding');

const longText = Array.from({ length: 600 }, () => 'word').join(' '); // ~3000 characters, several chunks

before(db.connect);
after(db.disconnect);
beforeEach(async () => {
  await db.clear();
  embedText.mockReset();
  embedText.mockImplementation(async text => fakeVector(text));
});

describe('POST /documents', () => {
  test('creates a document with ordered chunks', async () => {
    const res = await request(app).post('/documents').send({ title: 'Notes', text: longText });
    expect(res.status).toBe(201);

    const chunks = await Chunk.find({ documentId: res.body.documentId }).sort('chunkIndex').lean();
    expect(chunks.length).toBe(res.body.chunksCreated);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.map(c => c.chunkIndex)).toEqual(chunks.map((_, i) => i));

    const doc = await Document.findById(res.body.documentId).lean();
    expect(doc.chunkCount).toBe(chunks.length);
    expect(doc.text).toBe(longText);
    expect(doc.chunkSettings).toMatchObject({ chunkSize: 1000, chunkOverlap: 100 });
  });

  test('rejects invalid input and names the bad fields', async () => {
    const res = await request(app).post('/documents').send({});
    expect(res.status).toBe(400);
    expect(res.body.details.map(d => d.field).sort()).toEqual(['text', 'title']);
  });

  test('rejects malformed JSON', async () => {
    const res = await request(app)
      .post('/documents')
      .set('Content-Type', 'application/json')
      .send('{"title": ');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not valid JSON/);
  });

  test('writes nothing if embedding fails halfway', async () => {
    const spy = spyOn(console, 'error').mockImplementation(() => {}); // the handler logs the error
    embedText.mockReset();
    embedText.mockResolvedValueOnce(fakeVector('x')).mockRejectedValue(new Error('boom'));

    const res = await request(app).post('/documents').send({ title: 'Notes', text: longText });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Something went wrong' }); // no internals leaked
    expect(await Document.countDocuments()).toBe(0);
    expect(await Chunk.countDocuments()).toBe(0);
    spy.mockRestore();
  });
});

describe('GET /documents', () => {
  test('lists documents without their full text', async () => {
    await request(app).post('/documents').send({ title: 'First', text: 'one two three' });
    await request(app).post('/documents').send({ title: 'Second', text: 'four five six' });

    const res = await request(app).get('/documents');
    expect(res.status).toBe(200);
    expect(res.body.map(d => d.title)).toEqual(['Second', 'First']); // newest first
    res.body.forEach(d => expect(d.text).toBeUndefined());
  });
});

describe('DELETE /documents/:id', () => {
  test('removes the document and all its chunks', async () => {
    const created = await request(app).post('/documents').send({ title: 'Notes', text: longText });
    const res = await request(app).delete(`/documents/${created.body.documentId}`);

    expect(res.status).toBe(200);
    expect(res.body.chunksDeleted).toBe(created.body.chunksCreated);
    expect(await Document.countDocuments()).toBe(0);
    expect(await Chunk.countDocuments()).toBe(0);
  });

  test('returns 404 for a document that is already gone or an invalid id', async () => {
    const created = await request(app).post('/documents').send({ title: 'Notes', text: 'some text here' });
    await request(app).delete(`/documents/${created.body.documentId}`);

    expect((await request(app).delete(`/documents/${created.body.documentId}`)).status).toBe(404);
    expect((await request(app).delete('/documents/not-an-id')).status).toBe(404);
  });
});

test('unknown routes return a JSON 404', async () => {
  const res = await request(app).get('/nothing-here');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Not found' });
});