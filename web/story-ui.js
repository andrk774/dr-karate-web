import { Dialogue, getStory, SPEAKERS } from './story.js';
import { createNarrator } from './narrator.js';
import { drawStoryEffects } from './story-effects.js';
import { createSeriesPlayer } from './series-player.js';

export function createStoryUI({ root, cabinet, artById, onMap, clearInput, reducedMotion, storage }) {
  root.innerHTML = `
    <header class="story-heading"><span id="story-caption"></span><button type="button" class="story-series" hidden>Сцена из сериала</button><span id="story-count"></span></header>
    <section class="series-panel" aria-label="Кат-сцена из сериала" hidden></section>
    <div class="story-stage" aria-hidden="true">
      <div class="story-light"></div>
      <canvas class="story-props" width="720" height="280"></canvas>
      <div class="story-actor"><canvas width="240" height="270"></canvas><span class="story-reaction"></span></div>
      <div class="story-actor"><canvas width="240" height="270"></canvas><span class="story-reaction"></span></div>
      <span class="story-scene-label"></span>
    </div>
    <div class="story-card">
      <h2 id="story-name"></h2><p class="story-text" aria-hidden="true"></p>
      <p class="story-sr" aria-live="polite" aria-atomic="true"></p>
      <div class="story-controls"><button type="button" class="story-next"></button><button type="button" class="story-skip">Пропустить сцену</button><button type="button" class="story-map">На карту</button></div>
      <small>Enter / пробел — реплика · Escape — пропустить · можно не торопиться</small>
      <div class="story-audio"><button type="button" class="story-voice" aria-pressed="false">Включить озвучку</button><button type="button" class="story-repeat">Повторить голосом</button><span class="story-voice-status" role="status"></span></div>
      <details class="story-voice-settings"><summary>Голоса персонажей</summary><p>Новые игровые реплики синтезированы по образцам из видео. Можно переключиться на голоса устройства.</p><label>Озвучка <select class="story-voice-mode"><option value="generated">Голоса персонажей</option><option value="system">Голоса устройства</option></select></label><div class="story-voice-selects"></div><label>Громкость речи <input class="story-volume" type="range" min="0" max="1" step="0.05" aria-label="Громкость речи"></label></details>
    </div>`;
  const find = selector => root.querySelector(selector);
  const actors = [...root.querySelectorAll('.story-actor')];
  const nextButton = find('.story-next');
  let dialogue = null, finish = null, time = 0, lineTime = 0, actorIds = [], siblings = [], endLabel = '', exitScene = onMap;
  let theme = '', voiceSignature = '', clipKey = '';
  const reactions = { think: '?', surprise: '!', worry: '…', happy: '★', ready: '!' };
  const narrator = createNarrator({ storage, onChange: () => renderVoice() });
  function renderVoice() {
    const status = { off: 'Озвучка выключена', ready: 'Голос готов', loading: 'Подготовка голоса…', speaking: 'Говорит персонаж…',
      unsupported: 'Этот браузер не поддерживает озвучку.', 'no-voice': 'Русский голос не найден. Добавь его в настройках речи устройства.',
      'missing-clip': 'Запись реплики недоступна. Можно выбрать голоса устройства.',
      error: 'Не удалось прочитать реплику. Нажми «Повторить голосом» или выбери другой голос.' };
    find('.story-voice').textContent = narrator.enabled ? 'Выключить озвучку' : 'Включить озвучку';
    find('.story-voice').setAttribute('aria-pressed', String(narrator.enabled));
    find('.story-voice').disabled = !narrator.supported;
    find('.story-repeat').disabled = !narrator.canSpeak;
    find('.story-voice-mode').value = narrator.mode;
    find('.story-voice-selects').hidden = narrator.mode !== 'system';
    find('.story-voice-status').textContent = status[narrator.status];
    find('.story-sr').setAttribute('aria-live', narrator.enabled && narrator.canSpeak &&
      !['missing-clip', 'error'].includes(narrator.status) ? 'off' : 'polite');
    root.classList.toggle('voice-speaking', narrator.speaking);
    const signature = JSON.stringify(narrator.voices.map(v => [v.voiceURI, v.name]));
    if (signature !== voiceSignature) {
      voiceSignature = signature; find('.story-voice-selects').replaceChildren();
      for (const [id, name] of Object.entries(SPEAKERS)) {
        const label = document.createElement('label'), select = document.createElement('select');
        select.dataset.voice = id; label.append(document.createTextNode(name));
        select.add(new Option('Подобрать автоматически', ''));
        for (const voice of narrator.voices) select.add(new Option(voice.name, voice.voiceURI));
        select.value = narrator.selected(id); if (select.selectedIndex < 0) select.value = '';
        select.disabled = !narrator.voices.length;
        select.addEventListener('change', () => { narrator.setVoice(id, select.value); if (dialogue?.line.speaker === id && narrator.enabled) narrator.speak(dialogue.line); });
        label.append(select); find('.story-voice-selects').append(label);
      }
    }
  }
  find('.story-volume').value = narrator.volume;
  find('.story-voice-mode').addEventListener('change', event => { narrator.setMode(event.target.value); if (dialogue && narrator.enabled) narrator.speak(dialogue.line); });
  find('.story-volume').addEventListener('input', event => narrator.setVolume(Number(event.target.value)));
  find('.story-voice').addEventListener('click', () => { narrator.setEnabled(!narrator.enabled); if (dialogue && narrator.enabled) narrator.speak(dialogue.line); });
  find('.story-repeat').addEventListener('click', () => { narrator.setEnabled(true); if (dialogue) narrator.speak(dialogue.line); });
  window.addEventListener('blur', () => narrator.stop());
  document.addEventListener('visibilitychange', () => { if (document.hidden) narrator.stop(); });
  renderVoice();
  const seriesPlayer = createSeriesPlayer({ root: find('.series-panel'), storage,
    onOpen: () => { narrator.stop(); root.classList.add('series-mode'); root.setAttribute('aria-labelledby', 'series-title'); },
    onReturn: () => { root.classList.remove('series-mode'); root.setAttribute('aria-labelledby', 'story-name'); nextButton.focus({ preventScroll: true }); tick(0); },
    onComplete: complete });
  find('.story-series').addEventListener('click', () => seriesPlayer.open(clipKey));

  function close() {
    seriesPlayer.close(); root.classList.remove('series-mode'); root.setAttribute('aria-labelledby', 'story-name');
    narrator.stop();
    dialogue = null; finish = null; root.hidden = true;
    cabinet.classList.remove('story-mode');
    for (const [el, inert] of siblings) el.inert = inert;
    siblings = []; clearInput();
  }
  function complete() {
    if (!dialogue) return;
    const callback = finish; close(); callback?.();
  }
  function paintActor(slot, id, speaking, mood) {
    const canvas = actors[slot].querySelector('canvas'), ctx = canvas.getContext('2d'), art = artById(id);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!art) return;
    const talking = speaking && (narrator.speaking || !dialogue.revealed);
    const pulse = reducedMotion ? 0 : Math.floor(time * (talking ? 5 : 1.5)) % 2;
    const gesture = mood === 'ready' && speaking && lineTime < 1.2 && theme === 'arcade';
    const pose = reducedMotion ? 0 : gesture ? [4, 5, 9, 0][Math.min(3, Math.floor(lineTime * 4))] :
      speaking && pulse ? ({ ready: 4, worry: 9, surprise: 9, happy: 1, think: 1 }[mood] ?? 1) : 0;
    const frame = art.frames[pose], idle = art.frames[0];
    const scale = Math.min(220 / (idle.bottom - idle.top + 1), 210 / (frame.right - frame.left + 1));
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.translate(120, 255 + (reducedMotion ? 0 : Math.sin(time * 3 + slot) * 2));
    if (!reducedMotion && speaking) ctx.rotate(Math.sin(time * (talking ? 7 : 2)) * (talking ? .018 : .006));
    ctx.scale(slot ? -1 : 1, 1);
    ctx.drawImage(art.image, frame.x, frame.y, frame.width, frame.height,
      -frame.anchor * scale, -frame.baseline * scale, frame.width * scale, frame.height * scale);
    ctx.restore();
  }
  function renderLine(read = true) {
    const line = dialogue.line;
    lineTime = 0;
    if (!actorIds.includes(line.speaker)) actorIds[dialogue.index % 2] = line.speaker;
    find('#story-name').textContent = line.name;
    find('.story-sr').textContent = `${line.name}: ${line.text}`;
    find('#story-count').textContent = `${dialogue.index + 1} / ${dialogue.lines.length}`;
    actors.forEach((actor, slot) => {
      const speaking = actorIds[slot] === line.speaker;
      actor.classList.toggle('speaking', speaking);
      actor.dataset.mood = speaking ? line.mood : 'listen';
      actor.dataset.character = actorIds[slot];
      actor.querySelector('.story-reaction').textContent = speaking ? reactions[line.mood] : '';
    });
    root.dataset.cue = line.cue ?? (line.mood === 'ready' ? 'challenge' : 'idle');
    if (read) narrator.speak(line);
    tick(0);
  }
  function tick(dt) {
    if (!dialogue || seriesPlayer.active || document.hidden || !document.hasFocus()) return;
    time += dt; lineTime += dt; dialogue.tick(dt);
    find('.story-text').textContent = dialogue.visible;
    nextButton.textContent = !dialogue.revealed ? 'Показать реплику' : dialogue.index === dialogue.lines.length - 1 ? endLabel : 'Далее →';
    drawStoryEffects(find('.story-props'), theme, root.dataset.cue, lineTime, reducedMotion);
    actors.forEach((actor, slot) => {
      let transform = '';
      if (!reducedMotion && theme === 'pinball' && root.dataset.cue === 'pull') {
        const p = Math.min(1, lineTime / 1.5);
        transform = `translate(${(slot ? -1 : 1) * p * 70}%,${-p * 30}px) rotate(${(slot ? -1 : 1) * p * 35}deg) scale(${1 - p * .85})`;
      } else if (!reducedMotion && theme === 'dungeon' && root.dataset.cue === 'summon' && slot === 1) {
        const p = Math.min(1, lineTime / 1.2); transform = `translateY(${(1 - p) * 70}px) scale(${.15 + p * .85})`;
      }
      actor.style.transform = transform;
      paintActor(slot, actorIds[slot], actorIds[slot] === dialogue.line.speaker, dialogue.line.mood);
    });
  }
  function next() {
    if (!dialogue) return;
    const index = dialogue.index;
    if (dialogue.next()) { complete(); return; }
    if (dialogue.index !== index) renderLine(); else tick(0);
  }
  nextButton.addEventListener('click', next);
  find('.story-skip').addEventListener('click', complete);
  find('.story-map').addEventListener('click', () => { const exit = exitScene; close(); exit(); });
  root.addEventListener('keydown', event => {
    if (!dialogue || event.altKey || event.ctrlKey || event.metaKey) return;
    event.stopPropagation();
    if (event.code === 'Escape') { event.preventDefault(); if (!event.repeat) complete(); }
    else if (['Enter', 'Space'].includes(event.code) && (!event.target.closest('button,select,input,summary') || event.target.closest('.story-next'))) {
      event.preventDefault(); if (!event.repeat) next();
    } else if (event.key === 'Tab') {
      const buttons = [...root.querySelectorAll('button,select,input,summary,video')].filter(el => !el.matches(':disabled') && el.getClientRects().length);
      const index = buttons.indexOf(document.activeElement);
      event.preventDefault(); buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    }
  });
  return {
    get active() { return dialogue !== null; }, close, tick,
    open({ level, phase, hero, onComplete, backdrop, scene: suppliedScene, onExit, exitLabel, nextLabel }) {
      close();
      const story = suppliedScene ?? getStory(level.id, phase, hero);
      clipKey = story.clip ?? ''; find('.story-series').hidden = !clipKey;
      dialogue = new Dialogue(story.lines, reducedMotion); finish = onComplete; time = 0;
      exitScene = onExit ?? onMap;
      theme = story.theme ?? (level?.id === 'dojo' ? 'arcade' : ''); root.dataset.theme = theme;
      actorIds = [...new Set(story.lines.map(line => line.speaker))].slice(0, 2);
      if (actorIds.length === 1) actorIds.push(actorIds[0] === 'mabel' ? 'dipper' : 'mabel');
      endLabel = nextLabel ?? (phase === 'intro' ? 'Начать уровень →' : 'К итогу →');
      find('.story-map').textContent = exitLabel ?? 'На карту';
      find('#story-caption').textContent = story.caption;
      find('.story-scene-label').textContent = story.label ?? level.name;
      root.dataset.tone = level?.scene ?? 'night';
      const stage = find('.story-stage');
      stage.style.backgroundImage = backdrop ? `linear-gradient(#14252622,#182d4044),url("${backdrop}")` : '';
      stage.style.backgroundSize = backdrop ? 'cover' : '';
      stage.style.backgroundPosition = backdrop ? 'center' : '';
      root.style.setProperty('--story-position', `${Math.min(level?.terrain ?? 2, 2) * 50}%`);
      siblings = [...cabinet.children].filter(el => el !== root).map(el => [el, el.inert]);
      for (const [el] of siblings) el.inert = true;
      root.hidden = false; cabinet.classList.add('story-mode'); clearInput();
      const hasVideo = seriesPlayer.available(clipKey);
      nextButton.focus({ preventScroll: true }); renderLine(!hasVideo);
      if (hasVideo) seriesPlayer.open(clipKey);
      root.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    },
  };
}
