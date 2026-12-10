import { SERIES_CLIPS, clipRange } from './series-clips.js';

export function createSeriesPlayer({ root, storage, onComplete, onReturn, onOpen }) {
  root.innerHTML = `<header><p class="eyebrow series-episode"></p><h2 id="series-title"></h2></header>
    <p class="series-note"></p><p class="series-status" role="status" aria-live="polite"></p>
    <p class="series-online" hidden><a class="series-source" target="_blank" rel="noopener noreferrer">Открыть в VK Видео ↗</a><span class="series-excerpt"></span></p>
    <video class="series-video" controls playsinline preload="metadata" aria-label="Кат-сцена со звуковой дорожкой видео" hidden></video>
    <label class="series-file-label">Выбрать видео с русским дубляжом <input class="series-file" type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"></label>
    <p class="series-local-note">Файл проигрывается на твоём устройстве и не загружается на сайт. После обновления страницы выбери его снова.</p>
    <fieldset class="series-range" disabled><legend>Фрагмент видео</legend>
      <label>Начало, секунды <input class="series-from" type="number" min="0" step="0.1" value="0"></label>
      <label>Конец, секунды <input class="series-to" type="number" min="0" step="0.1" placeholder="До конца видео"></label>
      <button type="button" class="series-mark-from">Начало здесь</button><button type="button" class="series-mark-to">Конец здесь</button>
      <button type="button" class="series-apply">Применить границы</button>
    </fieldset>
    <div class="series-controls"><button type="button" class="series-play" disabled>Смотреть со звуком</button>
      <button type="button" class="series-skip">Пропустить и играть</button><button type="button" class="series-return">Игровой диалог</button></div>
    <small>Звучит дорожка выбранного видео. Компьютерная озвучка здесь отключена. После фрагмента игра продолжится.</small>`;
  const $ = selector => root.querySelector(selector), video = $('.series-video');
  const files = new Map();
  let active = false, key = '', range = null, currentSource = '', played = false;
  function status(text) { $('.series-status').textContent = text; }
  function savedRange() {
    try { return JSON.parse(storage?.getItem(`dr-karate-clip-${key}`) ?? 'null'); } catch { return null; }
  }
  function stop() {
    active = false; played = false; video.pause(); video.removeAttribute('src'); video.load();
    root.hidden = true; currentSource = ''; range = null;
  }
  function complete() { if (!active) return; stop(); onComplete(); }
  function apply() {
    const next = clipRange($('.series-from').value, $('.series-to').value, video.duration);
    if (!next) { status('Начало должно быть раньше конца, а конец — в пределах видео.'); return false; }
    range = next; video.pause(); played = false; video.currentTime = range.start;
    try {
      const local = files.get(key);
      storage?.setItem(`dr-karate-clip-${key}`, JSON.stringify({ ...range, file: local?.signature ?? currentSource }));
    } catch { /* Playback does not depend on storage. */ }
    status(`Выбран фрагмент: ${range.start.toFixed(1)}–${range.end.toFixed(1)} с. Нажми «Смотреть со звуком».`);
    return true;
  }
  function load(source) {
    video.pause(); played = false; range = null; currentSource = source;
    $('.series-play').disabled = true; $('.series-range').disabled = true;
    video.hidden = false; video.src = source; video.muted = false; video.volume = 1; video.load();
    status('Открываю видео…');
  }
  $('.series-file').addEventListener('change', event => {
    const file = event.target.files?.[0];
    if (!file || !active) return;
    if (!/\.(mp4|webm|mov)$/i.test(file.name) && !/^video\//.test(file.type)) {
      status('Выбери видеофайл MP4, WebM или MOV.'); event.target.value = ''; return;
    }
    const old = files.get(key);
    video.pause(); video.removeAttribute('src'); video.load();
    if (old) URL.revokeObjectURL(old.url);
    const url = URL.createObjectURL(file);
    files.set(key, { url, signature: `${file.name}:${file.size}:${file.lastModified}` });
    load(url);
  });
  video.addEventListener('loadedmetadata', () => {
    if (!active || !currentSource) return;
    const saved = savedRange(), clip = SERIES_CLIPS[key], local = files.get(key);
    const matching = saved?.file === (local?.signature ?? currentSource);
    range = (matching && clipRange(saved.start, saved.end, video.duration)) ||
      clipRange(local ? 0 : clip.start, local ? null : clip.end, video.duration);
    if (!range) { status('Не удалось определить длительность. Выбери другой видеофайл.'); return; }
    $('.series-from').value = range.start; $('.series-to').value = range.end.toFixed(1);
    // Rounded display values must not exceed the actual media duration.
    $('.series-to').value = Math.floor(range.end * 10) / 10 || range.end;
    $('.series-from').max = video.duration; $('.series-to').max = video.duration;
    $('.series-range').disabled = false; $('.series-play').disabled = false;
    video.currentTime = range.start;
    status('Видео готово. Будет звучать его собственная дорожка; выбери файл с русским дубляжом.');
  });
  $('.series-play').addEventListener('click', async () => {
    if (!active || !apply()) return;
    const source = currentSource;
    try { video.muted = false; await video.play(); }
    catch { if (active && source === currentSource) status('Не удалось запустить видео. Попробуй кнопку воспроизведения на самом плеере или другой файл.'); }
  });
  $('.series-apply').addEventListener('click', apply);
  $('.series-mark-from').addEventListener('click', () => { $('.series-from').value = Math.floor(video.currentTime * 10) / 10; });
  $('.series-mark-to').addEventListener('click', () => { $('.series-to').value = Math.floor(video.currentTime * 10) / 10; });
  $('.series-skip').addEventListener('click', complete);
  $('.series-return').addEventListener('click', () => { stop(); onReturn(); });
  video.addEventListener('play', () => {
    if (!active || !range) { video.pause(); return; }
    if (video.currentTime < range.start || video.currentTime >= range.end) video.currentTime = range.start;
    played = true; status('Кат-сцена со звуком видео. После фрагмента — переход к игре.');
  });
  video.addEventListener('timeupdate', () => {
    if (active && played && !video.paused && range && video.currentTime >= range.end) complete();
  });
  video.addEventListener('ended', () => { if (played) complete(); });
  video.addEventListener('error', () => {
    if (!active || !currentSource) return;
    $('.series-play').disabled = true; $('.series-range').disabled = true;
    status('Браузер не смог открыть видео. Попробуй MP4 с H.264/AAC или WebM. Можно пропустить сцену.');
  });
  const pause = () => { if (active) video.pause(); };
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  root.addEventListener('keydown', event => {
    if (!active) return;
    // Keep native media controls and editing keys inside the player.
    if (event.key !== 'Tab') event.stopPropagation();
    if (event.code === 'Escape') { event.preventDefault(); if (!event.repeat) complete(); }
  });
  return {
    get active() { return active; }, close: stop,
    available(id) { return !!(files.has(id) || SERIES_CLIPS[id]?.src); },
    open(id) {
      const clip = SERIES_CLIPS[id]; if (!clip) return;
      stop(); key = id; active = true; root.hidden = false; onOpen();
      $('.series-episode').textContent = clip.episode; $('#series-title').textContent = clip.title;
      $('.series-note').textContent = clip.note; $('.series-file').value = '';
      $('.series-online').hidden = !clip.source;
      if (clip.source) {
        $('.series-source').href = clip.source.url;
        $('.series-excerpt').textContent = ` · ${clip.source.note}`;
      }
      $('.series-play').disabled = true; $('.series-range').disabled = true; video.hidden = true;
      const source = files.get(id)?.url ?? (clip.src && new URL(clip.src, import.meta.url).href);
      if (source) load(source);
      else if (clip.source) status('Для просмотра внутри игры выбери видеофайл. Кнопка «Открыть в VK Видео» откроет серию в новой вкладке.');
      else status('Видео с русским дубляжом ещё не добавлено. Выбери файл сцены или серии на устройстве.');
      $(clip.source && !source ? '.series-source' : '.series-file').focus({ preventScroll: true });
    },
  };
}
