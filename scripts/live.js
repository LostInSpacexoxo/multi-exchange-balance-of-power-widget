import { compare } from '../dist/index.js';

if (process.env.RUN_LIVE_TESTS !== '1') {
  console.log('SKIP live reads (requires RUN_LIVE_TESTS=1)');
} else {
  const { openTime, rows } = await compare();
  console.log('BTC · 5m · SMA 14 · ' + new Date(openTime).toISOString());
  for (const { venue, market, value, error } of rows) {
    const pass = value !== null && Number.isFinite(value) && Math.abs(value) <= 1;
    console.log(pass ? 'PASS' : 'FAIL', venue, market, error ?? value);
    if (!pass) process.exitCode = 1;
  }
}
