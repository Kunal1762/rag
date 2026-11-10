const { cosineSimilarity, findTopKSimilar } = require('../../src/services/similarity.service');

describe('cosineSimilarity', () => {
  test('identical direction is 1', () => expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBe(1));
  test('perpendicular is 0', () => expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBe(0));
  test('opposite is -1', () => expect(cosineSimilarity([1, 0, 0], [-1, 0, 0])).toBe(-1));
  test('ignores magnitude', () => expect(cosineSimilarity([1, 2, 3], [2, 4, 6])).toBeCloseTo(1));
  test('zero vector returns 0, not NaN', () => expect(cosineSimilarity([0, 0], [1, 1])).toBe(0));
});

describe('findTopKSimilar', () => {
  const candidates = [
    { id: 'c', vector: [0, 1] },
    { id: 'a', vector: [1, 0] },
    { id: 'b', vector: [0.9, 0.1] },
  ];
  const query = [1, 0];

  test('sorts best first', () => {
    const ids = findTopKSimilar(query, candidates, 3, 0).map(c => c.id);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
  test('respects k', () => expect(findTopKSimilar(query, candidates, 1, 0)).toHaveLength(1));
  test('drops candidates below minScore', () => {
    const ids = findTopKSimilar(query, candidates, 3, 0.5).map(c => c.id);
    expect(ids).toEqual(['a', 'b']);
  });
  test('returns empty when nothing qualifies', () => {
    expect(findTopKSimilar([0, 1], [{ id: 'a', vector: [1, 0] }], 3, 0.5)).toEqual([]);
  });
  test('adds a score to each result', () => {
    expect(findTopKSimilar(query, candidates, 1, 0)[0].score).toBeCloseTo(1);
  });
});