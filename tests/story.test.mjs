import test from 'node:test';
import assert from 'node:assert/strict';
import { Dialogue, getStory, SPEAKERS } from '../web/story.js';
import { HEROES, LEVELS } from '../web/campaign.js';
import { clipRange } from '../web/series-clips.js';

test('video excerpt boundaries reject invalid times and allow the entire file', () => {
  assert.deepEqual(clipRange('1.5', '3', 10), { start: 1.5, end: 3 });
  assert.deepEqual(clipRange(0, '', 10), { start: 0, end: 10 });
  for (const [start, end, duration] of [[-1, 3, 10], [3, 2, 10], [3, 3, 10], [0, 11, 10],
    [10, null, 10], [NaN, 2, 10], [0, null, Infinity], [0, null, 0]]) assert.equal(clipRange(start, end, duration), null);
});

test('each level has an introduction and ending including the selected hero', () => {
  for (const level of LEVELS) for (const phase of ['intro', 'outro']) for (const hero of HEROES) {
    const scene = getStory(level.id, phase, hero.id);
    assert.ok(scene.caption.length > 0);
    assert.ok(scene.lines.length >= 3);
    assert.ok(scene.lines.some(line => line.speaker === hero.id));
    for (const line of scene.lines) {
      assert.ok(SPEAKERS[line.speaker]); assert.equal(typeof line.text, 'string');
      assert.ok(line.text.length > 10); assert.ok(line.text.length < 180);
    }
  }
});
test('dialogue waits for reading; first press reveals, second advances', () => {
  const lines = getStory('forest', 'intro').lines;
  const d = new Dialogue(lines);
  assert.equal(d.visible, '');
  d.tick(.1); assert.ok(d.visible.length > 0 && !d.revealed);
  d.next(); assert.equal(d.visible, lines[0].text); assert.equal(d.index, 0);
  for (let i = 0; i < 300; i++) d.tick(.1);
  assert.equal(d.index, 0, 'reading never times out');
  d.next(); assert.equal(d.index, 1); assert.equal(d.visible, '');
  while (!d.done) d.next();
  assert.equal(d.index, lines.length - 1); assert.equal(d.next(), false);
});
test('reduced motion shows complete text immediately, instances are independent', () => {
  const a = new Dialogue(getStory('rift', 'outro', 'mabel').lines, true);
  const b = new Dialogue(getStory('forest', 'intro', 'rumble').lines);
  assert.ok(a.revealed); a.next(); assert.equal(a.index, 1); assert.equal(b.index, 0);
  assert.equal(b.visible, '');
  assert.throws(() => getStory('missing', 'intro'), RangeError);
  assert.throws(() => new Dialogue([]), RangeError);
});
