import { Dialogue, getStory } from './story.js';

export function createStoryUI({ root, cabinet, artById, onMap, clearInput, reducedMotion }) {
  root.innerHTML = `
    <header class="story-heading"><span id="story-caption"></span><span id="story-count"></span></header>
    <div class="story-stage" aria-hidden="true">
      <div class="story-light"></div>
      <div class="story-actor"><canvas width="240" height="270"></canvas><span class="story-reaction"></span></div>
      <div class="story-actor"><canvas width="240" height="270"></canvas><span class="story-reaction"></span></div>
      <span class="story-scene-label"></span>
    </div>
    <div class="story-card">
      <h2 id="story-name"></h2><p class="story-text" aria-hidden="true"></p>
      <p class="story-sr" aria-live="polite" aria-atomic="true"></p>
      <div class="story-controls"><button type="button" class="story-next"></button><button type="button" class="story-skip">Пропустить сцену</button><button type="button" class="story-map">На карту</button></div>
      <small>Enter / пробел — реплика · Escape — пропустить · можно не торопиться</small>
    </div>`;
  const find = selector => root.querySelector(selector);
  const actors = [...root.querySelectorAll('.story-actor')];
  const nextButton = find('.story-next');
  let dialogue = null, finish = null, time = 0, actorIds = [], siblings = [], endLabel = '';
  const reactions = { think: '?', surprise: '!', worry: '…', happy: '★', ready: '!' };

  function close() {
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
    const pulse = reducedMotion ? 0 : Math.floor(time * (speaking ? 3 : 1.5)) % 2;
    const pose = speaking && pulse ? ({ ready: 4, worry: 9, surprise: 9, happy: 1, think: 1 }[mood] ?? 1) : 0;
    const frame = art.frames[pose], idle = art.frames[0];
    const scale = Math.min(220 / (idle.bottom - idle.top + 1), 210 / (frame.right - frame.left + 1));
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.translate(120, 255 + (reducedMotion ? 0 : Math.sin(time * 3 + slot) * 2));
    ctx.scale(slot ? -1 : 1, 1);
    ctx.drawImage(art.image, frame.x, frame.y, frame.width, frame.height,
      -frame.anchor * scale, -frame.baseline * scale, frame.width * scale, frame.height * scale);
    ctx.restore();
  }
  function renderLine() {
    const line = dialogue.line;
    if (!actorIds.includes(line.speaker)) actorIds[dialogue.index % 2] = line.speaker;
    find('#story-name').textContent = line.name;
    find('.story-sr').textContent = `${line.name}: ${line.text}`;
    find('#story-count').textContent = `${dialogue.index + 1} / ${dialogue.lines.length}`;
    actors.forEach((actor, slot) => {
      const speaking = actorIds[slot] === line.speaker;
      actor.classList.toggle('speaking', speaking);
      actor.dataset.mood = speaking ? line.mood : 'listen';
      actor.querySelector('.story-reaction').textContent = speaking ? reactions[line.mood] : '';
    });
    tick(0);
  }
  function tick(dt) {
    if (!dialogue || document.hidden || !document.hasFocus()) return;
    time += dt; dialogue.tick(dt);
    find('.story-text').textContent = dialogue.visible;
    nextButton.textContent = !dialogue.revealed ? 'Показать реплику' : dialogue.index === dialogue.lines.length - 1 ? endLabel : 'Далее →';
    actors.forEach((_, slot) => paintActor(slot, actorIds[slot], actorIds[slot] === dialogue.line.speaker, dialogue.line.mood));
  }
  function next() {
    if (!dialogue) return;
    const index = dialogue.index;
    if (dialogue.next()) { complete(); return; }
    if (dialogue.index !== index) renderLine(); else tick(0);
  }
  nextButton.addEventListener('click', next);
  find('.story-skip').addEventListener('click', complete);
  find('.story-map').addEventListener('click', () => { close(); onMap(); });
  root.addEventListener('keydown', event => {
    if (!dialogue || event.altKey || event.ctrlKey || event.metaKey) return;
    event.stopPropagation();
    if (event.code === 'Escape') { event.preventDefault(); if (!event.repeat) complete(); }
    else if (['Enter', 'Space'].includes(event.code) && !event.target.closest('.story-skip, .story-map')) {
      event.preventDefault(); if (!event.repeat) next();
    } else if (event.key === 'Tab') {
      const buttons = [...root.querySelectorAll('button')];
      const index = buttons.indexOf(document.activeElement);
      event.preventDefault(); buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    }
  });
  return {
    get active() { return dialogue !== null; }, close, tick,
    open({ level, phase, hero, onComplete, backdrop }) {
      close();
      const story = getStory(level.id, phase, hero);
      dialogue = new Dialogue(story.lines, reducedMotion); finish = onComplete; time = 0;
      actorIds = [...new Set(story.lines.map(line => line.speaker))].slice(0, 2);
      endLabel = phase === 'intro' ? 'Начать уровень →' : 'К итогу →';
      find('#story-caption').textContent = story.caption;
      find('.story-scene-label').textContent = level.name;
      root.dataset.tone = level.scene;
      const stage = find('.story-stage');
      stage.style.backgroundImage = backdrop ? `linear-gradient(#14252622,#182d4044),url("${backdrop}")` : '';
      stage.style.backgroundSize = backdrop ? 'cover' : '';
      stage.style.backgroundPosition = backdrop ? 'center' : '';
      root.style.setProperty('--story-position', `${Math.min(level.terrain, 2) * 50}%`);
      siblings = [...cabinet.children].filter(el => el !== root).map(el => [el, el.inert]);
      for (const [el] of siblings) el.inert = true;
      root.hidden = false; cabinet.classList.add('story-mode'); clearInput();
      nextButton.focus({ preventScroll: true }); renderLine();
      root.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    },
  };
}
