const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const rateLimit = require('express-rate-limit');


const documentRoutes = require('./routes/document.routes');
const queryRoutes = require('./routes/query.routes');
const { errorHandler } = require('./middlewares/errorHandler');
const { requireSession } = require('./middlewares/session');

const app = express();

app.use(cors());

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
app.post('/documents', uploadLimiter); // runs first, then falls through to the router

app.use('/documents', requireSession, documentRoutes);
app.use('/query', requireSession, queryRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler); // must be last

module.exports = app;