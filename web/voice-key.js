// Stable asset names; the manifest also checks the full text to reject stale clips.
export function voiceLineId({ speaker, text }) {
  let hash = 2166136261;
  for (const char of `${speaker}\n${text}`) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
  return `${speaker}-${hash.toString(16).padStart(8, '0')}`;
}
