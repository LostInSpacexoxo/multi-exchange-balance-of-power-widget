# multi-exchange-balance-of-power-widget

Compare balance of power for the **same closed five-minute candle** on ten venues.
Version 0.1.0 includes a Node.js ESM library, the `bop` CLI and a plain HTML/JS
widget. All market reads are public and keyless. There is no account setup,
order path or credential input.

## Run from source

Use Node.js 22.20 or newer and npm. From the project root, run an offline demo first.

```sh
npm ci
npm run build
node dist/cli.js --demo
node dist/cli.js serve --demo
```

Open [the local widget](http://127.0.0.1:8787/). The **Demo** badge identifies
synthetic candles at a fixed time. Stop the server with Ctrl+C.

Actual output from `node dist/cli.js --demo` using the built-in offline data:

```text
DEMO · BTC · 5m · SMA 14 · 2026-01-01T11:55:00.000Z
gateio        USDT      +0.3346
kucoin        USDT      -0.1778
coinbase      USD       +0.4185
hyperliquid   USD perp  +0.5154
kraken        USD       +0.2449
htx           USDT      -0.3317
binance       USDT      +0.5040
bybit         USDT      +0.2377
okx           USDT      -0.1249
bitget        USDT      +0.3370
```

Omit `--demo` to read public production market data. These commands make real requests
when the CLI runs or when a browser loads the widget.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --period 1 --json
node dist/cli.js serve --port 8787
```

BTC and ETH are supported. The default is BTC with SMA 14. Set `--period` to
an integer from 1 (raw) to 50. The CLI shows the candle start in UTC. It exits
nonzero for invalid input or if every venue fails. JSON keeps partial results
and per-venue errors.

## Embed

With the server running, put either snippet in a local page. The script places
an iframe at the script's position, keeping styles separate from the host page.

```html
<script src="http://127.0.0.1:8787/embed.js" data-asset="BTC" data-period="14"></script>
```

```html
<iframe
  src="http://127.0.0.1:8787/embed?asset=BTC&amp;period=14"
  title="Balance of power"
  style="width:100%;max-width:760px;height:720px;border:0"
></iframe>
```

The server listens on loopback. These URLs point to the viewer's own computer.
For a shared page, the widget and its API must be reachable at the same origin
as each other. Replace the loopback origin in the snippet with that origin.
The browser reads `GET /api/power?asset=BTC&period=14`. Only the server runs SDKs.

The chart ranks available readings from highest to lowest. Hover a row for
the raw value or error. The widget refreshes five seconds after each close
and retries incomplete snapshots every 30 seconds. The server shares identical
queries for up to 20 seconds, expiring them at a new candle boundary.

## Install the local package

From the checkout, pack the build and install it into a new local example project.

```sh
npm pack
mkdir -p .scratch/example
cd .scratch/example
npm init -y
npm install ../../multi-exchange-balance-of-power-widget-0.1.0.tgz
npx bop --demo
```

Save this as `example.mjs` there and run `node example.mjs`.
Remove `demo: true` to use the public SDKs.

```js
import { balanceOfPower, compare } from 'multi-exchange-balance-of-power-widget';

console.log(balanceOfPower({ open: 100, high: 110, low: 90, close: 105 })); // 0.25
const { openTime, closeTime, rows } = await compare({ asset: 'BTC', period: 14, demo: true });
console.log(new Date(openTime), new Date(closeTime));
for (const { venue, market, raw, value, error } of rows) {
  console.log(venue, market, raw, value, error);
}
```

## Calculation and alignment

- A candle's power is `(close - open) / (high - low)`, or zero when high equals
  low. A positive value means the close exceeded the open. The SMA is the
  arithmetic mean of the last N individual powers, including the target candle.
- The library takes one UTC clock reading before calling the SDKs. At 12:03 UTC
  the target is 11:55 inclusive through 12:00 exclusive. `openTime` and
  `closeTime` are Unix milliseconds. Keep the server clock synchronized.
- Each adapter maps its own OHLC layout and timestamp unit. For example,
  [Coinbase public candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles)
  use second timestamps and [Bitget candles](https://www.bitget.com/docs/catalog/market/market-data)
  use millisecond tuples. The library indexes rows by start time, so newest-first
  responses work and duplicates count once. It ignores forming candles and
  rejects unconfirmed Gate.io and OKX rows.
- A missing slot, invalid price range or failed request leaves that venue's
  `raw` and `value` null with an `error`. No backfill or cross-venue time shift
  occurs. For your own data, `summarize(candles, openTime, period)` accepts
  numeric `{ time, open, high, low, close }` rows with UTC millisecond starts.
- Markets differ. The widget labels the quote for spot pairs and identifies
  Hyperliquid's perpetual market. A shared time window does not make the
  instruments interchangeable.

## SDKs

This project uses the Siebly SDKs because they are easy to use. Typed REST
clients expose each venue's request parameters and response shapes. The SDKs
handle request construction and signing where required. These public candle
reads need no signing credentials. SDK broker and referral defaults are unchanged.

| Venue | Market | npm | GitHub |
| --- | --- | --- | --- |
| Gate.io | USDT spot | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) |
| KuCoin | USDT spot | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) |
| Coinbase | USD spot | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) |
| Hyperliquid | USD perpetual | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) |
| Kraken | USD spot | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) |
| HTX | USDT spot | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) |
| Binance | USDT spot | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) |
| Bybit | USDT spot | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) |
| OKX | USDT spot | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) |
| Bitget | USDT spot | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) |

## Checks

From the project root after `npm ci`, run:

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run test:browser
npm run verify:package
```

Offline tests intercept HTTP below all ten real clients. The browser test uses
local Chrome or a Chromium executable selected with `CHROME_PATH`.
Package verification packs and scans the archive for unexpected files,
private paths and common credential patterns. It installs the tarball in a
temporary project under this directory and compares CLI and library results.
It may need npm registry access.

The live check skips by default. The following command contacts all ten public
production APIs, prints PASS or FAIL per venue for BTC SMA 14 and exits nonzero
for any missing or failed venue.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

## License

[MIT](LICENSE)
