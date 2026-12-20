import { test, expect } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const fixtureIndex = JSON.parse(await readFile(resolve(projectRoot, 'fixtures/findings/findings-index.json'), 'utf8'));
const fixtures = fixtureIndex.findings;

test('finding page separates the verdict badge, default sentence, and authored headline', async ({ page }) => {
  await page.goto('/findings/fixture-supports/');
  await expect(page.locator('.finding-verdict')).toContainText('Supports the claim');
  await expect(page.locator('.finding-verdict-sentence')).toHaveText('The evidence supports this.');
  await expect(page.locator('.finding-headline')).toHaveText('The synthetic evidence supports this.');
});

test('homepage cards show only current studies and keep updates separate', async ({ browser }) => {
  const page = await browser.newPage({javaScriptEnabled:false});
  await page.goto('/');
  const cards = page.locator('main article');
  await expect(cards).toHaveCount(6);
  const hrefs = await cards.locator('a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')));
  expect(new Set(hrefs).size).toBe(6);
  for (const href of hrefs) {
    expect(fixtures.find(f => href === '/findings/' + f.slug + '/')?.status).toBe('active');
  }
  await expect(cards.locator('h2 + svg + .answer h3')).toHaveCount(6);
  const news = page.getByRole('complementary', {name:'Publication updates'});
  await expect(news.getByText('What’s new')).toBeVisible();
  for (const width of [1366, 768, 360]) {
    await page.setViewportSize({width,height:900});
    const left = await cards.first().boundingBox();
    const center = await cards.nth(1).boundingBox();
    const right = await news.boundingBox();
    expect(left.y === center.y).toBe(width > 720);
    if (width === 1366) expect(right.x > center.x && right.width < left.width).toBe(true);
    else expect(right.y).toBeGreaterThan(center.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  const question = await cards.first().locator('h2').innerText();
  await cards.first().locator('svg').click();
  await expect(page.locator('h1')).toHaveText(question);
  await page.close();
});

test('glossary terms have shareable links without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled:false, viewport:{ width:360, height:800 } });
  await page.goto('/how-to-read/');
  await page.getByRole('link', { name:'homelessness glossary' }).click();
  for (const name of ['CoC','Sheltered','Unsheltered','PSH']) {
    await page.getByRole('link', {name, exact:true}).click();
    await expect(page.locator('section:target')).toHaveAttribute('id',name.toLowerCase());
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.close();
});

test('JavaScript-disabled full list and static verdict/status routes include the expected findings', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/findings/');
  await expect(page.locator('[data-finding]')).toHaveCount(fixtures.length);

  for (const verdict of ['supports_claim', 'partly_supports_claim', 'no_meaningful_effect', 'contradicts_claim', 'inconclusive', 'mixed']) {
    await page.goto(`/findings/verdict/${verdict}/`);
    const expected = fixtures.filter((finding) => finding.headline_verdict === verdict).map((finding) => finding.slug).sort();
    const actual = await page.locator('[data-finding]').evaluateAll((nodes) => nodes.map((node) => node.querySelector('a')?.getAttribute('href')?.split('/')[2]).sort());
    expect(actual, `static verdict filter ${verdict}`).toEqual(expected);
  }
  for (const status of ['active', 'superseded', 'retracted']) {
    await page.goto(`/findings/status/${status}/`);
    const expected = fixtures.filter((finding) => finding.status === status).map((finding) => finding.slug).sort();
    const actual = await page.locator('[data-finding]').evaluateAll((nodes) => nodes.map((node) => node.querySelector('a')?.getAttribute('href')?.split('/')[2]).sort());
    expect(actual, `static status filter ${status}`).toEqual(expected);
  }
  await context.close();
});

test('enhanced shared filters update the URL and restore the same result set', async ({ page }) => {
  await page.goto('/findings/');
  await page.locator('[data-filter="verdict"]').selectOption('inconclusive');
  await page.locator('[data-filter="status"]').selectOption('active');
  await expect(page).toHaveURL(/verdict=inconclusive/);
  await expect(page).toHaveURL(/status=active/);
  const visible = await page.locator('[data-finding]:visible').evaluateAll((nodes) => nodes.map((node) => node.querySelector('a')?.getAttribute('href')).sort());
  expect(visible).toEqual(fixtures.filter((finding) => finding.headline_verdict === 'inconclusive' && finding.status === 'active').map((finding) => `/findings/${finding.slug}/`).sort());
  await page.goto(page.url());
  const restored = await page.locator('[data-finding]:visible').evaluateAll((nodes) => nodes.map((node) => node.querySelector('a')?.getAttribute('href')).sort());
  expect(restored).toEqual(visible);
});

