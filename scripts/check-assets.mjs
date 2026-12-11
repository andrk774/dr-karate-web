import { readFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { FIGHTER_ART } from '../web/fighters.js';
import { SERIES_CLIPS } from '../web/series-clips.js';
import { VOICE_FILES } from '../web/voice-pack.js';
import { collectVoiceLines } from './export-voice-lines.mjs';
const root = new URL('../web/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('assets/sprites.json', root)));
for (const [key, data] of Object.entries(manifest)) {
  const png = await readFile(new URL(`assets/${data.file}`, root));
  assert.equal(png.subarray(1, 4).toString(), 'PNG', `PNG signature: ${key}`);
  assert.equal(png.readUInt32BE(16), data.width, `PNG width: ${key}`);
  assert.equal(png.readUInt32BE(20), data.height, `PNG height: ${key}`);
}
for (const file of ['narrator.js', 'voice-key.js', 'voice-pack.js', 'adventure-story.js', 'story-effects.js', 'series-player.js', 'series-clips.js']) {
  assert.ok((await stat(new URL(file, root))).size > 0, `Empty resource: ${file}`);
}
const voiceLines = collectVoiceLines();
assert.equal(Object.keys(VOICE_FILES).length, voiceLines.length, 'Every dialogue line needs a current recording');
for (const line of voiceLines) {
  const clip = VOICE_FILES[line.id];
  assert.equal(clip?.speaker, line.speaker, `Missing voice: ${line.id}`);
  assert.equal(clip.text, line.text, `Outdated voice: ${line.id}`);
  assert.ok(clip.file.startsWith('./assets/voices/ru/') && !clip.file.includes('..'));
  assert.ok((await stat(new URL(clip.file, root))).size > 1000, `Empty voice: ${line.id}`);
  assert.ok(clip.duration > .3 && clip.duration < 45, `Invalid voice duration: ${line.id}`);
}
for (const clip of Object.values(SERIES_CLIPS)) {
  for (const file of [clip.src, clip.poster].filter(Boolean)) {
    assert.ok((await stat(new URL(file, root))).size > 0, `Missing cutscene asset: ${file}`);
  }
}
const required = [];
for (let i = 0; i < 20; i++) { required.push(`0,${i}`, `4,${i}`); }
for (let i = 0; i < 11; i++) required.push(`3,${i}`);
for (let i = 0; i < 6; i++) required.push(`2,${i}`, `5,${i}`);
required.push('1,0', '6,0', '6,1');
for (const key of required) assert.ok(manifest[key], `Missing stage frame ${key}`);
for (const definition of FIGHTER_ART) {
  const png = await readFile(new URL(`assets/fighters/${definition.file}`, root));
  assert.equal(png.subarray(1, 4).toString(), 'PNG', `Fighter PNG: ${definition.id}`);
  assert.equal(png[25], 6, `RGBA transparency: ${definition.id}`);
  assert.equal(png.readUInt32BE(16) % 4, 0, `Four columns: ${definition.id}`);
  assert.equal(png.readUInt32BE(20) % 3, 0, `Three rows: ${definition.id}`);
  assert.equal(definition.anchors.length, 12, `Frame anchors: ${definition.id}`);
}
const stages = await readFile(new URL('assets/adventure/stages.png', root));
assert.equal(stages.readUInt32BE(20) % 3, 0, 'Three panorama rows');
for (const file of ['story.js', 'story-ui.js', 'story.css', 'dungeon.js', 'dungeon-ui.js', 'dungeon.css', 'pinball.js', 'pinball-ui.js', 'pinball.css', 'index.html', 'style.css', 'campaign.css', 'game.js', 'engine.js', 'fighters.js', 'campaign.js', 'world.js', 'favicon.svg', 'assets/DrKarate1.mp3', 'assets/DrKarate2.mp3', 'assets/adventure/map.png', 'assets/adventure/stages.png']) {
  assert.ok((await stat(new URL(file, root))).size > 0, `Empty resource: ${file}`);
}
console.log(`Verified ${required.length} stage frames, ${FIGHTER_ART.length} RGBA fighter sheets, ${voiceLines.length} dialogue recordings, campaign art and all page/audio resources.`);
