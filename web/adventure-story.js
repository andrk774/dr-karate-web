import { SPEAKERS } from './story.js';

const line = (speaker, text, mood = 'think', cue = 'idle') => ({ speaker, name: SPEAKERS[speaker], text, mood, cue });

// Original scenes inspired by Fight Fighters (1x10), Bottomless Pit! (1x14)
// and Dungeons, Dungeons & More Dungeons (2x13). No episode dialogue copied.
export function getAdventureStory(mode, phase, { hero = 'dipper', enemy } = {}) {
  if (!['dipper', 'mabel'].includes(hero)) hero = 'dipper';
  const scene = { theme: mode, clip: phase === 'intro' ? mode : null, caption: mode === 'pinball' ? 'ХИЖИНА ЧУДЕС · СТАРЫЙ АВТОМАТ' : 'ХИЖИНА ЧУДЕС · ИГРОВОЙ СТОЛ',
    label: mode === 'pinball' ? 'Террор перекати-поле' : 'Подземелья и кубики' };
  if (mode === 'pinball' && phase === 'intro') scene.lines = [
    line('dipper', 'На автомате предупреждение: «Не наклонять». Даже для Гравити Фолз буквы выглядят подозрительно сердитыми.', 'worry', 'cabinet'),
    line('mabel', 'Я только посмотрю, почему внутри светится звёздочка. Ой… кажется, автомат посмотрел в ответ!', 'surprise', 'tilt'),
    line('dipper', 'Мэйбл, держись! Нас затягивает прямо на игровое поле!', 'surprise', 'pull'),
    line('mabel', 'Теперь мы внутри! Три шарика, три звезды и выход. Диппер, ты считай, а я буду очень громко подбадривать!', 'ready', 'inside'),
  ];
  if (mode === 'pinball' && phase === 'won') scene.lines = [
    line('dipper', 'Три тысячи! Замок открылся. Быстрее, пока автомат не придумал дополнительный уровень!', 'surprise', 'escape'),
    line('mabel', 'Ура! Мы снова нормального размера. И я больше никогда не буду наклонять… ладно, этот автомат точно.', 'happy', 'cabinet'),
  ];
  if (mode === 'dungeon' && phase === 'intro') scene.lines = [
    line('dipper', 'Пять комнат, кубики и древняя дверь. Кажется, сегодня правила игры придётся проверять на практике.', 'think', 'book'),
    line('mabel', 'Я выбираю приключение! И самый блестящий кубик. Он ведь приносит удачу?', 'happy', 'dice'),
    line('dipper', 'Бросок… Стой, фигурка двигается сама. Это уже не просто настольная игра!', 'surprise', 'summon'),
    line(hero, hero === 'mabel' ? 'План такой: мой ход, радуга, победа. Если не получится — зелье и новый план!' : 'Не торопимся. Сначала оценим броню врага, потом выберем атаку или защиту.', 'ready', 'ready'),
  ];
  if (mode === 'dungeon' && phase === 'encounter' && enemy) {
    scene.caption = 'КУБИК БРОШЕН · ПРОТИВНИК ОЖИВАЕТ';
    scene.lines = [
      line(hero, hero === 'mabel' ? 'Фигурка стала слишком большой для стола! Надеюсь, очередь всё ещё моя.' : 'Дверь открылась, и страж ожил. Проверим, соблюдает ли он очерёдность ходов.', 'surprise', 'summon'),
      { ...line(enemy.art, enemy.art === 'dr-karate' ? 'Ключ получит тот, кто умеет не только атаковать. Подготовься к последнему испытанию!' : 'Комната под охраной. Покажи, на что способен твой кубик!', 'ready', 'ready'), name: enemy.name },
    ];
  }
  if (mode === 'dungeon' && ['won', 'lost'].includes(phase)) scene.lines = phase === 'won' ? [
    line(hero, hero === 'mabel' ? 'Ключ наш! Официально объявляю себя королевой подземелья и заслуженного перекуса.' : 'Ключ найден. Запишу маршрут в дневник — следующий поход будет проще.', 'happy', 'reward'),
    line(hero === 'mabel' ? 'dipper' : 'mabel', 'Возвращаемся домой. А кубики пока уберём в коробку. В очень крепкую коробку.', 'happy', 'book'),
  ] : [line(hero, 'На этот раз не повезло. Отдохнём и попробуем другой маршрут — с зельями и подготовкой.', 'worry', 'book')];
  if (!scene.lines) throw new RangeError('Unknown adventure scene');
  return scene;
}
