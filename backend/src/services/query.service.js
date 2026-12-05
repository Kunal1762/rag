// src/services/query.service.js
const { embedText } = require('./embedding.service');
const { findTopKSimilar } = require('./similarity.service');
const { askLLM } = require('./llm.service');
const Chunk = require('../models/chunk.model');
const { SAMPLE_OWNER } = require('../config/limits');
const { unlimited } = require('./quota.service');

async function answerQuestion(ownerId, question, documentId,quota = unlimited) {
   await quota.reserve(1); // embedding the question
  const questionVector = await embedText(question);

  const filter = { ownerId: { $in: [ownerId, SAMPLE_OWNER] } };
  if (documentId) filter.documentId = documentId;
  const allChunks = await Chunk.find(filter).lean();

  const topChunks = findTopKSimilar(questionVector, allChunks, 3);

  if (topChunks.length === 0) {
  return {
    answer: "I couldn't find anything relevant to that question in your documents.",
    sources: [],
  };
}

  const context = topChunks.map(c => c.text).join('\n\n');
 
  await quota.reserve(1);
  const answer = await askLLM(question, context);

  return {
    answer,
    sources: topChunks.map(c => ({
      documentTitle: c.documentTitle,
      chunkIndex: c.chunkIndex,
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      text: c.text,
      score: c.score,
    })),
  };
}

module.exports = { answerQuestion };