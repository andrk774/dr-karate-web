// Device speech voices, not recordings or imitations of the show's actors.
export const VOICE_KEY = 'dr-karate-voices-v1';
export const VOICE_PROFILES = Object.freeze({
  dipper: { pitch: 1.12, rate: 1.04, preferred: /pavel|dmitri|dmitry|павел|дмитрий/i },
  mabel: { pitch: 1.3, rate: 1.12, preferred: /irina|svetlana|tatiana|ирина|светлана|татьяна/i },
  rumble: { pitch: .75, rate: .88, preferred: /pavel|dmitri|dmitry|павел|дмитрий/i },
  'dr-karate': { pitch: .62, rate: .82, preferred: /pavel|dmitri|dmitry|павел|дмитрий/i },
});

export function createNarrator({ synth = globalThis.speechSynthesis,
  Utterance = globalThis.SpeechSynthesisUtterance, storage, onChange = () => {} } = {}) {
  const supported = !!synth && typeof Utterance === 'function';
  let enabled = false, volume = .85, choices = {}, voices = [], current = null;
  let status = 'off', speaking = false, generation = 0, timer;
  try {
    const saved = JSON.parse(storage?.getItem(VOICE_KEY) ?? 'null');
    if (saved?.version === 1) {
      enabled = saved.enabled === true;
      if (Number.isFinite(saved.volume)) volume = Math.min(1, Math.max(0, saved.volume));
      for (const id of Object.keys(VOICE_PROFILES)) {
        if (typeof saved.voices?.[id] === 'string') choices[id] = saved.voices[id];
      }
    }
  } catch { /* Private browsing does not prevent speech. */ }
  function save() {
    try { storage?.setItem(VOICE_KEY, JSON.stringify({ version: 1, enabled, volume, voices: choices })); } catch { /* Optional. */ }
  }
  function idleStatus() { return !supported ? 'unsupported' : !voices.length ? 'no-voice' : enabled ? 'ready' : 'off'; }
  function refresh() {
    try { voices = supported ? synth.getVoices().filter(v => /^ru(?:[-_]|$)/i.test(v.lang)) : []; }
    catch { voices = []; }
    if (!current) status = idleStatus();
  }
  function stop() {
    generation++; clearTimeout(timer); current = null; speaking = false;
    try { if (supported) synth.cancel(); } catch { /* A failed voice must not block play. */ }
    status = idleStatus(); onChange();
  }
  function choose(id) {
    const profile = VOICE_PROFILES[id] ?? VOICE_PROFILES.dipper;
    return voices.find(v => v.voiceURI === choices[id]) ??
      voices.find(v => profile.preferred.test(v.name)) ?? voices.find(v => v.localService) ?? voices[0];
  }
  function speak(line) {
    stop(); refresh();
    if (!enabled || !supported || !voices.length || !line?.text) { status = idleStatus(); onChange(); return false; }
    const token = generation, profile = VOICE_PROFILES[line.speaker] ?? VOICE_PROFILES.dipper;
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
    get speaking() { return speaking; }, get status() { return status; },
    get voices() { return [...voices]; }, get volume() { return volume; },
    selected(id) { return choices[id] ?? ''; },
    speak, stop,
    setEnabled(value) { enabled = !!value; stop(); save(); },
    setVoice(id, uri) {
      if (!Object.hasOwn(VOICE_PROFILES, id) || (uri && !voices.some(v => v.voiceURI === uri))) return;
      choices[id] = uri; stop(); save();
    },
    setVolume(value) { if (Number.isFinite(value)) { volume = Math.max(0, Math.min(1, value)); save(); } },
  };
}
