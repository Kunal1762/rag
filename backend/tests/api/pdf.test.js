process.env.NODE_ENV = 'test';
process.env.MAX_UPLOAD_MB = '0.05'; // about 52 KB, so the oversize test needs only a small payload
process.env.MAX_PDF_PAGES = '3';

const { describe, test, before, after, beforeEach } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { PDFDocument, StandardFonts } = require('pdf-lib');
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
const { A } = require('../helpers/session');

async function makePdf(pages) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = pdf.addPage([595, 842]);
    lines.forEach((line, i) => page.drawText(line, { x: 50, y: 780 - i * 18, size: 11, font }));
  }
  return Buffer.from(await pdf.save());
}

const tcpPage = Array.from({ length: 25 }, (_, i) => `Section ${i}: Slow start begins with a small congestion window and doubles it.`);
const dnsPage = Array.from({ length: 25 }, (_, i) => `Entry ${i}: DNS translates domain names into IP addresses using servers.`);

const upload = () => request(app).post('/documents/upload').set('X-Session-Id', A);

before(db.connect);
after(db.disconnect);
beforeEach(async () => {
  await db.clear();
  embedText.mockReset();
  embedText.mockImplementation(async text => fakeVector(text));
  askLLM.mockReset();
  askLLM.mockResolvedValue('mock answer');
});

describe('POST /documents/upload', () => {
  test('extracts text, stores source info, and records which pages each chunk came from', async () => {
    const pdf = await makePdf([tcpPage, dnsPage]);
    const res = await upload().field('title', 'Notes PDF').attach('file', pdf, 'notes.pdf');
    expect(res.status).toBe(201);

    const doc = await Document.findById(res.body.documentId).lean();
    expect(doc.title).toBe('Notes PDF');
    expect(doc.source).toMatchObject({ filename: 'notes.pdf', mimeType: 'application/pdf', pages: 2 });

    const chunks = await Chunk.find({ documentId: doc._id }).sort('chunkIndex').lean();
    expect(chunks.length).toBeGreaterThan(1);
    expect(Math.min(...chunks.map(c => c.pageStart))).toBe(1);
    expect(Math.max(...chunks.map(c => c.pageEnd))).toBe(2);
  });

  test('uses the file name as the title when none is given', async () => {
    const pdf = await makePdf([tcpPage]);
    const res = await upload().attach('file', pdf, 'my-lecture.pdf');
    expect(res.status).toBe(201);
    expect((await Document.findById(res.body.documentId).lean()).title).toBe('my-lecture');
  });

  test('queries return page numbers in their sources', async () => {
    const pdf = await makePdf([tcpPage, dnsPage]);
    await upload().attach('file', pdf, 'notes.pdf');

    const res = await request(app).post('/query').set('X-Session-Id', A).send({ question: 'What is slow start?' });
    expect(res.status).toBe(200);
    expect(res.body.sources.length).toBeGreaterThan(0);
    res.body.sources.forEach(s => expect(typeof s.pageStart).toBe('number'));
    expect(res.body.sources.some(s => s.pageStart === 1)).toBe(true);
  });

  test('rejects a file that is not a PDF', async () => {
    const res = await upload().attach('file', Buffer.from('just some text, not a pdf'), 'fake.pdf');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not a valid PDF/);
  });

  test('rejects a request with no file', async () => {
    const res = await upload().field('title', 'nothing attached');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/No file/);
  });

  test('rejects a PDF with too many pages', async () => {
    const pdf = await makePdf([tcpPage, dnsPage, tcpPage, dnsPage]);
    const res = await upload().attach('file', pdf, 'long.pdf');
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/pages/);
    expect(await Document.countDocuments()).toBe(0);
  });

  test('rejects a PDF with no text layer (scanned)', async () => {
    const pdf = await makePdf([[], []]);
    const res = await upload().attach('file', pdf, 'scan.pdf');
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/Scanned/);
  });

  test('rejects a file over the size limit', async () => {
    const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200 * 1024, 'a')]);
    const res = await upload().attach('file', big, 'big.pdf');
    expect(res.status).toBe(413);
    expect(res.body.error).toMatch(/too large/);
  });
});