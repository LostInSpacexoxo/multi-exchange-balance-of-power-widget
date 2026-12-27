import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createWidgetServer } from '../dist/server.js';
import { compare } from '../dist/index.js';

function run(...args) {
  return spawnSync(process.execPath, ['dist/cli.js', '--demo', ...args], { encoding: 'utf8' });
}

test('demo CLI uses the library and validates parameters', async () => {
  const json = run('--json', '--period', '1', '--asset', 'ETH');
  assert.equal(json.status, 0, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), await compare({ demo: true, asset: 'ETH', period: 1 }));
  const cli = run();
  assert.match(cli.stdout, /DEMO.*BTC.*SMA 14/);
  assert.match(cli.stdout, /coinbase.*USD/);
  assert.equal(run('--period', '0').status, 1);
  assert.equal(run('--asset', 'USD').status, 1);
});

test('server delivers both embeds and keeps demo selection server-side', async (t) => {
  const server = createWidgetServer(true).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const get = (path) => fetch('http://127.0.0.1:' + server.address().port + path);
  for (const path of ['/', '/embed', '/widget.js', '/widget.css', '/embed.js']) {
    assert.equal((await get(path)).status, 200, path);
  }
  assert.equal((await get('/package.json')).status, 404);
  assert.equal((await get('/api/power?asset=USD')).status, 400);
  assert.equal((await get('/api/power?period=0')).status, 400);
  const data = await (await get('/api/power?asset=ETH&period=7&demo=false')).json();
  assert.deepEqual(data, await compare({ demo: true, asset: 'ETH', period: 7 }));
});
