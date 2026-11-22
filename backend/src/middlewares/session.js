const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireSession(req, res, next) {
  const id = req.get('X-Session-Id');
  if (!id || !UUID_V4.test(id)) {
    return res.status(400).json({ error: 'Missing or invalid X-Session-Id header' });
  }
  req.sessionId = id.toLowerCase();
  next();
}

module.exports = { requireSession };