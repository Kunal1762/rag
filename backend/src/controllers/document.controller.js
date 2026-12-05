const { ingestDocument, listDocuments, deleteDocument } = require('../services/document.service');
const {ingestPdf}=require('../services/document.service')
async function createDocument(req, res, next) {
  try {
    const { title, text } = req.body;
    const result = await ingestDocument(req.sessionId,title, text,{ quota: req.quota });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function getDocuments(req, res, next) {
  try {
    res.status(200).json(await listDocuments(req.sessionId));
  } catch (err) {
    next(err);
  }
}

async function removeDocument(req, res, next) {
  try {
    const result = await deleteDocument(req.sessionId,req.params.id);
    if (!result) return res.status(404).json({ error: 'Document not found' });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
async function uploadDocument(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file received. Send one PDF in the "file" field.' });
    const result = await ingestPdf(req.sessionId, req.file, req.body.title, { quota: req.quota });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { createDocument, getDocuments, removeDocument, uploadDocument };