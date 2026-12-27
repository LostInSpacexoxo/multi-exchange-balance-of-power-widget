import { checkPeriod, INTERVAL, summarize } from './power.js';
import { readCandles, venues, type Asset, type Venue } from './venues.js';

export { balanceOfPower, summarize, type Candle, type OHLC } from './power.js';
export { venues, type Asset, type Venue } from './venues.js';

export interface Options {
  asset?: Asset;
  period?: number;
  demo?: boolean;
}

export type Reading = { venue: Venue; market: string } & (
  { raw: number; value: number; error: null } | { raw: null; value: null; error: string }
);

function demoCandles(index: number, asset: Asset, openTime: number, period: number) {
  const bias = [0.31, -0.19, 0.43, 0.54, 0.26, -0.34, 0.48, 0.22, -0.12, 0.36][index];
  return Array.from({ length: period }, (_, i) => {
    const move = bias * (asset === 'BTC' ? 1 : -0.8) + 0.42 * Math.sin(index + i * 1.7);
    return {
      time: openTime - i * INTERVAL,
      open: 100,
      close: 100 + move * 10,
      high: 105 + move * 5,
      low: 95 + move * 5,
    };
  });
}

/** Compare one closed UTC bucket. Times are Unix milliseconds, closeTime is exclusive. */
export async function compare({ asset = 'BTC', period = 14, demo = false }: Options = {}) {
  if (asset !== 'BTC' && asset !== 'ETH') throw new RangeError('asset must be BTC or ETH');
  checkPeriod(period);
  const closeTime = demo ? Date.UTC(2026, 0, 1, 12) : Math.floor(Date.now() / INTERVAL) * INTERVAL;
  const openTime = closeTime - INTERVAL;
  const rows = await Promise.all(
    venues.map(async (venue, i): Promise<Reading> => {
      const market =
        venue === 'hyperliquid'
          ? 'USD perp'
          : venue === 'coinbase' || venue === 'kraken'
            ? 'USD'
            : 'USDT';
      let candles;
      try {
        candles = demo
          ? demoCandles(i, asset, openTime, period)
          : await readCandles(venue, asset, closeTime, period);
      } catch {
        return { venue, market, raw: null, value: null, error: 'Request failed' };
      }
      try {
        return { venue, market, ...summarize(candles, openTime, period), error: null };
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return { venue, market, raw: null, value: null, error: error.message };
      }
    }),
  );
  return { asset, period, demo, openTime, closeTime, rows };
}
