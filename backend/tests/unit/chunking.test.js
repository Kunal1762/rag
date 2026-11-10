const { chunkText } = require('../../src/services/chunking.service');

describe('chunkText', () => {
  test('short text stays one chunk', async () => {
    expect(await chunkText('Hello world.', 1000, 100)).toEqual(['Hello world.']);
  });

  test('long text splits and no chunk exceeds the size limit', async () => {
    const text = Array.from({ length: 200 }, (_, i) => `Sentence number ${i} is about networking.`).join(' ');
    const chunks = await chunkText(text, 300, 30);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach(c => expect(c.length).toBeLessThanOrEqual(300));
  });

  test('prefers paragraph boundaries', async () => {
    const para1 = 'alpha '.repeat(65).trim();
    const para2 = 'beta '.repeat(65).trim();
    const chunks = await chunkText(`${para1}\n\n${para2}`, 500, 0);
    expect(chunks).toEqual([para1, para2]);
  });
});