// Procedural stage props share the game's canvas art; no additional downloads.
export function drawStoryEffects(canvas, theme, cue, time, reducedMotion) {
  const c = canvas.getContext('2d'), t = reducedMotion ? 2 : time;
  c.clearRect(0, 0, 720, 280);
  const text = (value, x, y, size, color = '#fff0ba') => {
    c.font = `bold ${size}px monospace`; c.textAlign = 'center'; c.fillStyle = color; c.fillText(value, x, y);
  };
  if (theme === 'pinball') {
    c.fillStyle = '#d89c4b'; c.beginPath(); c.arc(360, 120, 85, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(360, 146);
    if (cue === 'tilt' && !reducedMotion) c.rotate(Math.sin(Math.min(t, 1) * 20) * .07 * Math.max(0, 1 - t));
    c.fillStyle = '#422f35'; c.strokeStyle = '#e8b963'; c.lineWidth = 5;
    c.fillRect(-75, -104, 150, 200); c.strokeRect(-75, -104, 150, 200);
    text('TUMBLEWEED', 0, -80, 17); text('TERROR', 0, -60, 18);
    const glow = c.createRadialGradient(0, 0, 8, 0, 0, 66);
    glow.addColorStop(0, '#fff8bf'); glow.addColorStop(.45, '#e6b354'); glow.addColorStop(1, '#55373f');
    c.fillStyle = glow; c.fillRect(-60, -45, 120, 115);
    text(cue === 'escape' ? 'ВЫХОД' : '★ ★ ★', 0, -13, 21, '#694030');
    c.strokeStyle = '#693e30'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(-40, 53); c.lineTo(-8, 63); c.moveTo(40, 53); c.lineTo(8, 63); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(Math.sin(t * 2) * 35, 20 + Math.cos(t * 3) * 18, 6, 0, 7); c.fill(); c.restore();
    if (['pull', 'escape'].includes(cue)) {
      c.strokeStyle = '#ffe9a0'; c.lineWidth = 3;
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8 + t * .3, r = 35 + (t * 80 + i * 13) % 160;
        c.beginPath(); c.moveTo(360 + Math.cos(a) * r, 140 + Math.sin(a) * r * .6);
        c.lineTo(360 + Math.cos(a) * (r + 18), 140 + Math.sin(a) * (r + 18) * .6); c.stroke();
      }
    }
  }
  if (theme === 'dungeon') {
    c.fillStyle = '#342d50'; c.fillRect(260, 220, 200, 12);
    c.fillStyle = '#f3d99c'; c.strokeStyle = '#93632e'; c.lineWidth = 4;
    for (const x of [282, 360]) { c.fillRect(x, 177, 78, 39); c.strokeRect(x, 177, 78, 39); }
    c.save(); c.translate(360, 113 + (reducedMotion ? 0 : Math.sin(t * 3) * 5));
    if (['dice', 'summon'].includes(cue)) c.rotate(Math.max(0, 1 - t / 1.1) * Math.PI * 3);
    const r = 44; c.beginPath();
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fillStyle = '#7854a8'; c.strokeStyle = '#f4d388'; c.lineWidth = 3; c.fill(); c.stroke();
    text(cue === 'reward' ? '★' : ['dice', 'summon'].includes(cue) && t < 1.1 ? String(1 + Math.floor(t * 24) % 20) : 'd20', 0, 10, 24);
    c.restore();
    if (['summon', 'ready', 'reward'].includes(cue)) {
      c.strokeStyle = '#c9a5ef'; c.lineWidth = 3; c.beginPath(); c.ellipse(530, 248, 70, 13, 0, 0, 7); c.stroke();
      for (let i = 0; i < 12; i++) { const a = i * 2.4 + t; text('✦', 530 + Math.sin(a) * 73, 235 - (i * 23 + t * 35) % 180, 12, '#e4c5ff'); }
    }
  }
  if (theme === 'arcade') {
    c.fillStyle = '#121b2b60';
    for (let y = 0; y < 280; y += 5) c.fillRect(0, y, 720, 1);
    text('VS', 360, 132, 54, '#ffd97f'); text('ДОДЗЁ · ИСПЫТАНИЕ', 360, 162, 12);
  }
}
