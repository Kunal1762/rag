const { answerQuestion } = require('../services/query.service');

async function handleQuery(req, res, next) {
  try {
    const { question, documentId } = req.body;
    const result = await answerQuestion(req.sessionId,question, documentId,req.quota);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { handleQuery };