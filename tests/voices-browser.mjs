import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/';
await mkdir(new URL('../.qa/', import.meta.url), { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const recordAudio = () => {
  window.recordings = [];
  const NativeAudio = window.Audio;
  window.Audio = function (...args) {
    const audio = new NativeAudio(...args);
    if (String(args[0]).includes('/voices/ru/')) recordings.push(audio);
    return audio;
  };
  // The packaged voice must work even on devices with no speech synthesis.
  Object.defineProperty(window, 'speechSynthesis', { value: null });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: null });
};
async function ready(page) {
  await page.waitForFunction(() => { const a = recordings.at(-1); return a && !a.paused && a.currentTime > .15 && a.readyState >= 3; });
  assert.equal(await page.locator('#story').evaluate(el => el.classList.contains('voice-speaking')), true);
}
async function advance(page) {
  const before = await page.locator('#story-count').textContent();
  await page.click('.story-next');
  if (await page.locator('#story-count').textContent() === before) await page.click('.story-next');
}
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.addInitScript(recordAudio); await page.goto(url); await page.click('#pinball-start');
  assert.equal(await page.evaluate(() => recordings.length), 0, 'recordings are opt-in');
  await page.click('.story-voice-settings summary');
  assert.equal(await page.locator('.story-voice-mode').inputValue(), 'generated');
  assert.equal(await page.locator('.story-voice-selects').isVisible(), false);
  await page.click('.story-voice'); await ready(page);
  assert.match(await page.evaluate(() => recordings.at(-1).src), /\/voices\/ru\/dipper-/);
  await page.locator('.story-volume').fill('0.4');
  assert.equal(await page.evaluate(() => recordings.at(-1).volume), .4);
  await page.click('.story-voice-settings summary');
  await advance(page); await ready(page);
  assert.match(await page.evaluate(() => recordings.at(-1).src), /\/voices\/ru\/mabel-/);
  assert.equal(await page.evaluate(() => recordings.slice(0, -1).every(a => a.paused && !a.getAttribute('src'))), true);
  await page.waitForFunction(() => recordings.at(-1).paused && !recordings.at(-1).getAttribute('src'), null, { timeout: 45000 });
  assert.equal(await page.locator('.story-voice-status').textContent(), 'Голос готов');
  await page.click('.story-repeat'); await ready(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await page.evaluate(() => recordings.every(a => a.paused)), true);
  await page.click('.story-repeat'); await ready(page);
  await page.click('.story-skip');
  assert.equal(await page.evaluate(() => recordings.every(a => a.paused)), true);
  await page.click('#pinball .mode-back'); await page.reload(); await page.click('#pinball-start');
  await ready(page);
  assert.equal(await page.locator('.story-voice').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => recordings.at(-1).volume), .4);
  await page.click('.story-map');

  // Decode and start one real packaged recording for each fighter voice too.
  for (const speaker of ['rumble', 'dr-karate']) {
    await page.evaluate(async speaker => {
      const { createNarrator } = await import('./narrator.js');
      const { VOICE_FILES } = await import('./voice-pack.js');
      window.voiceProbe = createNarrator(); voiceProbe.setEnabled(true);
      voiceProbe.speak(Object.values(VOICE_FILES).find(clip => clip.speaker === speaker));
    }, speaker);
    await page.waitForFunction(() => { const a = recordings.at(-1); return a.currentTime > .15 && !a.paused && a.readyState >= 3; });
    assert.equal(await page.evaluate(() => recordings.at(-1).muted), false);
    await page.evaluate(() => voiceProbe.stop());
  }

  const mobile = await browser.newPage({ ...devices['iPhone 13'] });
  mobile.on('pageerror', e => errors.push(e.message));
  await mobile.addInitScript(recordAudio); await mobile.goto(url); await mobile.click('#pinball-start');
  await mobile.click('.story-voice'); await ready(mobile);
  await mobile.click('.story-voice-settings summary');
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.selectOption('.story-voice-mode', 'system');
  assert.equal(await mobile.evaluate(() => recordings.every(a => a.paused)), true);
  assert.match(await mobile.locator('.story-voice-status').textContent(), /Русский голос не найден/);
  await mobile.selectOption('.story-voice-mode', 'generated'); await ready(mobile);
  await mobile.locator('#story').screenshot({ path: '.qa/recorded-voices-mobile.png' });
  await mobile.click('.story-map');
  assert.equal(await mobile.evaluate(() => recordings.every(a => a.paused)), true);
  assert.deepEqual(errors, []);
  console.log('Recorded voice QA passed: native MP3 playback for all 4 characters, natural end, cancellation, volume, preferences, no device voices and mobile. Actor likeness requires listening.');
} finally { await browser.close(); }
