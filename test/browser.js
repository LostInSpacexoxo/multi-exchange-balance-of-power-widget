import test from 'node:test';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { compare } from '../dist/index.js';
import { createWidgetServer } from '../dist/server.js';

test('standalone controls, narrow screens and head/body embeds', async (t) => {
  const server = createWidgetServer(true).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  mkdirSync('.scratch', { recursive: true });
  process.env.TMPDIR = '.scratch';
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' }),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(url + '/')
      ? route.continue()
      : route.abort(),
  );
  await page.goto(url);
  await page.waitForSelector('li strong');
  assert.equal(await page.locator('li').count(), 10);
  for (const width of [930, 375, 320]) {
    await page.setViewportSize({ width, height: 780 });
    assert.equal(await page.locator('body').evaluate((body) => body.scrollWidth), width);
  }
  await page.click('[data-asset=ETH]');
  await page.selectOption('#period', '1');
  await page.waitForSelector('li strong');
  const { rows } = await compare({ asset: 'ETH', period: 1, demo: true });
  assert.equal(await page.locator('.positive.grid').count(), rows.filter((r) => r.raw > 0).length);
  await page.click('#refresh');
  await page.waitForSelector('#refresh:enabled');
  const script = '<script src="' + url + '/embed.js" data-asset="ETH" data-period="7"></script>';
  for (const html of [
    script,
    '<body>' + script,
    '<iframe src="' + url + '/embed?asset=ETH&period=7"></iframe>',
  ]) {
    await page.setContent(html);
    const frame = page.frameLocator('iframe');
    await frame.locator('li strong').first().waitFor();
    assert.equal(await frame.locator('#period').inputValue(), '7');
    assert.equal((await frame.locator('[aria-pressed=true]').textContent()).trim(), 'ETH');
  }
});
