// Paths are relative to web/. Null means this scene has no bundled episode clip.
// Source and edit details: docs/cutscenes.md.
export const SERIES_CLIPS = Object.freeze({
  fighters: { title: 'Рамбл и Доктор Карате', episode: '1 сезон · 10 серия · Боевые бойцы',
    note: 'У игрового автомата · русский дубляж · 23 секунды. После просмотра начнётся бой.',
    src: './assets/cutscenes/fighters-ru.mp4', poster: './assets/cutscenes/fighters-ru.jpg', start: 0, end: null },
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
