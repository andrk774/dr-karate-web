import { VOICE_FILES } from './voice-pack.js';
import { voiceLineId } from './voice-key.js';

// Each dialogue line plays a prepared audio file. Device voices remain optional.
export const VOICE_KEY = 'dr-karate-voices-v1';
export const VOICE_PROFILES = Object.freeze({
  dipper: { pitch: 1.12, rate: 1.04, preferred: /pavel|dmitri|dmitry|павел|дмитрий/i },
  mabel: { pitch: 1.3, rate: 1.12, preferred: /irina|svetlana|tatiana|ирина|светлана|татьяна/i },
  rumble: { pitch: .75, rate: .88, preferred: /pavel|dmitri|dmitry|павел|дмитрий/i },
  'dr-karate': { pitch: .62, rate: .82, preferred: /pavel|dmitri|dmitry|павел|дмитрий/i },
});

export function createNarrator({ synth = globalThis.speechSynthesis,
  Utterance = globalThis.SpeechSynthesisUtterance, AudioClass = globalThis.Audio,
  clips = VOICE_FILES, storage, onChange = () => {} } = {}) {
  const systemSupported = !!synth && typeof Utterance === 'function', audioSupported = typeof AudioClass === 'function';
  const hasClips = Object.keys(clips).length > 0;
  const supported = systemSupported || (audioSupported && hasClips);
  let enabled = false, volume = .85, choices = {}, voices = [], current = null;
  let mode = audioSupported && hasClips ? 'generated' : 'system';
  let status = 'off', speaking = false, generation = 0, timer;
  try {
    const saved = JSON.parse(storage?.getItem(VOICE_KEY) ?? 'null');
    if (saved?.version === 1) {
      enabled = saved.enabled === true;
      if (['generated', 'system'].includes(saved.mode)) mode = saved.mode;
      if (Number.isFinite(saved.volume)) volume = Math.min(1, Math.max(0, saved.volume));
      for (const id of Object.keys(VOICE_PROFILES)) {
        if (typeof saved.voices?.[id] === 'string') choices[id] = saved.voices[id];
      }
    }
  } catch { /* Private browsing does not prevent speech. */ }
  function save() {
    try { storage?.setItem(VOICE_KEY, JSON.stringify({ version: 1, enabled, volume, voices: choices, mode })); } catch { /* Optional. */ }
  }
  function canSpeak() { return mode === 'generated' ? audioSupported && hasClips : systemSupported && voices.length > 0; }
  function idleStatus() {
    if (!supported) return 'unsupported';
    if (!canSpeak()) return mode === 'generated' ? 'missing-clip' : 'no-voice';
    return enabled ? 'ready' : 'off';
  }
  function refresh() {
    try { voices = systemSupported ? synth.getVoices().filter(v => /^ru(?:[-_]|$)/i.test(v.lang)) : []; }
    catch { voices = []; }
    if (!current) status = idleStatus();
  }
  function stop() {
    generation++; clearTimeout(timer); const old = current; current = null; speaking = false;
    if (old?.pause) { old.onplaying = old.onended = old.onerror = null; old.pause(); old.removeAttribute('src'); old.load(); }
    try { if (systemSupported) synth.cancel(); } catch { /* A failed voice must not block play. */ }
    status = idleStatus(); onChange();
  }
  function choose(id) {
    const profile = VOICE_PROFILES[id] ?? VOICE_PROFILES.dipper;
    return voices.find(v => v.voiceURI === choices[id]) ??
      voices.find(v => profile.preferred.test(v.name)) ?? voices.find(v => v.localService) ?? voices[0];
  }
  function speak(line) {
    stop(); refresh();
    if (!enabled || !canSpeak() || !line?.text) { status = idleStatus(); onChange(); return false; }
    const token = generation, profile = VOICE_PROFILES[line.speaker] ?? VOICE_PROFILES.dipper;
    if (mode === 'generated') {
      const clip = clips[voiceLineId(line)];
      if (!clip || clip.text !== line.text || clip.speaker !== line.speaker) { status = 'missing-clip'; onChange(); return false; }
      try {
        const audio = new AudioClass(new URL(clip.file, import.meta.url).href);
        current = audio; audio.volume = volume;
        const finish = nextStatus => {
          if (token !== generation || current !== audio) return;
          clearTimeout(timer); current = null; speaking = false;
          audio.onplaying = audio.onended = audio.onerror = null;
          audio.pause(); audio.removeAttribute('src'); audio.load();
          status = nextStatus; onChange();
        };
        audio.onplaying = () => { if (token === generation && current === audio) { clearTimeout(timer); speaking = true; status = 'speaking'; onChange(); } };
        audio.onended = () => finish(idleStatus()); audio.onerror = () => finish('error');
        status = 'loading'; onChange();
        timer = setTimeout(() => { if (token === generation && !speaking) finish('error'); }, 12000);
        Promise.resolve(audio.play()).catch(() => finish('error'));
        return true;
      } catch { stop(); status = 'error'; onChange(); return false; }
    }
    try {
      const utterance = new Utterance(line.text);
      current = utterance; utterance.voice = choose(line.speaker); utterance.lang = utterance.voice.lang;
      utterance.pitch = profile.pitch; utterance.rate = profile.rate; utterance.volume = volume;
      const finish = nextStatus => {
        if (token !== generation) return;
        clearTimeout(timer); current = null; speaking = false; status = nextStatus; onChange();
      };
      utterance.onstart = () => { if (token === generation) { clearTimeout(timer); speaking = true; status = 'speaking'; onChange(); } };
      utterance.onend = () => finish(idleStatus());
      utterance.onerror = event => finish(['interrupted', 'canceled'].includes(event.error) ? idleStatus() : 'error');
      status = 'loading'; onChange();
      // Some engines silently deny auto-play. The repeat button remains available.
      timer = setTimeout(() => {
        if (token === generation && !speaking) { stop(); status = 'error'; onChange(); }
      }, 6000);
      synth.speak(utterance);
      return true;
    } catch { stop(); status = 'error'; onChange(); return false; }
  }
  refresh(); status = idleStatus();
  synth?.addEventListener?.('voiceschanged', () => { refresh(); onChange(); });
  return {
    get enabled() { return enabled; }, get supported() { return supported; },
    get mode() { return mode; }, get canSpeak() { return canSpeak(); },
    get speaking() { return speaking; }, get status() { return status; },
    get voices() { return [...voices]; }, get volume() { return volume; },
    selected(id) { return choices[id] ?? ''; },
    speak, stop,
    setEnabled(value) { enabled = !!value; stop(); save(); },
    setMode(value) { if (['generated', 'system'].includes(value)) { mode = value; stop(); save(); } },
    setVoice(id, uri) {
      if (!Object.hasOwn(VOICE_PROFILES, id) || (uri && !voices.some(v => v.voiceURI === uri))) return;
      choices[id] = uri; stop(); save();
    },
    setVolume(value) { if (Number.isFinite(value)) { volume = Math.max(0, Math.min(1, value)); if (current) current.volume = volume; save(); } },
  };
}
