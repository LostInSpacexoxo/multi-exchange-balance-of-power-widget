# Balance of power v0.1.0

## Goal
Compare the same fully closed candle across ten venues in an ESM library,
a CLI and an embeddable plain JavaScript widget. Use only keyless public
market data through the ten Siebly SDKs, with their defaults intact.

## Decisions
- Use Node.js and TypeScript for the SDK adapters and a loopback HTTP server.
  Serve a standalone page, an iframe and a script embed. Keep SDKs on the server.
- Default to BTC, five-minute UTC buckets and a 14-period simple moving average.
  Support ETH and periods from 1 (raw) to 50. Label differing quotes and markets.
- Freeze the latest closed interval before fetching. Sort and deduplicate by
  bucket start. Require a contiguous window ending exactly at that bucket.
  Surface unavailable venues individually, without moving the comparison back.
- Include a deterministic, explicitly labeled offline demo for examples and tests.

## Acceptance criteria
- All ten SDKs supply public candles. Normalize their timestamps and OHLC
  shapes, including reverse order and unconfirmed candles.
- Compute (close - open) / (high - low), or zero for a flat candle, then
  average the requested window. All three interfaces agree.
- Package 0.1.0 includes MIT licensing, usage examples, SDK links and the
  assets needed to run from an isolated install. No credentials or trading.

## Test plan
Test math, alignment, gaps, partial failures, SDK responses via intercepted
HTTP, CLI, embeds and server offline. Typecheck, lint, build and verify the
packed contents and isolated install. Provide an opt-in live check requiring
the exact latest closed window per venue, including Coinbase. The standing
production API prohibition prevents running that check during this task.
