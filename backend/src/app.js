const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const limits = require('./config/limits');

const documentRoutes = require('./routes/document.routes');
const queryRoutes = require('./routes/query.routes');
const { errorHandler } = require('./middlewares/errorHandler');
const { requireSession } = require('./middlewares/session');
const { attachQuota } = require('./middlewares/quota');

const app = express();

// behind a proxy (Render, etc.) req.ip would otherwise be the proxy's address for every visitor
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

const origins = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors(origins.length ? { origin: origins } : undefined)); // no CORS_ORIGINS set = open, fine for local dev
app.get('/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ status: dbUp ? 'ok' : 'degraded', db: dbUp ? 'connected' : 'disconnected' });
});

app.use(express.json({ limit: '1mb' }));

const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test', // Jest sets NODE_ENV=test automatically
  message: { error: 'Too many requests, please slow down.' },
});
const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Upload limit reached, try again in a few minutes.' },
});

app.use(generalLimiter);
app.post('/documents', uploadLimiter);
 // runs first, then falls through to the router
app.get('/config', (req, res) => {
  res.json({
    maxDocsPerSession: limits.MAX_DOCS_PER_SESSION,
    sessionTtlHours: limits.SESSION_TTL_HOURS,
    maxUploadMb: limits.MAX_UPLOAD_MB,
    maxPdfPages: limits.MAX_PDF_PAGES,
  });
});

app.post('/documents/upload', uploadLimiter);

app.use('/documents', requireSession, attachQuota ,documentRoutes);
app.use('/query', requireSession,attachQuota, queryRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler); // must be last

module.exports = app;