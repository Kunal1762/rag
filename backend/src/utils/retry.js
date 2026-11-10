function isTransient(err) {
  if (err.status === 429 || err.status === 503) return true;
  return err instanceof TypeError && err.message === 'fetch failed'; // network drop, timeout, DNS blip
}

async function withRetry(fn, { retries = 4, baseDelayMs = 2000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isTransient(err) || attempt > retries) throw err;
      await new Promise(resolve => setTimeout(resolve, baseDelayMs * attempt));
    }
  }
}

module.exports = { withRetry, isTransient };