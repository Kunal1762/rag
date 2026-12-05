const Usage = require('../models/usage.model');
const { IP_DAILY_CALLS, GLOBAL_DAILY_CALLS } = require('../config/limits');
const { HttpError } = require('../utils/httpError');

const DAY_MS = 24 * 60 * 60 * 1000;
const today = () => new Date().toISOString().slice(0, 10); // UTC date

// atomically add to a counter and return the new total
async function add(key, units) {
  const update = { $inc: { count: units }, $setOnInsert: { expiresAt: new Date(Date.now() + 2 * DAY_MS) } };
  for (let attempt = 0; ; attempt++) {
    try {
      const doc = await Usage.findOneAndUpdate({ key }, update, { upsert: true, returnDocument: 'after' });
      return doc.count;
    } catch (err) {
      if (err.code === 11000 && attempt < 2) continue; // two first-ever requests raced to create the counter
      throw err;
    }
  }
}

const refund = (key, units) => Usage.updateOne({ key }, { $inc: { count: -units } });

async function reserve(ip, units) {
  if (units <= 0) return;
  const day = today();
  const ipKey = `ip:${ip}:${day}`;
  const globalKey = `global:${day}`;

  if ((await add(ipKey, units)) > IP_DAILY_CALLS) {
    await refund(ipKey, units);
    throw new HttpError(429, 'Daily usage limit reached for your network. Please try again tomorrow.');
  }
  if ((await add(globalKey, units)) > GLOBAL_DAILY_CALLS) {
    await refund(globalKey, units);
    await refund(ipKey, units); // the visitor shouldn't be charged for capacity we couldn't give them
    throw new HttpError(503, 'The demo has reached its daily capacity. Please try again tomorrow.');
  }
}

const createQuota = ip => ({ reserve: units => reserve(ip, units) });
const unlimited = { reserve: async () => {} }; // default for scripts and seeding

module.exports = { createQuota, unlimited };