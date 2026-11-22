const num = (name, fallback) => Number(process.env[name]) || fallback;

module.exports = {
  SAMPLE_OWNER: 'sample', // shared, read-only documents visible to every session
  MAX_DOCS_PER_SESSION: num('MAX_DOCS_PER_SESSION', 3),
  SESSION_TTL_HOURS: num('SESSION_TTL_HOURS', 24),
};