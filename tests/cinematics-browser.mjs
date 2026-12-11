import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/';
await mkdir(new URL('../.qa/', import.meta.url), { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const watch = p => {
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
};
// Deterministic speech events test UI integration, not acoustic quality.
const speechMock = () => {
  if (!localStorage.getItem('dr-karate-voices-v1')) localStorage.setItem('dr-karate-voices-v1', JSON.stringify({ version: 1, mode: 'system' }));
  window.voiceCalls = []; window.voiceCancels = 0;
  const synth = new EventTarget();
  synth.getVoices = () => [{ name: 'Pavel', voiceURI: 'pavel', lang: 'ru-RU', localService: true },
    { name: 'Irina', voiceURI: 'irina', lang: 'ru-RU', localService: true }];
  synth.cancel = () => { window.voiceCancels++; };
  synth.speak = u => { window.voiceCalls.push({ text: u.text, name: u.voice.name, pitch: u.pitch, rate: u.rate, volume: u.volume }); u.onstart?.(); };
  Object.defineProperty(window, 'speechSynthesis', { value: synth });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(text) { this.text = text; } } });
};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } }); watch(page);
  await page.addInitScript(speechMock); await page.goto(url); await page.click('#pinball-start');
  assert.equal(await page.locator('#story').getAttribute('data-theme'), 'pinball');
  assert.equal(await page.locator('.pinball-layout').isVisible(), false);
  assert.equal(await page.evaluate(() => voiceCalls.length), 0);
  await page.click('.story-voice');
  assert.equal(await page.evaluate(() => voiceCalls.at(-1).name), 'Pavel');
  const calls = await page.evaluate(() => voiceCalls.length);
  await page.click('.story-next'); // Reveal text without restarting speech.
  assert.equal(await page.evaluate(() => voiceCalls.length), calls);
  await page.click('.story-next');
  assert.equal(await page.locator('#story-name').textContent(), 'Мэйбл');
  assert.equal(await page.evaluate(() => voiceCalls.at(-1).name), 'Irina');
  await page.click('.story-voice-settings summary');
  await page.selectOption('[data-voice="mabel"]', 'pavel');
  assert.equal(await page.evaluate(() => voiceCalls.at(-1).name), 'Pavel');
  await page.locator('.story-volume').fill('0.4'); await page.click('.story-repeat');
  assert.equal(await page.evaluate(() => voiceCalls.at(-1).volume), .4);
  assert.equal(await page.locator('#story-count').textContent(), '2 / 4', 'voice controls never advance the story');
  await page.click('.story-voice-settings summary');
  await page.click('.story-next'); await page.click('.story-next');
  assert.equal(await page.locator('#story').getAttribute('data-cue'), 'pull');
  await page.waitForTimeout(900); await page.locator('#story').screenshot({ path: '.qa/pinball-story.png' });
  assert.match(await page.locator('.story-actor').first().getAttribute('style'), /scale/);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await page.locator('#story').evaluate(el => el.classList.contains('voice-speaking')), false);
  await page.click('.story-repeat'); assert.equal(await page.locator('#story').evaluate(el => el.classList.contains('voice-speaking')), true);
  const cancels = await page.evaluate(() => voiceCancels);
  await page.click('.story-skip'); assert.ok(await page.evaluate(() => voiceCancels) > cancels);
  assert.equal(await page.locator('.pinball-layout').isVisible(), true);
  assert.equal(await page.locator('#pinball').evaluate(el => el.inert), false);
  await page.click('#pinball .mode-back'); await page.click('#dungeon-start'); await page.click('[data-dungeon-hero="mabel"]');
  assert.equal(await page.locator('#story').getAttribute('data-theme'), 'dungeon');
  await page.click('.story-skip'); await page.click('[data-dungeon-action="gate"]');
  await page.locator('#story').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#story').getAttribute('data-cue'), 'summon');
  await page.waitForTimeout(500); await page.locator('#story').screenshot({ path: '.qa/dungeon-summon.png' });
  const saved = await page.evaluate(() => localStorage.getItem('dr-karate-dungeon-v1'));
  await page.click('.story-map'); await page.click('#dungeon-start');
  assert.equal(await page.locator('#story').isVisible(), false, 'resuming a saved room does not replay its arrival');
  assert.equal(await page.evaluate(() => localStorage.getItem('dr-karate-dungeon-v1')), saved);
  await page.reload(); await page.click('#pinball-start');
  assert.equal(await page.locator('.story-voice').getAttribute('aria-pressed'), 'true');
  await page.click('.story-voice-settings summary'); assert.equal(await page.locator('[data-voice="mabel"]').inputValue(), 'pavel');
  await page.click('.story-map');
  await page.evaluate(() => localStorage.setItem('dr-karate-campaign-v1', JSON.stringify({ version: 1, hero: 'rumble', bestPages: [3, 3, 3] })));
  await page.reload(); await page.click('#campaign-start'); await page.click('#play-level');
  await page.click('.series-return');
  assert.equal(await page.locator('#story').getAttribute('data-theme'), 'arcade');
  await page.locator('#story').screenshot({ path: '.qa/dojo-animated.png' });
  await page.click('.story-map');

  const mobile = await browser.newPage({ ...devices['iPhone 13'], reducedMotion: 'reduce' }); watch(mobile);
  await mobile.addInitScript(speechMock); await mobile.goto(url); await mobile.click('#pinball-start');
  await mobile.click('.story-next'); await mobile.click('.story-next');
  assert.equal(await mobile.locator('#story').getAttribute('data-cue'), 'pull');
  assert.equal(await mobile.locator('.story-actor').first().evaluate(el => el.style.transform), '');
  await mobile.click('.story-voice-settings summary');
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.locator('#story').screenshot({ path: '.qa/voices-mobile.png' });
  await mobile.click('.story-map'); assert.equal(await mobile.locator('#menu').isVisible(), true);

  const noVoice = await browser.newPage(); watch(noVoice);
  await noVoice.addInitScript(() => {
    localStorage.setItem('dr-karate-voices-v1', JSON.stringify({ version: 1, mode: 'system' }));
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, addEventListener() {} } });
  });
  await noVoice.goto(url); await noVoice.click('#pinball-start');
  assert.match(await noVoice.locator('.story-voice-status').textContent(), /Русский голос не найден/);
  await noVoice.click('.story-voice'); await noVoice.click('.story-skip');
  assert.equal(await noVoice.locator('.pinball-launch').isEnabled(), true);
  assert.deepEqual(errors, []);
  console.log('Cinematic QA passed: pinball transition, dungeon summons, dojo, voices, cancellation, preferences, missing voice, mobile and reduced motion. Speech audio quality was not tested.');
} finally { await browser.close(); }
