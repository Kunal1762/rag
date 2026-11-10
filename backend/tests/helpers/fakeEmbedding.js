const DIMS = 768;
const TOPICS = [/slow start|congestion/i, /dns|domain name/i];

function fakeVector(text) {
  const v = new Array(DIMS).fill(0);
  const topic = TOPICS.findIndex(re => re.test(text));
  v[topic === -1 ? TOPICS.length : topic] = 1; // unmatched text gets its own unrelated slot
  return v;
}

module.exports = { fakeVector, DIMS };