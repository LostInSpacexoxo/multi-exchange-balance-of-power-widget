#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { compare } from './index.js';
import { createWidgetServer, parseSelection } from './server.js';

const help = `Usage:
  bop [--asset BTC|ETH] [--period 1-50] [--json] [--demo]
  bop serve [--port 8787] [--demo]

Compare five-minute public candles. Default BTC, SMA 14. Use --period 1 for raw power.
Use --demo for deterministic offline data.`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      asset: { type: 'string' },
      period: { type: 'string' },
      port: { type: 'string' },
      demo: { type: 'boolean' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(help);
  if (positionals.length === 1 && positionals[0] === 'serve') {
    if (values.json || values.asset !== undefined || values.period !== undefined)
      throw new Error(help);
    const port = Number(values.port ?? 8787);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');
    const server = createWidgetServer(values.demo);
    server.on('error', () => {
      console.error('Cannot listen on port ' + port);
      process.exitCode = 1;
    });
    server.listen(port, '127.0.0.1', () =>
      console.log((values.demo ? 'DEMO' : 'Public candles') + ' · http://127.0.0.1:' + port + '/'),
    );
    return;
  }
  if (positionals.length || values.port !== undefined) throw new Error(help);
  const selection = parseSelection(values.asset, values.period);
  const result = await compare({ ...selection, demo: values.demo });
  const { asset, period, demo, rows, openTime } = result;
  if (rows.every((r) => r.error)) process.exitCode = 1;
  if (values.json) return console.log(JSON.stringify(result, null, 2));
  const mode = period === 1 ? 'Raw' : 'SMA ' + period;
  console.log(
    [demo ? 'DEMO' : 'Public', asset, '5m', mode, new Date(openTime).toISOString()].join(' · '),
  );
  for (const { venue, market, value, error } of rows) {
    const display = value === null ? error : (value > 0 ? '+' : '') + value.toFixed(4);
    console.log(venue.padEnd(13), market.padEnd(9), display);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
