const request = require('supertest');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

// wrapper so every request carries a session header
const as = (app, session) => ({
  get: url => request(app).get(url).set('X-Session-Id', session),
  post: url => request(app).post(url).set('X-Session-Id', session),
  delete: url => request(app).delete(url).set('X-Session-Id', session),
});

module.exports = { as, A, B };