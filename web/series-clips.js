// Add a prepared Russian-dubbed clip here once its video file is supplied.
// Paths are relative to web/. Null means no episode footage is bundled.
export const SERIES_CLIPS = Object.freeze({
  fighters: { title: 'Рамбл и Доктор Карате', episode: '1 сезон · 10 серия · Беги или сражайся',
    note: 'Сцена у игрового автомата с Рамблом и Доктором Карате.', src: null, start: 0, end: null,
    source: { url: 'https://vkvideo.ru/video-192371408_456243359',
      note: 'Полная серия. Встроенный плеер VK при проверке сообщил «Видео недоступно».' } },
  pinball: { title: 'Террор перекати-поле', episode: '1 сезон · 14 серия · Бездна!',
    note: 'Нужна история Зуса о попадании в пинбол.', src: null, start: 0, end: null },
  dungeon: { title: 'Подземелья и кубики', episode: '2 сезон · 13 серия · Подземелья, подземелья и ещё подземелья',
    note: 'Нужна сцена настольной игры или появления её персонажей.', src: null, start: 0, end: null },
});

export function clipRange(start, end, duration) {
  const from = Number(start), to = end === '' || end === null ? duration : Number(end);
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(from) || !Number.isFinite(to) ||
    from < 0 || from >= duration || to <= from || to > duration) return null;
  return { start: from, end: to };
}
