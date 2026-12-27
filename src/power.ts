export const INTERVAL = 300_000;

export interface OHLC {
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface Candle extends OHLC {
  /** UTC bucket start, Unix milliseconds. */
  time: number;
}

export function balanceOfPower({ open, high, low, close }: OHLC): number {
  if (
    ![open, high, low, close].every(Number.isFinite) ||
    low > Math.min(open, close) ||
    high < Math.max(open, close)
  ) {
    throw new RangeError('Invalid OHLC');
  }
  return high === low ? 0 : (close - open) / (high - low);
}

export function checkPeriod(period: number) {
  if (!Number.isInteger(period) || period < 1 || period > 50) {
    throw new RangeError('period must be an integer from 1 to 50');
  }
}

/** Walk exact five-minute slots, independent of response ordering. */
export function summarize(candles: Candle[], openTime: number, period = 14) {
  checkPeriod(period);
  if (!Number.isSafeInteger(openTime) || openTime % INTERVAL !== 0) {
    throw new RangeError('Expected a five-minute UTC bucket start in milliseconds');
  }
  const slots = new Map(candles.map((c) => [c.time, c]));
  const values = Array.from({ length: period }, (_, i) => {
    const time = openTime - i * INTERVAL;
    const candle = slots.get(time);
    if (!candle) throw new RangeError('Missing candle at ' + new Date(time).toISOString());
    return balanceOfPower(candle);
  });
  return { raw: values[0], value: values.reduce((sum, v) => sum + v, 0) / period };
}
