import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { compare } from './index.js';
import { checkPeriod, INTERVAL } from './power.js';

export function parseSelection(asset = 'BTC', period = '14') {
  if (asset !== 'BTC' && asset !== 'ETH') throw new RangeError('asset must be BTC or ETH');
  checkPeriod(Number(period));
  return { asset, period: Number(period) } as const;
}

export function createWidgetServer(demo = false) {
  const files = new Map(
    [
      ['/', ['index.html', 'text/html']],
      ['/embed', ['index.html', 'text/html']],
      ['/widget.js', ['widget.js', 'text/javascript']],
      ['/embed.js', ['embed.js', 'text/javascript']],
      ['/widget.css', ['widget.css', 'text/css']],
    ].map(
      ([path, [file, type]]) =>
        [
          path,
          { type, body: readFileSync(new URL('../public/' + file, import.meta.url)) },
        ] as const,
    ),
  );

  // Share in-flight reads between embeds, never across candle boundaries.
  const cache = new Map<string, { expires: number; data: ReturnType<typeof compare> }>();
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end();
    try {
      const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost');
      const file = files.get(pathname);
      if (file)
        return res.writeHead(200, { 'Content-Type': file.type + '; charset=utf-8' }).end(file.body);
      if (pathname !== '/api/power') return res.writeHead(404).end();
      const { asset, period } = parseSelection(
        searchParams.get('asset') ?? undefined,
        searchParams.get('period') ?? undefined,
      );
      const key = asset + period;
      const now = Date.now();
      let entry = cache.get(key);
      if (!entry || entry.expires <= now) {
        entry = {
          expires: Math.min(now + 20_000, now - (now % INTERVAL) + INTERVAL),
          data: compare({ asset, period, demo }),
        };
        cache.set(key, entry);
      }
      const result = await entry.data;
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(error instanceof RangeError || error instanceof TypeError ? 400 : 500).end();
    }
  });
}
