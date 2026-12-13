import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { pages, serve } from '../concepts/review.mjs';
import { studies } from '../concepts/studies.mjs';

test('local concept review only serves the five matched views in each design', async t => {
  const stories = await studies(process.env.FINDINGS_DIR || resolve('.astro/design-input'));
  const output = pages(stories);
  assert.equal(output.size, 20);
  for (const [path, html] of output) {
    assert.doesNotMatch(html, /undefined|NaN|<script\b|https?:\/\/100\.|\.tar\.gz/);
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (link.startsWith('#')) assert.ok(html.includes('id="' + link.substring(1) + '"'), link);
      else assert.ok(output.has(link), path + ' → ' + link);
    }
    if (path.startsWith('/compare/')) continue;
    for (const key of ['a','b','c']) {
      assert.ok(html.includes('href="/' + key + path.substring(2) + '"'), 'missing equivalent view ' + path);
    }
    const current = stories.find(s => path.endsWith('/' + s.id + '/'));
    if (current) {
      assert.ok(html.includes(current.summary));
      assert.ok(html.includes(current.run));
      assert.ok(html.includes(current.caveat));
    }
  }
  const server = serve(output).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(origin + '/.astro/design-input/findings-index.json')).status, 404);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  const problems = [];
  for (const path of output.keys()) {
    if (path.startsWith('/compare/') && path !== '/compare/') continue;
    await page.goto(origin + path);
    assert.equal(await page.locator('h1').count(), 1, path);
    const summary = page.locator('#evidence summary');
    if (await summary.count()) await summary.click();
    for (const width of [360, 768, 1366]) {
      await page.setViewportSize({width, height: 850});
      const actual = await page.evaluate(() => document.documentElement.scrollWidth);
      if (actual > width) problems.push({path,width,actual});
    }
    if (path === '/compare/') {
      assert.equal(page.frames().length, 4);
      await page.frameLocator('iframe').first().locator('.trial a[href="/b/"]').click();
      await page.waitForURL(origin + '/b/');
      continue;
    }
    const checks = await new AxeBuilder({page}).analyze();
    for (const v of checks.violations.filter(v => ['serious','critical'].includes(v.impact))) {
      problems.push({path, rule: v.id, nodes: v.nodes.slice(0,3).map(n => n.target)});
    }
  }
  assert.deepEqual(problems, []);
});
