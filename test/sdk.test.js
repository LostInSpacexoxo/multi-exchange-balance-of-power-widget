import test from 'node:test';
import assert from 'node:assert/strict';
import nock from 'nock';
import { compare } from '../dist/index.js';

nock.disableNetConnect();
const end = Date.UTC(2026, 0, 1, 12);
const latest = end - 300_000;

function fixtures() {
  // Reverse order, including a partial candle and an older out-of-window one.
  return [12, 9, 12, 8].map((c, i) => {
    const ms = end - i * 300_000;
    return {
      ms,
      s: String(ms / 1000),
      c: String(c),
      tuple: [String(ms), '10', '12', '8', String(c), '5', '20'],
    };
  });
}

function get(host, path, body, query = true) {
  nock('https://' + host)
    .get(path)
    .query(query)
    .reply(200, body);
}

test('ten actual clients parse the same two closed buckets', async (t) => {
  t.mock.method(Date, 'now', () => end + 4599);
  const rows = fixtures();
  get(
    'api.gateio.ws',
    '/api/v4/spot/candlesticks',
    rows.map(({ s, c }) => [s, '20', c, '12', '8', '10', '5', 'true']),
  );
  get('api.kucoin.com', '/api/v1/market/candles', {
    code: '200000',
    data: rows.map(({ s, c }) => [s, '10', c, '12', '8', '5', '20']),
  });
  get(
    'api.coinbase.com',
    '/api/v3/brokerage/market/products/BTC-USD/candles',
    {
      candles: rows.map(({ s, c }) => ({
        start: s,
        open: '10',
        close: c,
        high: '12',
        low: '8',
        volume: '5',
      })),
    },
    (q) =>
      q.granularity === 'FIVE_MINUTE' &&
      Number(q.start) <= (latest - 300_000) / 1000 &&
      Number(q.end) === end / 1000,
  );
  const info = nock('https://api.hyperliquid.xyz');
  info
    .post('/info', { type: 'allPerpMetas' })
    .reply(200, [{ universe: [{ name: 'BTC', szDecimals: 5 }] }]);
  info.post('/info', { type: 'spotMeta' }).reply(200, { universe: [], tokens: [] });
  info.post('/info', { type: 'perpDexs' }).reply(200, [null]);
  info
    .post(
      '/info',
      (b) => b.type === 'candleSnapshot' && b.req.coin === 'BTC' && b.req.interval === '5m',
    )
    .reply(
      200,
      rows.map(({ ms, c }) => ({ t: ms, T: ms + 299999, o: '10', h: '12', l: '8', c })),
    );
  get('api.kraken.com', '/0/public/OHLC', {
    error: [],
    result: {
      last: latest / 1000,
      XXBTZUSD: rows.map(({ s, tuple }) => [Number(s), ...tuple.slice(1), 1]),
    },
  });
  get('api-aws.huobi.pro', '/market/history/kline', {
    status: 'ok',
    data: rows.map(({ s, c }) => ({ id: Number(s), open: 10, high: 12, low: 8, close: Number(c) })),
  });
  get(
    'api.binance.com',
    '/api/v3/klines',
    rows.map(({ ms, tuple }) => [...tuple.slice(0, 6), ms + 299999, '5', 1, '0', '0', '0']),
  );
  get('api.bybit.com', '/v5/market/kline', {
    retCode: 0,
    retMsg: 'OK',
    result: { category: 'spot', symbol: 'BTCUSDT', list: rows.map((r) => r.tuple) },
  });
  get('www.okx.com', '/api/v5/market/candles', {
    code: '0',
    msg: '',
    data: rows.map(({ tuple }) => [...tuple, '20', '1']),
  });
  get('api.bitget.com', '/api/v3/market/candles', {
    code: '00000',
    msg: 'success',
    data: rows.map(({ tuple }) => [...tuple, '20']),
  });
  const result = await compare({ period: 2 });
  assert.deepEqual(nock.pendingMocks(), []);
  assert.equal(result.openTime, latest);
  assert.equal(result.closeTime, end);
  assert.deepEqual(
    result.rows.map((r) => r.venue),
    [
      'gateio',
      'kucoin',
      'coinbase',
      'hyperliquid',
      'kraken',
      'htx',
      'binance',
      'bybit',
      'okx',
      'bitget',
    ],
  );
  for (const row of result.rows) {
    assert.equal(row.raw, -0.25, row.venue);
    assert.equal(row.value, 0.125, row.venue);
  }
});

test('unconfirmed and missing candles stay unavailable, failures are isolated', async (t) => {
  t.mock.method(Date, 'now', () => end);
  get('api.gateio.ws', '/api/v4/spot/candlesticks', [
    [String(latest / 1000), '20', '9', '12', '8', '10', '5', 'false'],
  ]);
  get('www.okx.com', '/api/v5/market/candles', {
    code: '0',
    msg: '',
    data: [[...fixtures()[1].tuple, '20', '0']],
  });
  get('api.coinbase.com', '/api/v3/brokerage/market/products/ETH-USD/candles', {
    candles: [{ start: String(latest / 1000), open: '10', close: '10', high: '10', low: '10' }],
  });
  const { rows } = await compare({ period: 1, asset: 'ETH' });
  assert.equal(rows.find((r) => r.venue === 'coinbase').value, 0);
  for (const row of rows.filter((r) => r.venue !== 'coinbase')) {
    assert.equal(row.value, null);
    assert.match(
      row.error,
      ['gateio', 'okx'].includes(row.venue) ? /Missing candle/ : /Request failed/,
    );
  }
});
