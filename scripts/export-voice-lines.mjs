import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getStory } from '../web/story.js';
import { getAdventureStory } from '../web/adventure-story.js';
import { LEVELS, HEROES } from '../web/campaign.js';
import { ROOMS } from '../web/dungeon.js';
import { voiceLineId } from '../web/voice-key.js';

export function collectVoiceLines() {
  const lines = new Map();
  function add(scene, location) {
    for (const line of scene.lines) {
      const id = voiceLineId(line), existing = lines.get(id);
      if (existing && (existing.speaker !== line.speaker || existing.text !== line.text)) throw new Error(`Voice ID collision: ${id}`);
      if (existing) { if (!existing.scenes.includes(location)) existing.scenes.push(location); }
      else lines.set(id, { id, speaker: line.speaker, text: line.text, mood: line.mood, scenes: [location] });
    }
  }
  for (const level of LEVELS) for (const phase of ['intro', 'outro']) for (const hero of HEROES) {
    add(getStory(level.id, phase, hero.id), `campaign/${level.id}/${phase}`);
  }
  for (const hero of ['dipper', 'mabel']) {
    for (const phase of ['intro', 'won']) add(getAdventureStory('pinball', phase, { hero }), `pinball/${phase}`);
    for (const phase of ['intro', 'won', 'lost']) add(getAdventureStory('dungeon', phase, { hero }), `dungeon/${phase}`);
    for (const room of ROOMS.flat().filter(r => r.enemy)) add(getAdventureStory('dungeon', 'encounter', { hero, enemy: room.enemy }), `dungeon/${room.id}`);
  }
  return [...lines.values()];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lines = collectVoiceLines();
  const file = path.resolve(process.argv[2] || '.qa/voice-lines.json');
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ version: 1, lines }, null, 2) + '\n');
  const counts = {};
  for (const line of lines) counts[line.speaker] = (counts[line.speaker] || 0) + 1;
  console.log(`Exported ${lines.length} unique lines: ${JSON.stringify(counts)}`);
}
