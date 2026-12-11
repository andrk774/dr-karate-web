import test from 'node:test';
import assert from 'node:assert/strict';
import { createNarrator, VOICE_KEY, VOICE_PROFILES } from '../web/narrator.js';
import { getAdventureStory } from '../web/adventure-story.js';
import { voiceLineId } from '../web/voice-key.js';

function fixture(initial = {}) {
  const data = new Map(Object.entries(initial)), events = {}, spoken = [];
  const storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  const synth = { voices: [{ name: 'Pavel', voiceURI: 'ru-male', lang: 'ru-RU', localService: true },
    { name: 'Irina', voiceURI: 'ru-female', lang: 'ru-RU', localService: true }, { name: 'English', voiceURI: 'en', lang: 'en-US' }],
  getVoices() { return this.voices; }, addEventListener: (id, fn) => events[id] = fn,
  cancel() { this.canceled = (this.canceled ?? 0) + 1; }, speak(u) { spoken.push(u); u.onstart(); } };
  class Utterance { constructor(text) { this.text = text; } }
  return { storage, synth, Utterance, spoken, events, data };
}
const line = (speaker = 'dipper') => ({ speaker, text: 'Привет, Гравити Фолз!' });

test('speech is opt-in, Russian only, with distinct character profiles and saved choices', () => {
  const f = fixture(), n = createNarrator(f);
  assert.equal(n.speak(line()), false); assert.equal(f.spoken.length, 0);
  n.setEnabled(true);
  for (const id of Object.keys(VOICE_PROFILES)) {
    n.speak(line(id)); const u = f.spoken.at(-1);
    assert.equal(u.lang, 'ru-RU'); assert.equal(u.pitch, VOICE_PROFILES[id].pitch); assert.equal(n.speaking, true);
  }
  n.setVoice('mabel', 'ru-male'); n.setVolume(.4); n.speak(line('mabel'));
  assert.equal(f.spoken.at(-1).voice.voiceURI, 'ru-male'); assert.equal(f.spoken.at(-1).volume, .4);
  n.stop(); const restored = createNarrator(f);
  assert.equal(restored.selected('mabel'), 'ru-male'); assert.equal(restored.enabled, true);
  assert.equal(JSON.parse(f.data.get(VOICE_KEY)).volume, .4);
});

test('canceling or changing lines cannot let old speech callbacks affect the next speaker', () => {
  const f = fixture(), n = createNarrator(f); n.setEnabled(true); n.speak(line());
  const old = f.spoken[0]; n.speak(line('mabel')); old.onend(); old.onerror({ error: 'audio-busy' });
  assert.equal(n.status, 'speaking'); assert.equal(n.speaking, true);
  n.stop(); f.spoken.at(-1).onstart(); assert.equal(n.speaking, false);
  n.speak(line()); f.spoken.at(-1).onerror({ error: 'not-allowed' }); assert.equal(n.status, 'error');
  n.setEnabled(false); assert.equal(n.status, 'off'); assert.ok(f.synth.canceled >= 4);
});

test('missing or delayed Russian voices and broken storage leave the game usable', () => {
  const f = fixture(); f.synth.voices = [f.synth.voices[2]];
  f.storage.getItem = () => { throw new Error('Blocked'); }; f.storage.setItem = () => { throw new Error('Blocked'); };
  const n = createNarrator(f); n.setEnabled(true);
  assert.equal(n.speak(line()), false); assert.equal(n.status, 'no-voice');
  f.synth.voices.push({ name: 'Russian', voiceURI: 'ru', lang: 'ru' }); f.events.voiceschanged();
  assert.equal(n.status, 'ready'); assert.equal(n.speak(line()), true); n.stop();
  const missing = createNarrator({ synth: null, Utterance: null }); missing.setEnabled(true);
  assert.equal(missing.speak(line()), false); assert.equal(missing.status, 'unsupported');
});

