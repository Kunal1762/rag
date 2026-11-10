const { withRetry, isTransient } = require('../../src/utils/retry');

const statusError = status => Object.assign(new Error('x'), { status });

describe('isTransient', () => {
  test('429, 503 and network failures are transient', () => {
    expect(isTransient(statusError(429))).toBe(true);
    expect(isTransient(statusError(503))).toBe(true);
    expect(isTransient(new TypeError('fetch failed'))).toBe(true);
  });
  test('other errors are not', () => {
    expect(isTransient(statusError(400))).toBe(false);
    expect(isTransient(new Error('boom'))).toBe(false);
  });
});

describe('withRetry', () => {
  test('returns the result when the first call works', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    await expect(withRetry(fn, { baseDelayMs: 1 })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  test('retries a transient failure, then succeeds', async () => {
    const fn = jest.fn().mockRejectedValueOnce(statusError(429)).mockResolvedValue('ok');
    await expect(withRetry(fn, { retries: 3, baseDelayMs: 1 })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  test('does not retry a non-transient error', async () => {
    const fn = jest.fn().mockRejectedValue(statusError(400));
    await expect(withRetry(fn, { baseDelayMs: 1 })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });
  test('gives up after the retry limit', async () => {
    const fn = jest.fn().mockRejectedValue(statusError(503));
    await expect(withRetry(fn, { retries: 3, baseDelayMs: 1 })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(4); // first try + 3 retries
  });
});