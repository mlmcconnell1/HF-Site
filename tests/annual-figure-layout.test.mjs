import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { renderPublicationMarkdown } from '../src/lib/markdown.ts';

test('annual inline figure stays readable and locally scrollable at phone and desktop widths', async t => {
  const slug = 'synthetic-annual-figure';
  const figurePath = 'figures/annual-shelter-comparisons.svg';
  const csvPath = 'data/annual-shelter-comparisons.csv';
  const alt = 'Synthetic annual comparison figure with three estimates and uncertainty intervals.';
  const markdown = [
    '# Synthetic annual comparison',
    '',
    "## What this doesn't mean",
    'Synthetic example only.',
    '',
    '## How sure are we?',
    'The values and uncertainty shown are synthetic.',
    '',
    '## For researchers',
    '',
    `![${alt}](${figurePath})`,
  ].join('\n');
  const rendered = await renderPublicationMarkdown(markdown, {
    slug,
    internalTargetExists: () => true,
    artifacts: [{ path: figurePath, csvPath, findingId: slug }],
    declaredDataPaths: [csvPath],
    citedFindingIds: [slug],
    figurePresentation: () => ({ title: 'Synthetic annual comparison', description: alt }),
  });
  const css = await readFile(new URL('../src/styles/site.css', import.meta.url), 'utf8');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route(`http://synthetic.test/findings/${slug}/${figurePath}`, route => route.fulfill({
    status: 200,
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 351"><text x="18" y="80" font-size="16">Synthetic comparison</text></svg>',
  }));
  await page.setContent(`<base href="http://synthetic.test/"><style>${css}</style><main class="finding-article">${rendered.researchHtml}</main>`);

  const region = page.locator('.figure-frame__content');
  const image = region.locator('img');
  await assertFigure(region, image, slug, csvPath, alt);
  await image.evaluate(el => el.decode());
  for (const width of [320, 390, 640, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `page overflow at ${width}px`);
    const metrics = await region.evaluate(el => ({
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      overflowX: getComputedStyle(el).overflowX,
    }));
    assert.ok(metrics.clientWidth >= 240, 'all row labels should fit before scrolling');
    if (width < 680) {
      assert.equal(metrics.overflowX, 'auto');
      assert.ok(await page.locator('.figure-scroll-hint').isVisible());
      assert.ok(metrics.scrollWidth > metrics.clientWidth, `figure should scroll locally at ${width}px`);
      await region.evaluate(el => { el.scrollLeft = 0; });
      await page.locator('.figure-download a').focus();
      await page.keyboard.press('Shift+Tab');
      assert.equal(await region.evaluate(el => el === document.activeElement), true);
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.querySelector('.figure-frame__content').scrollLeft > 0);
      assert.equal(await region.evaluate(el => getComputedStyle(el).outlineStyle), 'solid', 'keyboard focus needs a visible outline');
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('.figure-download a').evaluate(el => el === document.activeElement), true, 'Tab should move from the region to the CSV link');
    } else {
      assert.ok(metrics.scrollWidth <= metrics.clientWidth, 'figure should fit on desktop');
      assert.equal(await page.locator('.figure-scroll-hint').isVisible(), false, 'scroll hint should be hidden on desktop');
    }
    assert.ok((await image.boundingBox()).width >= 680, `image must retain a 680px reading width at ${width}px`);
  }
  await page.setViewportSize({ width: 640, height: 844 });
  await page.emulateMedia({ media: 'print' });
  assert.ok(await region.evaluate(el => el.scrollWidth === el.clientWidth), 'print should fit the whole graph');
});

async function assertFigure(region, image, slug, csvPath, alt) {
  assert.equal(await region.getAttribute('role'), 'region');
  assert.equal(await region.getAttribute('tabindex'), '0');
  assert.ok((await region.getAttribute('aria-label'))?.trim(), 'figure region needs an accessible label');
  assert.equal(await image.getAttribute('alt'), alt);
  assert.equal(await region.locator('..').locator('.figure-download a').getAttribute('href'), `/findings/${slug}/${csvPath}`);
  assert.match(await region.locator('..').innerText(), /scroll|swipe/i, 'visible instructions should explain horizontal scrolling');
}
