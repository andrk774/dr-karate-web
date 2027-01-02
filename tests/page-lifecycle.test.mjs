import test from 'node:test';
import assert from 'node:assert/strict';
import { bindPageLifecycle } from '../web/page-lifecycle.js';

test('pagehide, cancelled focus, and BFCache clear input without automatic resume', () => {
  const win = new EventTarget(), doc = new EventTarget();
  let pressed = true, paused = false, refreshes = 0;
  const dispose = bindPageLifecycle(win, doc, () => { pressed = false; paused = true; }, () => refreshes++);
  for (const event of ['blur', 'pagehide', 'pageshow']) {
    pressed = true; paused = false; win.dispatchEvent(Object.assign(new Event(event), { persisted: true }));
    assert.equal(pressed, false); assert.equal(paused, true);
  }
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); assert.equal(paused, true);
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); assert.equal(paused, true);
  assert.equal(refreshes, 3);
  dispose(); paused = false; win.dispatchEvent(new Event('pagehide')); assert.equal(paused, false);
});

test('initial pageshow refreshes without suspending a game started before load', () => {
  const win = new EventTarget(), doc = new EventTarget();
  let pauses = 0, refreshes = 0;
  const dispose = bindPageLifecycle(win, doc, () => pauses++, () => refreshes++);
  const show = persisted => win.dispatchEvent(Object.assign(new Event('pageshow'), {persisted}));
  show(false);
  assert.equal(pauses, 0);
  assert.equal(refreshes, 1);
  show(true);
  assert.equal(pauses, 1);
  assert.equal(refreshes, 2);
  dispose();
  show(true);
  assert.equal(pauses, 1);
  assert.equal(refreshes, 2);
});