test('extra scenes use the selected hero and preserve enemy identity', () => {
  for (const hero of ['dipper', 'mabel']) {
    for (const phase of ['intro', 'won', 'lost']) {
      const scene = getAdventureStory('dungeon', phase, { hero });
      assert.ok(scene.lines.some(l => l.speaker === hero));
      assert.ok(scene.lines.every(l => l.name && l.text && l.cue));
    }
    const scene = getAdventureStory('dungeon', 'encounter', { hero, enemy: { art: 'rumble', name: 'Страж ворот' } });
    assert.equal(scene.lines[1].name, 'Страж ворот'); assert.equal(scene.lines[1].speaker, 'rumble');
  }
  assert.equal(getAdventureStory('pinball', 'intro').lines[2].cue, 'pull');
  assert.equal(getAdventureStory('pinball', 'won').lines[0].cue, 'escape');
  assert.throws(() => getAdventureStory('pinball', 'missing'), RangeError);
});

function audioFixture() {
  const f = fixture(), audio = [];
  class AudioClass {
    constructor(src) { this.src = src; this.paused = true; audio.push(this); }
    play() { this.paused = false; this.onplaying?.(); return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute(name) { if (name === 'src') this.src = ''; }
    load() { this.released = true; }
  }
  const clips = Object.fromEntries(Object.keys(VOICE_PROFILES).map(speaker => {
    const item = line(speaker);
    return [voiceLineId(item), { ...item, file: `./assets/voices/ru/${speaker}.mp3` }];
  }));
  return { ...f, AudioClass, clips, audio };
}

test('recorded speech works without device voices, updates volume and releases finished audio', () => {
  const f = audioFixture(); f.synth = null; f.Utterance = null;
  const n = createNarrator(f);
  assert.equal(n.mode, 'generated'); assert.equal(n.supported, true); assert.equal(n.canSpeak, true);
  assert.equal(n.speak(line()), false); assert.equal(f.audio.length, 0);
  n.setEnabled(true); assert.equal(n.speak(line()), true);
  const a = f.audio[0], started = a.onplaying, ended = a.onended;
  assert.equal(n.status, 'speaking'); assert.match(a.src, /assets\/voices\/ru\/dipper\.mp3$/);
  n.setVolume(.3); assert.equal(a.volume, .3);
  ended(); assert.equal(n.status, 'ready'); assert.equal(a.paused, true);
  assert.equal(a.src, ''); assert.equal(a.released, true);
  started(); ended(); assert.equal(n.status, 'ready'); assert.equal(n.speaking, false);
});

test('changing lines, modes and leaving a scene cannot overlap recordings or revive stale events', () => {
  const f = audioFixture(), n = createNarrator(f);
  n.setEnabled(true); n.speak(line());
  const old = f.audio[0], ended = old.onended, failed = old.onerror, started = old.onplaying;
  n.speak(line('mabel'));
  assert.equal(old.paused, true); assert.equal(old.released, true);
  ended(); failed(); started(); assert.equal(n.status, 'speaking');
  assert.equal(f.audio[1].paused, false);
  n.setMode('system'); assert.equal(f.audio[1].paused, true); assert.equal(n.speaking, false);
  assert.equal(n.speak(line()), true); assert.equal(f.spoken.length, 1);
  n.stop(); assert.equal(n.speaking, false);
  const restored = createNarrator(f); assert.equal(restored.mode, 'system');
  restored.setMode('generated'); restored.speak(line()); restored.setEnabled(false);
  assert.equal(f.audio.at(-1).paused, true); assert.equal(restored.status, 'off');
});

test('missing, changed and failed recordings are reported without silently using another voice', async () => {
  const f = audioFixture(), n = createNarrator(f); n.setEnabled(true);
  assert.equal(n.speak({ ...line(), text: 'Новый текст' }), false); assert.equal(n.status, 'missing-clip');
  f.clips[voiceLineId(line())].text = 'Outdated';
  assert.equal(n.speak(line()), false); assert.equal(n.status, 'missing-clip');
  assert.equal(f.spoken.length, 0); assert.equal(f.audio.length, 0);
  f.AudioClass.prototype.play = function () { return Promise.reject(new Error('Blocked')); };
  assert.equal(n.speak(line('mabel')), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(n.status, 'error'); assert.equal(f.audio[0].released, true);
  f.AudioClass.prototype.play = function () { this.onplaying(); return Promise.resolve(); };
  n.speak(line('mabel')); f.audio.at(-1).onerror();
  assert.equal(n.status, 'error'); n.stop();
});
