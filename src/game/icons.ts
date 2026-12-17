import type { Kind } from './items';

// Little picture icons for order bubbles and tickets, drawn on a 2D canvas (no image files).
export function drawIcon(g: CanvasRenderingContext2D, k: Kind, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s / 52, s / 52); g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#3b2416';
  const blob = (path: () => void, fill: string) => { g.beginPath(); path(); g.fillStyle = fill; g.fill(); g.stroke(); };
  if (k === 'burger') {
    blob(() => { g.moveTo(6, 24); g.quadraticCurveTo(26, -2, 46, 24); g.closePath(); }, '#e7b465');
    g.fillStyle = '#fff3c8'; for (const [a, b] of [[18, 14], [28, 11], [36, 16]]) g.fillRect(a, b, 3, 2);
    blob(() => { g.rect(5, 24, 42, 5); }, '#ffc93a');
    blob(() => { g.rect(6, 29, 40, 7); }, '#7a4228');
    blob(() => { g.moveTo(4, 36); for (let i = 0; i <= 8; i++) g.lineTo(4 + i * 5.5, 36 + (i % 2 ? 4 : 0)); g.lineTo(48, 38); g.closePath(); }, '#6fcf5a');
    blob(() => { g.moveTo(7, 40); g.lineTo(45, 40); g.quadraticCurveTo(45, 47, 38, 47); g.lineTo(14, 47); g.quadraticCurveTo(7, 47, 7, 40); }, '#d9a259');
  } else if (k === 'fries') {
    g.fillStyle = '#f6c445';
    for (const [a, b] of [[14, 6], [20, 3], [26, 5], [32, 2], [38, 7]]) { g.beginPath(); g.rect(a, b, 5, 24); g.fill(); g.stroke(); }
    blob(() => { g.moveTo(9, 20); g.lineTo(43, 20); g.lineTo(39, 48); g.lineTo(13, 48); g.closePath(); }, '#5aa7e8');
    g.fillStyle = '#ffe27a'; star(g, 26, 33, 6);
  } else if (k === 'potion') {
    blob(() => { g.rect(21, 4, 10, 6); }, '#8a5a2a');
    blob(() => { g.moveTo(21, 10); g.lineTo(31, 10); g.lineTo(31, 18); g.quadraticCurveTo(46, 24, 44, 36); g.quadraticCurveTo(42, 48, 26, 48); g.quadraticCurveTo(10, 48, 8, 36); g.quadraticCurveTo(6, 24, 21, 18); g.closePath(); }, '#c7eef5');
    g.beginPath(); g.moveTo(10, 32); g.quadraticCurveTo(26, 28, 42, 32); g.quadraticCurveTo(42, 46, 26, 46); g.quadraticCurveTo(10, 46, 10, 32); g.fillStyle = '#e05ad8'; g.fill();
    g.fillStyle = '#ffd6f6'; for (const [a, b, r] of [[20, 38, 2.5], [30, 35, 2], [26, 42, 1.6]]) { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); }
  } else {
    g.fillStyle = '#ccc'; g.beginPath(); g.arc(26, 26, 18, 0, 7); g.fill(); g.stroke();
  }
  g.restore();
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
/** an icon as an <svg>-free data URL, for the HTML recipe strip */
export function iconURL(k: Kind, s = 64) {
  const c = document.createElement('canvas'); c.width = c.height = s; drawIcon(c.getContext('2d')!, k, 0, 0, s); return c.toDataURL();
}
