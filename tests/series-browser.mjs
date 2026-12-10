import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/';
const fixture = await readFile(process.env.CUTSCENE_TEST_VIDEO || new URL('../.qa/series-fixture.webm', import.meta.url));
await mkdir(new URL('../.qa/', import.meta.url), { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const watch = p => {
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', r => { if (r.method() === 'POST') errors.push(`Unexpected upload: ${r.url()}`); });
};
const choose = async p => {
  await p.locator('.series-file').setInputFiles({ name: 'test-scene.webm', mimeType: 'video/webm', buffer: fixture });
  await p.waitForFunction(() => !document.querySelector('.series-play').disabled);
};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 }, reducedMotion: 'reduce' }); watch(page);
  await page.goto(url); await page.click('#pinball-start'); await page.click('.story-series');
  assert.match(await page.locator('.series-status').textContent(), /ещё не добавлено/);
  assert.equal(await page.locator('.series-play').isDisabled(), true);
  assert.equal(await page.locator('.story-audio').isVisible(), false);
  await choose(page);
  assert.ok(await page.locator('.series-video').evaluate(v => v.src.startsWith('blob:') && !v.muted && v.volume === 1));
  await page.fill('.series-from', '3'); await page.fill('.series-to', '1'); await page.click('.series-apply');
  assert.match(await page.locator('.series-status').textContent(), /раньше конца/);
  await page.fill('.series-from', '0.2'); await page.fill('.series-to', '1.4'); await page.click('.series-apply');
  assert.ok(await page.locator('.series-video').evaluate(v => Math.abs(v.currentTime - .2) < .1));
  await page.click('.series-play');
  await page.waitForFunction(() => !document.querySelector('.series-video').paused);
  assert.equal(await page.locator('#pinball').evaluate(el => el.inert), true);
  await page.locator('#story').screenshot({ path: '.qa/series-player-desktop.png' });
  await page.locator('#story').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.pinball-launch').isEnabled(), true);
  assert.equal(await page.locator('.series-video').getAttribute('src'), null, 'closing stops and detaches the video');

  await page.click('#pinball .mode-back'); await page.click('#dungeon-start'); await page.click('[data-dungeon-hero="dipper"]');
  await page.click('.story-series'); await choose(page);
  await page.fill('.series-from', '0'); await page.fill('.series-to', '3.5'); await page.click('.series-play');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await page.locator('.series-video').evaluate(v => v.paused), true);
  await page.click('.series-return'); assert.equal(await page.locator('.story-card').isVisible(), true);
  await page.click('.story-map'); await page.click('#dungeon-start');
  assert.equal(await page.locator('#story').isVisible(), false);
  // The local file remains available for this page, but never becomes a server URL.
  await page.click('#dungeon .mode-back'); await page.click('#pinball-start'); await page.click('#pinball .mode-back');
  await page.evaluate(() => localStorage.removeItem('dr-karate-dungeon-v1'));
  await page.reload(); await page.click('#pinball-start'); await page.click('.story-series');
  assert.equal(await page.locator('.series-video').isVisible(), false, 'reload asks for the file again');
  await page.locator('.series-file').setInputFiles({ name: 'broken.webm', mimeType: 'video/webm', buffer: Buffer.from('invalid video') });
  await page.waitForFunction(() => document.querySelector('.series-status').textContent.includes('не смог открыть'));
  await page.click('.series-skip'); assert.equal(await page.locator('.pinball-launch').isEnabled(), true);

  const mobile = await browser.newPage({ ...devices['iPhone 13'], reducedMotion: 'reduce' }); watch(mobile);
  await mobile.goto(url); await mobile.click('#dungeon-start'); await mobile.click('[data-dungeon-hero="mabel"]');
  await mobile.click('.story-series'); await choose(mobile);
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.locator('#story').screenshot({ path: '.qa/series-player-mobile.png' });
  await mobile.click('.series-skip'); assert.equal(await mobile.locator('[data-dungeon-action="gate"]').isEnabled(), true);
  assert.deepEqual(errors, []);
  console.log('Series player QA passed: local video and audio, trimming, automatic continuation, skip, pause, invalid files, no upload and mobile. Fixture is synthetic; no episode footage was tested.');
} finally { await browser.close(); }
