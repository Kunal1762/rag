const { createDocumentSchema } = require('../../src/validators/document.validator');
const { querySchema } = require('../../src/validators/query.validator');

describe('createDocumentSchema', () => {
  test('accepts and trims valid input', () => {
    const r = createDocumentSchema.safeParse({ title: '  Notes  ', text: ' hello ' });
    expect(r.success).toBe(true);
    expect(r.data).toEqual({ title: 'Notes', text: 'hello' });
  });
  test('rejects missing fields', () => expect(createDocumentSchema.safeParse({}).success).toBe(false));
  test('rejects blank title', () => {
    expect(createDocumentSchema.safeParse({ title: '   ', text: 'x' }).success).toBe(false);
  });
  test('rejects text over 100,000 characters', () => {
    expect(createDocumentSchema.safeParse({ title: 'a', text: 'x'.repeat(100001) }).success).toBe(false);
  });
});

describe('querySchema', () => {
  test('accepts a question', () => expect(querySchema.safeParse({ question: 'What is DNS?' }).success).toBe(true));
  test('rejects a too-short question', () => expect(querySchema.safeParse({ question: 'hi' }).success).toBe(false));
  test('accepts a valid documentId', () => {
    expect(querySchema.safeParse({ question: 'What is DNS?', documentId: 'a'.repeat(24) }).success).toBe(true);
  });
  test('rejects a malformed documentId', () => {
    expect(querySchema.safeParse({ question: 'What is DNS?', documentId: 'abc' }).success).toBe(false);
  });
});