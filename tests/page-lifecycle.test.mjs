import test from 'node:test';
import assert from 'node:assert/strict';
import { bindPageLifecycle } from '../web/page-lifecycle.js';

test('pagehide, cancelled focus, and BFCache clear input without automatic resume', () => {
  const win = new EventTarget(), doc = new EventTarget();
  let pressed = true, paused = false, refreshes = 0;
  const dispose = bindPageLifecycle(win, doc, () => { pressed = false; paused = true; }, () => refreshes++);
  for (const event of ['blur', 'pagehide', 'pageshow']) {
    pressed = true; paused = false; win.dispatchEvent(new Event(event));
    assert.equal(pressed, false); assert.equal(paused, true);
  }
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); assert.equal(paused, true);
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); assert.equal(paused, true);
  assert.equal(refreshes, 3);
  dispose(); paused = false; win.dispatchEvent(new Event('pagehide')); assert.equal(paused, false);
});
