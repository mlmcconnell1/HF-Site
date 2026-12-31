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

test('reader summaries preserve the published range and respect an editorial omission', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  const range = 'The simulation leaves both directions open. The 95% interval runs from a decrease of 0.29 to an increase of 0.19 synthetic units.';
  const href = '/findings/fixture-inconclusive/';
  const omitted = '/findings/fixture-inconclusive-no-refs/';
  await page.goto('/');
  await expect(page.locator(`a[href="${href}"] .answer p`).first()).toHaveText(range);
  const card = page.locator(`article a[href="${omitted}"]`);
  await expect(card).toBeVisible();
  await expect(card.locator('.answer')).toHaveCount(0);
  await expect(card).toContainText('Synthetic example regions');
  await page.goto('/topics/shelter-and-temporary-housing/');
  await expect(page.locator(`article:has(a[href="${href}"]) .answer p`)).toHaveText(range);
  await page.goto(href);
  await expect(page.locator('h1 + .finding-bottom-line .finding-headline')).toHaveText(range);
  await expect(page.locator('.finding-headline')).toHaveCount(1);
  await page.getByRole('link', { name: 'Jump to evidence files and research details' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#research-details')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#artifacts-title')).toBeVisible();
  expect(await page.locator('.finding-bottom-line').evaluate(panel =>
    Boolean(panel.compareDocumentPosition(document.querySelector('main figure')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await page.goto(omitted);
  await expect(page.locator('.finding-bottom-line')).toHaveCount(0);
  await expect(page.locator('.finding-headline')).toHaveText('The synthetic data cannot settle this example.');
  await expect(page.locator('.finding-verdict')).toBeVisible();
  await expect(page.locator('main')).toContainText('Synthetic fixture for site preview only');
  await expect(page.locator('main figure').first()).toBeVisible();
  await page.goto('/findings/fixture-superseded/');
  await expect(page.locator('.notice--caution ~ .finding-bottom-line')).toBeVisible();
  await page.goto('/findings/fixture-retracted/');
  await expect(page.locator('.finding-bottom-line, .finding-headline, main figure')).toHaveCount(0);
  await page.close();
});

test('press readers can select a qualified, dated result and inspect paired downloads without scripts', async ({ browser, request }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  await page.goto('/');
  await page.locator('main a[href="/press/"]').click();
  const links = page.locator('main a[href$="/#press"]');
  const expected = fixtures.filter(f => f.status === 'active').map(f => `/findings/${f.slug}/#press`).sort();
  expect((await links.evaluateAll(nodes => nodes.map(a => a.getAttribute('href')))).sort()).toEqual(expected);
  await page.locator('main a[href="/findings/fixture-verdict-change/#press"]').click();
  const excerpt = page.locator('.press-excerpt');
  const selected = await excerpt.evaluate(el => {
    const selection = window.getSelection();
    selection.selectAllChildren(el);
    return selection.toString();
  });
  for (const part of ['Synthetic fixture', 'The latest synthetic release supports the example claim.',
    'not a result about real communities', 'Synthetic example regions', 'association', 'caus',
    'A later synthetic release changed the example verdict.', 'November 29, 2026',
    'synthetic-fixture-verdict-change-run-001', '8bc91dc63001c2d1', '/findings/fixture-verdict-change/']) {
    expect(selected).toContain(part);
  }
  expect(selected).not.toMatch(/localhost|127\.0\.0\.1|run-001-prior/);
  await expect(page.locator('[data-copy-citation-target]')).toHaveCount(0);
  await page.goto('/findings/fixture-supports/#press');
  const assets = page.locator('.press-assets');
  await expect(assets).toContainText(/republish|republication/i);
  await expect(assets.locator('a[href^="#dataset-credit"]').first()).toBeVisible();
  for (const ext of ['svg', 'csv']) {
    const file = assets.locator(`a[download][href$=".${ext}"]`);
    await expect(file).toHaveCount(1);
    const href = await file.getAttribute('href');
    expect(href).toBe(await page.locator(ext === 'svg' ? 'figure img' : 'figure a').first().getAttribute(ext === 'svg' ? 'src' : 'href'));
    expect((await request.get(href)).status()).toBe(200);
  }
  await page.locator('#press a[href="/about/#contact-title"]').click();
  await expect(page.locator('#contact-title')).toBeVisible();
  await expect(page.locator('main a[href^="https://github.com/mlmcconnell1/HF-Site/issues/new"]')).toHaveCount(1);
  await page.goto('/findings/fixture-inconclusive-no-refs/#press');
  await expect(page.locator('.press-excerpt')).toHaveCount(0);
  await expect(page.locator('#citation-text')).toContainText('Preview only');
  for (const status of ['superseded', 'retracted']) {
    await page.goto(`/findings/fixture-${status}/#press`);
    await expect(page.locator('.notice--caution')).toBeVisible();
    await expect(page.locator('.press-excerpt, .press-assets, a[download]')).toHaveCount(0);
  }
  await page.close();
});

test('fixture preview keeps the shared masthead consistent and fits desktop and mobile widths', async ({ page }) => {
  const routes = [
    '/',
    '/findings/',
    '/how-to-read/',
    '/press/',
    '/findings/fixture-supports/',
    '/findings/fixture-retracted/',
  ];

  for (const width of [1366, 360]) {
    await page.setViewportSize({ width, height: 900 });
    let reference;
    for (const route of routes) {
      await page.goto(route);
      const notice = page.getByRole('complementary', { name: 'Preview content notice' });
      await expect(notice).toContainText('Fixture findings are synthetic development and test content.');
      await expect(notice).toBeVisible();
      await expect(page.locator('.site-header')).toBeVisible();
      const active = page.locator('.primary-nav [aria-current="page"]');
      if (route === '/' || route === '/press/') await expect(active).toHaveCount(0);
      else await expect(active).toHaveAttribute('href', route.startsWith('/findings/') ? '/findings/' : route);

      const masthead = await page.locator('.site-header').evaluate((header) => {
        const style = (element, properties) => {
          const computed = getComputedStyle(element);
          return Object.fromEntries(properties.map((property) => [property, computed[property]]));
        };
        const seal = header.querySelector('.wordmark__seal');
        const text = header.querySelector('.wordmark__text');
        const nav = header.querySelector('.primary-nav');
        const navLink = nav.querySelector('a');
        return {
          headerBackground: getComputedStyle(header).backgroundColor,
          seal: style(seal, ['borderRadius', 'clipPath']),
          wordmarkText: style(text, ['fontFamily', 'fontSize', 'fontWeight']),
          navLinkTypography: style(navLink, ['fontFamily', 'fontSize', 'fontWeight']),
        };
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(width);

      if (reference) expect(masthead, `${route} at ${width}px`).toEqual(reference);
      else reference = masthead;
    }
  }

  await page.setViewportSize({ width: 800, height: 900 });
  const lines = await page.locator('.site-footer p').evaluate(element =>
    element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight));
  expect(lines).toBeLessThanOrEqual(2.1);
});

test('dataset credits appear once, with attribution and distinct terms links across findings', async ({ page }) => {
  const credit = 'Example Research Group. Synthetic observations, 2026 edition.';
  for (const path of ['/findings/fixture-supports/', '/findings/fixture-mixed/', '/sources/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Dataset credits', exact: true })).toHaveCount(1);
    await expect(page.getByText(credit, { exact: true })).toHaveCount(1);
    const section = page.locator('.dataset-credits, .credit-index');
    await expect(section).toContainText('Values grouped for illustration.');
    await expect(section.locator('a[href="https://example.org/synthetic-observations"]')).toHaveCount(1);
    await expect(section.locator('a[href="https://example.org/synthetic-source-terms"]')).toHaveCount(1);
  }
  for (const slug of ['fixture-mixed', 'fixture-supports']) {
    await expect(page.locator(`.credit-index a[href="/findings/${slug}/"]`)).toHaveCount(1);
  }
});

test('homepage cards show only current studies and keep updates separate', async ({ browser }) => {
  const page = await browser.newPage({javaScriptEnabled:false});
  await page.goto('/');
  const cards = page.locator('main article');
  await expect(cards).toHaveCount(6);
  const hrefs = await cards.locator('a[href^="/findings/"]').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')));
  expect(new Set(hrefs).size).toBe(6);
  for (const href of hrefs) {
    expect(fixtures.find(f => href === '/findings/' + f.slug + '/')?.status).toBe('active');
  }
  await expect(cards.locator('h2 + svg + .answer h3')).toHaveCount(5);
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

test('topic, related questions, review scopes and note navigation work without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  const checkWidth = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.goto('/');
  const topic = page.locator('article a[href="/topics/shelter-and-temporary-housing/"]').first();
  await expect(topic).toBeVisible();
  await checkWidth();
  await expect(page.locator('a a')).toHaveCount(0);
  await topic.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('Shelter and temporary housing');
  await checkWidth();
  const links = page.locator('main a[href^="/findings/fixture-"]');
  await expect(links).toHaveCount(3);
  await page.locator('main a[href="/findings/fixture-inconclusive/"]').click();
  const related = page.getByRole('region', { name: 'Related questions' });
  await expect(related.locator('h3 a')).toHaveCount(2);
  await checkWidth();
  await related.locator('a[href="/findings/fixture-verdict-change/"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('h1')).toContainText('faster referrals');
  const scopes = page.locator('.independent-review details');
  await expect(scopes).toHaveCount(2);
  await scopes.last().locator('summary').click();
  const text = await scopes.last().locator('textarea').inputValue();
  expect(text).toContain('/findings/fixture-inconclusive/evidence.json');
  expect(text).toContain('synthetic-fixture-verdict-change-run-001');
  await page.getByRole('link', { name: 'How we tested this finding' }).click();
  await expect(page).toHaveURL(/\/backing-notes\/fixture-verdict-change\/$/);
  await expect(page.locator('main table').first()).toBeVisible();
  await expect(page.locator('main img').first()).toBeVisible();
  await expect(page.locator('main')).toContainText('referral-model');
  await checkWidth();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('main table').first()).toBeVisible();
  await page.goto('/findings/fixture-retracted/');
  await expect(page.locator('.independent-review, .related-questions, a[href^="/backing-notes/"]')).toHaveCount(0);
  await page.close();
});

test('anonymous evidence endpoints agree with HTML and omit withdrawn files', async ({ request }) => {
  const index = await request.get('/evidence.json');
  expect(index.ok()).toBeTruthy();
  const portfolio = await index.json();
  expect(portfolio.records.map(record => record.slug).sort()).toEqual(fixtures.map(item => item.slug).sort());
  for (const item of fixtures) {
    const url = `/findings/${item.slug}/`;
    const response = await request.get(url + 'evidence.json');
    expect(response.ok()).toBeTruthy();
    const doc = await response.json();
    expect(doc).toEqual(portfolio.records.find(record => record.slug === item.slug));
    expect(doc.slug).toBe(item.slug);
    expect(doc.status).toBe(item.status);
    expect(doc.question).toBe(item.question);
    const html = await (await request.get(url)).text();
    expect(html).toContain(`href="${url}evidence.json"`);
    if (item.status === 'retracted') {
      expect(doc.evidence).toBeNull();
      expect(JSON.stringify(doc)).not.toMatch(/\.csv|\.svg|run-001|synthetic-bundles/);
    }
  }
  const note = portfolio.records.find(record => record.slug === 'fixture-verdict-change').backing_notes[0];
  expect(note.url).toBe('/backing-notes/fixture-verdict-change/');
  expect(note.revision).toBe(2);
  const path = '/findings/fixture-verdict-change/backing-notes/referral-timing/';
  for (const name of ['r2.json', 'r2.md']) expect((await request.get(path + name)).status()).toBe(404);
  for (const name of ['estimate.csv', 'interval.svg']) expect((await request.get(path + 'assets/' + name)).status()).toBe(200);
});

test('investigation questions link to their revisions and evidence without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  const finding = '/findings/fixture-mixed/';
  const evidence = await (await page.request.get(finding + 'evidence.json')).json();
  expect(evidence.backing_notes).toHaveLength(3);
  for (const { url, revision, note_id } of evidence.backing_notes) {
    await page.goto(finding);
    const link = page.locator(`#investigation-questions a[href="${url}"]`);
    const question = (await link.innerText()).trim();
    expect(question).toMatch(/\?$/);
    expect(question).not.toContain(note_id);
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(url);
    const section = page.locator('.backing-note:target');
    await expect(section.getByRole('heading', { level: 2 })).toHaveText(question);
    await expect(section).toContainText(new RegExp(`revision ${revision}`, 'i'));
    await expect(section.locator('.editorial-copy p').first()).toBeVisible();
    const contents = page.getByRole('navigation', { name: 'Backing note contents' });
    await expect(contents.locator(`a[href="#note-${note_id}-${revision}"]`)).toContainText(question);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  const brief = page.locator('.backing-note:target');
  await expect(brief).toContainText(/turnstiles/i);
  await expect(brief).not.toContainText(/Replay inputs|Software|Pinned result rows|Verified attachments/);
  await brief.getByRole('link', { name: 'Back to contents' }).click();
  await expect(page.locator('#backing-notes-contents:target')).toBeVisible();
  await page.locator('#backing-notes-contents li a').first().click();
  await page.locator('.backing-note:target .shared-reference a').click();
  await expect(page).toHaveURL(evidence.backing_notes[1].url);
  const ids = await page.locator('[id]').evaluateAll(elements => elements.map(el => el.id));
  expect(new Set(ids).size).toEqual(ids.length);
  await expect(page.locator('main a[href="' + finding + 'evidence.json"]')).toBeVisible();
  const csv = page.locator('.editorial-copy a[href$=".csv"]').first();
  const response = await page.request.get(await csv.getAttribute('href'));
  expect(response.ok()).toBeTruthy();
  expect(await response.text()).toContain('synthetic_measure');
  await page.locator('.backing-note:target').getByRole('link', { name: 'Return to the finding' }).click();
  await expect(page).toHaveURL(finding);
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

  await query.fill('turnstiles');
  await expect(results.locator('a[href="/backing-notes/fixture-mixed/"]')).toBeVisible();
  await query.fill('referral-model');
  await expect(results.locator('a[href="/backing-notes/fixture-verdict-change/"]')).toBeVisible();
  await query.fill('In a simulation, did more outreach change shelter referrals?');
  await expect(results.locator('a[href="/findings/fixture-inconclusive/"]')).toBeVisible();
  await query.fill('synthetic-fixture-supports-run-001');
  await expect(results.locator('a[href="/findings/fixture-supports/"]')).toBeVisible();

  const verdict = page.locator('[data-pagefind-control="verdict"]');
  await expect(verdict.locator('option[value="supports_claim"]')).toHaveCount(1);
  await query.fill('synthetic');
  // Wait for the broader query to replace the single run-ID match.
  await expect(results.locator('a[href="/findings/fixture-inconclusive/"]')).toBeVisible();
  await verdict.selectOption('supports_claim');
  const supported = fixtures.filter(f => f.headline_verdict === 'supports_claim').map(f => `/findings/${f.slug}/`).sort();
  await expect.poll(() => results.locator('a').evaluateAll(nodes => nodes.map(a => a.getAttribute('href')).sort())).toEqual(supported);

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
  const routes = ['/', '/press/', '/findings/', '/how-to-read/', '/glossary/', '/topics/shelter-and-temporary-housing/', '/backing-notes/fixture-verdict-change/', '/backing-notes/fixture-mixed/', ...fixtures.map((finding) => `/findings/${finding.slug}/`)];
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