test('search UI finds question text and run IDs, narrows by verdict, and returns a status-only tombstone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Search', exact: true }).click();
  const query = page.locator('[data-pagefind-query]');
  const results = page.locator('[data-pagefind-results]');
  await expect(query).toBeVisible();

  await query.fill('In a simulation, did more outreach change shelter referrals?');
  await expect(results.locator('a[href="/findings/fixture-inconclusive/"]')).toBeVisible();
  await query.fill('synthetic-fixture-supports-run-001');
  await expect(results.locator('a[href="/findings/fixture-supports/"]')).toBeVisible();

  const verdict = page.locator('[data-pagefind-control="verdict"]');
  await expect(verdict.locator('option[value="supports_claim"]')).toHaveCount(1);
  await query.fill('synthetic');
  await expect(results.locator('a').first()).toBeVisible();
  await verdict.selectOption('supports_claim');
  await expect(results.locator('a')).toHaveCount(1);
  await expect(results.locator('a')).toHaveAttribute('href', '/findings/fixture-supports/');

  const status = page.locator('[data-pagefind-control="status"]');
  await verdict.selectOption('');
  await query.fill('');
  await status.selectOption('retracted');
  await expect(results.locator('a')).toHaveCount(1);
  await expect(results.locator('a')).toHaveAttribute('href', '/findings/fixture-retracted/');
  await expect(results).toContainText('Retracted');
  await expect(results).not.toContainText(/run-001|manifest|lock|source evidence|DOI|bundle/i);
  await results.locator('a').click();

  const body = await page.locator('body').innerText();
  expect(body).toContain('Retracted');
  expect(body).not.toMatch(/synthetic-fixture-retracted-run-001|manifest digest|lock status|source evidence|DOI|bundle/i);
  const links = await page.locator('a').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href') ?? ''));
  expect(links.some((href) => /\/(figures|data)\//.test(href))).toBeFalsy();
  expect(links.some((href) => /provenance\.json|\.csv|\.svg|bundle|doi/i.test(href))).toBeFalsy();
});

test('search excludes home, index, and static browse routes', async ({ page }) => {
  const routes = [
    '/',
    '/findings/',
    ...['supports_claim', 'partly_supports_claim', 'no_meaningful_effect', 'contradicts_claim', 'inconclusive', 'mixed']
      .map((verdict) => `/findings/verdict/${verdict}/`),
    ...['active', 'superseded', 'retracted'].map((status) => `/findings/status/${status}/`),
  ];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator('meta[name="pagefind:exclude"]')).toHaveCount(1);
  }
  await page.goto('/');
  await page.getByRole('link', { name: 'Search', exact: true }).click();
  const query = page.locator('[data-pagefind-query]');
  const results = page.locator('[data-pagefind-results]');
  await query.fill('Browse by lifecycle');
  await expect(page.locator('[data-pagefind-status]')).toContainText('No matching pages');
  await expect(results.locator('a')).toHaveCount(0);
});

test('axe reports no serious or critical violations on public pages and every fixture type', async ({ page }) => {
  test.setTimeout(60_000);
  const routes = ['/', '/findings/', '/how-to-read/', '/glossary/', ...fixtures.map((finding) => `/findings/${finding.slug}/`)];
  for (const route of routes) {
    await page.goto(route);
    const results = await new AxeBuilder({ page }).analyze();
    const violations = results.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact));
    expect(violations, `${route}: ${JSON.stringify(violations.map(({ id, impact, description }) => ({ id, impact, description })))}`).toEqual([]);
  }
});

test('fixture directory and publication index contain exactly the 11 committed packages', async () => {
  const packages = await readdir(resolve(projectRoot, 'fixtures/findings'), { withFileTypes: true });
  expect(packages.filter((entry) => entry.isDirectory()).length).toBe(11);
  expect(fixtures).toHaveLength(11);
  expect(fixtures.some((finding) => finding.slug === 'fixture-retracted' && finding.headline_verdict === null)).toBeTruthy();
});
