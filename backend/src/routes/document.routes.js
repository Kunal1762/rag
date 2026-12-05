const express = require('express');
const router = express.Router();
const { createDocument, getDocuments, removeDocument } = require('../controllers/document.controller');
const { validate } = require('../middlewares/validate');
const { createDocumentSchema } = require('../validators/document.validator');
const multer = require('multer');
const { MAX_UPLOAD_MB } = require('../config/limits');
const { uploadDocumentSchema } = require('../validators/document.validator');
const { uploadDocument } = require('../controllers/document.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.floor(MAX_UPLOAD_MB * 1024 * 1024),
    files: 1
  }
});
router.post('/', validate(createDocumentSchema) ,createDocument);
router.post('/upload', upload.single('file'), validate(uploadDocumentSchema), uploadDocument);
router.get('/', getDocuments);
router.delete('/:id', removeDocument);

module.exports = router;