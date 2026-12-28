import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { pages, reviewPages, serve } from '../concepts/review.mjs';
import { studies } from '../concepts/studies.mjs';

test('matched review keeps evidence keyboard accessible on all three original designs', async t => {
  const directory = process.env.FINDINGS_DIR || resolve('.astro/design-input');
  const original = await studies(directory, null);
  assert.equal(original.length, 3);
  const output = await reviewPages(directory, ['--matched']);
  assert.deepEqual(output, pages(original));
  const server = serve(output).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ javaScriptEnabled: false });
  for (const width of [360, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    for (const design of ['a', 'b', 'c']) {
      for (const study of original) {
        const path = '/' + design + '/' + study.id + '/';
        await page.goto('http://127.0.0.1:' + server.address().port + path);
        const summary = page.locator('#evidence summary');
        const focused = () => summary.evaluate(el => el === document.activeElement);
        for (let i = 0; i < 30 && !await focused(); i++) await page.keyboard.press('Tab');
        assert.ok(await focused(), width + ' ' + path);
        await page.keyboard.press('Enter');
        const evidence = await page.locator('#evidence').innerText();
        for (const value of [study.question, study.summary, study.run, study.manifest, study.date]) {
          assert.ok(evidence.includes(value), width + ' ' + path + ' missing ' + value);
        }
      }
    }
  }
});

test('local concept review serves matched views and the reader glossary', async t => {
  const stories = await studies(process.env.FINDINGS_DIR || resolve('.astro/design-input'));
  const output = pages(stories);
  const original = stories.filter(s=>!s.sheltered);
  assert.equal(output.size, 27 + stories.length - original.length);
  for (const [path, html] of output) {
    assert.doesNotMatch(html, /undefined|NaN|<script\b|https?:\/\/100\.|\.tar\.gz/);
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (path === '/d/glossary/' && link.startsWith('https://www.huduser.gov/')) continue;
      const [target, anchor] = link.split('#');
      const dest = output.get(target || path);
      assert.ok(dest, path + ' → ' + link);
      if (anchor) assert.ok(dest.includes('id="' + anchor + '"'), link);
    }
    if (path.startsWith('/compare/') || path === '/d/glossary/' || path === '/d/cards/') continue;
    const current = stories.find(s => path.endsWith('/' + s.id + '/'));
    for (const key of current?.sheltered ? ['d'] : ['a','b','c','d']) {
      assert.ok(html.includes('href="/' + key + path.substring(2) + '"'), 'missing equivalent view ' + path);
    }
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
  assert.equal((await fetch(origin)).url,origin+'/d/cards/');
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
    if (path === '/d/') {
      const grid = page.locator('.front-grid');
      assert.equal(await grid.locator('article svg').count(), original.length);
      for (const [i,s] of original.entries()) {
        const card = grid.locator('article a').nth(i);
        assert.equal(await card.getAttribute('href'), '/d/' + s.id + '/');
        assert.equal(await card.locator('h2').innerText(), s.title);
      }
      assert.equal(await page.locator('input,form').count(),0);
      await grid.locator('summary').click();
      assert.match(await grid.locator('aside').innerText(), /Sample email/);
      for (const [width,columns] of [[1366,4],[768,2],[360,1]]) {
        await page.setViewportSize({width,height:850});
        assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),columns);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      }
    }
    if (path === '/d/cards/') {
      const cards = page.locator('.study-cards article');
      assert.equal(await cards.count(), stories.length);
      assert.equal(await page.locator('.bottom-line').count(), stories.length);
      for (const width of [1366,768,360]) {
        await page.setViewportSize({width,height:900});
        const first = await cards.first().boundingBox();
        const second = await cards.nth(1).boundingBox();
        const news = await page.locator('.card-layout aside').boundingBox();
        assert.ok(Math.abs(first.width-second.width)<1, 'equal columns within browser rounding');
        if (width === 1366) {
          assert.ok(first.x < second.x && second.x < news.x && news.width < first.width);
          assert.equal(first.y,news.y);
        } else assert.ok(news.y > second.y);
        assert.equal(first.y === second.y,width !== 360);
      }
      for (const [i,s] of stories.entries()) {
        const card = cards.nth(i);
        assert.equal(await card.locator('h2 + svg + .bottom-line').count(),1);
        const summary = await card.locator('.bottom-line p').textContent();
        await card.locator('svg').click();
        assert.equal(page.url(),origin+'/d/'+s.id+'/');
        assert.equal(await page.locator('.bottom-line p').textContent(),summary);
        await page.goBack();
      }
    } else if (path === '/d/glossary/') {
      for (const id of ['coc','psh','sheltered','unsheltered']) {
        await page.locator(`#terms a[href="#${id}"]`).click();
        assert.equal(await page.locator('section:target').getAttribute('id'),id);
      }
    } else if (path.startsWith('/d/')) {
      const selected = stories.filter(s => path.endsWith('/' + s.id + '/'));
      const expected = selected.length ? selected : path==='/d/' ? original : stories;
      const line = page.locator('.bottom-line');
      assert.equal(await line.locator('h2').textContent(),'The bottom line');
      assert.equal(await page.getByText('What to ask locally').count(),0);
      if (selected.length) {
        const [s] = selected;
        assert.equal(await page.locator('h1 + .bottom-line').count(),1);
        const text = await line.textContent();
        if (s.sheltered) {
          assert.match(text,/88 more people were counted in shelter/);
          assert.match(await page.locator('.interval').innerText(),/80.09 more to 96.46 more/);
          assert.doesNotMatch(await page.locator('main').innerText(),/No clear direction|interval includes zero|line crosses zero/i);
        } else if (s.response) assert.doesNotMatch(text,/100 additional beds/);
        else assert.ok(text.includes(Math.abs(s.low)+' fewer to '+s.high+' more'));
      } else assert.match(await line.textContent(), /both studies/);
      const panels = page.locator('.bottom-line, .audiences a, .front-grid details');
      const bars = await panels.evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).borderLeftWidth));
      assert.equal(bars.length,path==='/d/'?5:4);
      assert.ok(bars.every(width=>width==='8px'));
      assert.equal(await page.locator('button, header a[href="#quote"]').count(), 0);
      await page.setViewportSize({width:360,height:780});
      for (const [label,id] of [['For the press','quote'],['For agents','agents'],['For researchers','researchers']]) {
        await page.getByRole('link',{name:new RegExp(label)}).click();
        const panel = page.locator('.resource:visible');
        assert.equal(await panel.getAttribute('id'),id);
        const items = panel.locator(id==='researchers' ? 'details' : 'blockquote');
        assert.equal(await items.count(),expected.length);
        for (const [i,s] of expected.entries()) {
          const item = items.nth(i);
          if (id==='researchers') await item.locator('summary').click();
          const text = await item.evaluate(el => {
            window.getSelection().selectAllChildren(el);
            return window.getSelection().toString();
          });
          for (const value of [s.run,s.date,s.question,id==='quote'?s.caveat:s.summary]) assert.ok(text.includes(value),value);
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),360);
      }
    } else {
      const summary = page.locator('#evidence summary');
      if (await summary.count()) await summary.click();
    }
    for (const width of [360, 768, 1366]) {
      await page.setViewportSize({width, height: 850});
      const actual = await page.evaluate(() => document.documentElement.scrollWidth);
      if (actual > width) problems.push({path,width,actual});
    }
    if (path === '/compare/') {
      assert.equal(page.frames().length, 5);
      await page.locator('iframe').first().contentFrame().locator('.trial a[href="/b/"]').click();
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
