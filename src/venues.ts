import { RestClient as Gate } from 'gateio-api';
import { SpotClient as Kucoin } from 'kucoin-api';
import { CBAdvancedTradeClient as Coinbase } from 'coinbase-api';
import { RestClient as Hyperliquid } from '@siebly/hyperliquid-api';
import { SpotClient as Kraken } from '@siebly/kraken-api';
import { SpotClient as Htx } from '@siebly/htx-api';
import { MainClient as Binance } from 'binance';
import { RestClientV5 as Bybit } from 'bybit-api';
import { RestClient as Okx } from 'okx-api';
import { RestClientV3 as Bitget } from 'bitget-api';
import { INTERVAL, type Candle } from './power.js';

export const venues = [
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
] as const;
export type Venue = (typeof venues)[number];
export type Asset = 'BTC' | 'ETH';

const network = { timeout: 10_000 };

function decimal(value: unknown): number {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

// Canonical order for millisecond tuples. Convert seconds explicitly at source.
function candle([time, open, high, low, close]: readonly unknown[]): Candle {
  return {
    time: decimal(time),
    open: decimal(open),
    high: decimal(high),
    low: decimal(low),
    close: decimal(close),
  };
}

export async function readCandles(
  venue: Venue,
  asset: Asset,
  closeTime: number,
  period: number,
): Promise<Candle[]> {
  const symbol = asset + 'USDT';
  // Allow for inclusive endpoints and a forming candle.
  const limit = period + 2;
  const from = closeTime - limit * INTERVAL;
  switch (venue) {
    case 'gateio': {
      const data = await new Gate({}, network).getSpotCandles({
        currency_pair: asset + '_USDT',
        interval: '5m',
        limit,
      });
      return data
        .filter((r) => r[7] === undefined || ['true', '1'].includes(String(r[7])))
        .map(([t, , c, h, l, o]) => candle([Number(t) * 1000, o, h, l, c]));
    }
    case 'kucoin': {
      const { data } = await new Kucoin({}, network).getKlines({
        symbol: asset + '-USDT',
        type: '5min',
        startAt: from / 1000,
        endAt: closeTime / 1000,
      });
      return data.map(([t, o, c, h, l]) => candle([Number(t) * 1000, o, h, l, c]));
    }
    case 'coinbase': {
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: asset + '-USD',
        granularity: 'FIVE_MINUTE',
        start: String(from / 1000),
        end: String(closeTime / 1000),
      });
      return candles.map((r) => candle([Number(r.start) * 1000, r.open, r.high, r.low, r.close]));
    }
    case 'hyperliquid': {
      const data = await new Hyperliquid({}, network).getCandles({
        coin: asset,
        interval: '5m',
        startTime: from,
        endTime: closeTime - 1,
      });
      return data.map((r) => candle([r.t, r.o, r.h, r.l, r.c]));
    }
    case 'kraken': {
      const { result } = await new Kraken({}, network).getCandles({
        pair: asset === 'BTC' ? 'XBTUSD' : 'ETHUSD',
        interval: 5,
        since: from / 1000,
      });
      // Kraken returns a canonical pair name alongside a numeric "last" cursor.
      const data = Object.values(result).find((r) => Array.isArray(r));
      if (!data) throw new Error('Missing pair');
      return data.map(([t, o, h, l, c]) => candle([Number(t) * 1000, o, h, l, c]));
    }
    case 'htx': {
      const { data } = await new Htx({}, network).getKlines({
        symbol: symbol.toLowerCase(),
        period: '5min',
        size: limit,
      });
      return data.map((r) => candle([r.id * 1000, r.open, r.high, r.low, r.close]));
    }
    case 'binance': {
      const data = await new Binance({}, network).getKlines({ symbol, interval: '5m', limit });
      return data.map(candle);
    }
    case 'bybit': {
      const { result } = await new Bybit({}, network).getKline({
        category: 'spot',
        symbol,
        interval: '5',
        limit,
      });
      return result.list.map(candle);
    }
    case 'okx': {
      const data = await new Okx({}, network).getCandles({
        instId: asset + '-USDT',
        bar: '5m',
        limit: String(limit),
      });
      return data.filter((r) => String(r[8]) === '1').map(candle);
    }
    case 'bitget': {
      const { data } = await new Bitget({}, network).getCandles({
        category: 'SPOT',
        symbol,
        interval: '5m',
        limit: String(limit),
      });
      return data.map(candle);
    }
  }
}
