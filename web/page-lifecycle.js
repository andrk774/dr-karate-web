// Keep a game suspended after returning from BFCache; only the player resumes it.
export function bindPageLifecycle(window, document, suspend, refresh) {
  const hidden = () => { if (document.hidden) suspend(); refresh(); };
  const restored = event => { if (event.persisted) suspend(); refresh(); };
  const handlers = [[window, 'blur', suspend], [window, 'pagehide', suspend],
    [window, 'pageshow', restored], [document, 'visibilitychange', hidden]];
  for (const [target, event, handler] of handlers) target.addEventListener(event, handler);
  return () => { for (const [target, event, handler] of handlers) target.removeEventListener(event, handler); };
}
