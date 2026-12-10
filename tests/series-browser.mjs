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

  // Play the bundled episode excerpt through the real browser decoders.
  // Progress is only seeded inside this isolated test context to reach the dojo.
  await page.bringToFront();
  await page.evaluate(() => localStorage.setItem('dr-karate-campaign-v1', JSON.stringify({ version: 1, hero: 'dipper', bestPages: [3, 3, 3] })));
  await page.reload(); await page.click('#campaign-start'); await page.click('#play-level');
  await page.waitForFunction(() => !document.querySelector('.series-play').disabled);
  assert.equal(await page.locator('.series-settings').getAttribute('open'), null);
  assert.equal(await page.locator('.story-audio').isVisible(), false);
  const media = await page.locator('.series-video').evaluate(v => ({ src: v.src, duration: v.duration, poster: v.poster }));
  assert.ok(media.src.endsWith('/assets/cutscenes/fighters-ru.mp4'));
  assert.ok(media.poster.endsWith('/assets/cutscenes/fighters-ru.jpg'));
  assert.ok(media.duration > 23 && media.duration < 24);
  await page.click('.series-play');
  await page.waitForFunction(() => { const v = document.querySelector('.series-video'); return v.currentTime > 1 && v.webkitAudioDecodedByteCount > 0; });
  assert.equal(await page.locator('.series-video').evaluate(v => v.muted), false);
  assert.equal(await page.locator('#screen').evaluate(el => el.inert), true);
  await page.locator('#story').screenshot({ path: '.qa/dojo-video-desktop.png' });
  await page.locator('#story').waitFor({ state: 'hidden', timeout: 35000 });
  assert.equal(await page.locator('.series-video').getAttribute('src'), null);
  assert.equal(await page.locator('#screen').evaluate(el => el.inert), false);

  await mobile.bringToFront();
  await mobile.evaluate(() => localStorage.setItem('dr-karate-campaign-v1', JSON.stringify({ version: 1, hero: 'mabel', bestPages: [3, 3, 3] })));
  await mobile.reload(); await mobile.click('#campaign-start'); await mobile.click('#play-level');
  await mobile.waitForFunction(() => !document.querySelector('.series-play').disabled);
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await mobile.locator('.series-video').evaluate(v => v.playsInline), true);
  await mobile.locator('#story').screenshot({ path: '.qa/dojo-video-mobile.png' });
  await mobile.click('.series-skip'); assert.equal(await mobile.locator('#story').isVisible(), false);

  const offline = await browser.newPage(); watch(offline);
  await offline.route('**/assets/cutscenes/fighters-ru.mp4', route => route.abort());
  await offline.goto(url);
  await offline.evaluate(() => localStorage.setItem('dr-karate-campaign-v1', JSON.stringify({ version: 1, hero: 'rumble', bestPages: [3, 3, 3] })));
  await offline.reload(); await offline.click('#campaign-start'); await offline.click('#play-level');
  await offline.waitForFunction(() => document.querySelector('.series-status').textContent.includes('не смог открыть'));
  await offline.click('.series-return'); assert.equal(await offline.locator('.story-card').isVisible(), true);
  await offline.click('.story-skip'); assert.equal(await offline.locator('#story').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('Series player QA passed: bundled episode playback and audio decoding, natural ending, mobile, missing media fallback, local files, trimming, pause and skip. Voice identity was not assessed automatically.');
} finally { await browser.close(); }
