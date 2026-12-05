const { createQuota } = require('../services/quota.service');

function attachQuota(req, res, next) {
  if (!req.ip) return next(new Error('Client IP unavailable; check the trust proxy setting'));
  req.quota = createQuota(req.ip);
  next();
}

module.exports = { attachQuota };