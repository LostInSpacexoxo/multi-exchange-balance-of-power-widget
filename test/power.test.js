import test from 'node:test';
import assert from 'node:assert/strict';
import { balanceOfPower, compare, summarize } from '../dist/index.js';

const start = Date.UTC(2026, 0, 1);
const step = 300_000;
const candle = (i, close) => ({ time: start + i * step, open: 10, high: 12, low: 8, close });

test('signed power, flat candles and impossible ranges', () => {
  assert.equal(balanceOfPower(candle(0, 11)), 0.25);
  assert.equal(balanceOfPower(candle(0, 8)), -0.5);
  assert.equal(balanceOfPower({ open: 7, close: 7, high: 7, low: 7 }), 0);
  for (const close of [NaN, Infinity, 15, 5]) {
    assert.throws(() => balanceOfPower(candle(0, close)), RangeError);
  }
});

test('uses exact time slots even with reverse order, duplicates and open candles', () => {
  const candles = [candle(2, 12), candle(1, 9), candle(1, 9), candle(0, 12)];
  assert.deepEqual(summarize(candles, start + step, 2), { raw: -0.25, value: 0.125 });
  assert.deepEqual(summarize(candles, start + step, 1), { raw: -0.25, value: -0.25 });
});

test('never substitutes older, misaligned or repeated values for gaps', () => {
  const candles = [candle(-1, 8), candle(0.5, 9), candle(1, 9), candle(1, 9)];
  assert.throws(() => summarize(candles, start + step, 2), /Missing candle/);
  assert.throws(() => summarize(candles, start + step * 2, 1), /Missing candle/);
});

test('validates options before querying and defaults to SMA 14', async () => {
  for (const period of [0, -1, 1.5, NaN, 51]) {
    await assert.rejects(compare({ period, demo: true }), /period/);
  }
  await assert.rejects(compare({ asset: 'XYZ', demo: true }), /asset/);
  const demo = await compare({ demo: true });
  assert.equal(demo.period, 14);
  assert.equal(demo.rows.length, 10);
  assert.ok(demo.rows.every((row) => Number.isFinite(row.value)));
});
