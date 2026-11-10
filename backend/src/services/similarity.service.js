// src/services/similarity.service.js

function dotProduct(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

function magnitude(vec) {
  let sum = 0;
  for (let i = 0; i < vec.length; i++) {
    sum += vec[i] * vec[i];
  }
  return Math.sqrt(sum);
}

function cosineSimilarity(a, b) {
  const magA = magnitude(a);
  const magB = magnitude(b);
  if (magA === 0 || magB === 0) return 0;
  return dotProduct(a, b) / (magA * magB);
}

function findTopKSimilar(queryVector, candidates, k = 3, minScore = 0.5) {
  const scored = candidates.map(candidate => ({
    ...candidate,
    score: cosineSimilarity(queryVector, candidate.vector),
  }));

  return scored
    .filter(c => c.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

module.exports = { cosineSimilarity, findTopKSimilar };