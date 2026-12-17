import * as THREE from 'three';
import { vox } from '../voxel/mesher';
import { mesh } from '../render/renderer';
import { buildDragon, GLOW } from './build';
import { panes, split, regions, type Rect } from './view';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';
import { clamp } from '../core/math';
import type { Workable } from './stations';
import type { Chef } from './chef';

// Close-up minigames that open in the player's own half of the tablet. Input comes in as local coordinates
// u, v in -1..1 (already turned to face that player: v = +1 is the far edge of their half, away from them).

type Who = 'red' | 'blue';
export interface Game {
  who: Who; chef: Chef; station: Workable; scene: THREE.Scene; camera: THREE.PerspectiveCamera; done: boolean; result: number | null;
  ui: HTMLDivElement; t: number;
  pointer(type: 'down' | 'move' | 'up', u: number, v: number): void;
  update(dt: number, time: number): void;
  log: string[];
}
export const games: { red: Game | null; blue: Game | null } = { red: null, blue: null };
export const gameLog: { t: number; who: Who; game: string; event: string; q?: number }[] = [];
const note = (g: Game, event: string, q?: number) => { gameLog.push({ t: +(performance.now() / 1000).toFixed(2), who: g.who, game: g.station.game, event, q }); if (gameLog.length > 100) gameLog.shift(); };

function baseScene(bg: number) {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(bg);
  sc.add(new THREE.HemisphereLight(0xffe2bd, 0x2a2238, 1.0));
  const key = new THREE.DirectionalLight(0xffd3a0, 1.6); key.position.set(-3, 8, 4); sc.add(key);
  return sc;
}
function makeUI(who: Who) {
  const d = document.createElement('div'); d.className = 'mg-ui ' + who;
  d.innerHTML = '<div class="mg-say"></div><div class="mg-bar"><i class="zone"></i><b></b></div>';
  document.body.appendChild(d); return d;
}
function placeUI(g: Game, r: Rect) {
  const s = g.ui.style;
  s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px';
  s.opacity = r.h > 40 ? '1' : '0';
}
const say = (g: Game, t: string) => { const e = g.ui.querySelector('.mg-say')!; if (e.textContent !== t) e.textContent = t; };
function bar(g: Game, k: number | null, zone?: [number, number]) {
  const b = g.ui.querySelector('.mg-bar') as HTMLElement;
  b.style.display = k === null ? 'none' : 'block';
  if (k === null) return;
  (b.querySelector('b') as HTMLElement).style.width = `${clamp(k, 0, 1) * 100}%`;
  const z = b.querySelector('.zone') as HTMLElement;
  if (zone) { z.style.display = 'block'; z.style.left = `${zone[0] * 100}%`; z.style.width = `${(zone[1] - zone[0]) * 100}%`; } else z.style.display = 'none';
}
function camFor(who: Who, pos: THREE.Vector3, look: THREE.Vector3) {
  const c = new THREE.PerspectiveCamera(38, 2, 0.1, 100);
  // Red looks from their edge; Blue sits opposite, so their view is turned half way round
  // (the same shot, rolled 180 degrees on screen, so it reads the right way up from the far edge)
  c.up.set(0, who === 'blue' ? -1 : 1, 0);
  c.position.copy(pos); c.lookAt(look);
  return c;
}

// ---------------------------------------------------------------- grill flip
function flipGame(who: Who, chef: Chef, st: Workable): Game {
  const sc = baseScene(0x22140e);
  const grate = mesh(vox(24, 2, 16, 0.12, (x, y, z) => (y === 1 ? (x % 3 === 0 ? 0x3a3840 : null) : ((x * 3 + z * 5) % 4 === 0 ? 0xffd27a : (x + z) % 3 === 0 ? 0xff7a2a : 0xd0441c)), [12, 0, 8], false), GLOW, false, false);
  sc.add(grate);
  const stone = mesh(vox(30, 3, 22, 0.12, (x, y, z) => (x < 3 || x > 26 || z < 3 || z > 18 ? ((x + z + y) % 3 ? 0x8d8a92 : 0x6f6b76) : null), [15, 3, 11]));
  stone.position.y = 0.24; sc.add(stone);
  const fire = new THREE.PointLight(0xff8a3a, 3, 8, 1.5); fire.position.set(0, 1, 0); sc.add(fire);
  const pattyMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.7 });
  const patty = mesh(vox(9, 2, 9, 0.13, (x, y, z) => (Math.hypot(x - 4, z - 4) < 4.4 ? (y === 1 && x % 2 === 0 ? 0xbbbbbb : 0xffffff) : null), [4.5, 1, 4.5]), pattyMat);
  const pg = new THREE.Group(); pg.add(patty); pg.position.set(0, 0.42, 0); sc.add(pg);
  // the dragon, side on, its head at the edge of the grill
  const drag = buildDragon(0.16); drag.position.set(-2.4, 0.3, -0.9); drag.rotation.y = 0.5; sc.add(drag);
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb03a : 0xff6a2a })); f.visible = false; sc.add(f); flames.push(f); }
  const RAW = new THREE.Color(0xd9605a), GOLD = new THREE.Color(0xb0682e), DARK = new THREE.Color(0x3a2216);
  const sides = [0, 0];
  let phase: 'wake' | 'cook' | 'flip' | 'end' = 'wake', side = 0, flipT = 0, endT = 0, breath = 0;
  const camera = camFor(who, new THREE.Vector3(-0.5, 4.6, 4.4), new THREE.Vector3(-0.5, 0.2, 0.1));
  const g: Game = {
    who, chef, station: st, scene: sc, camera, done: false, result: null, ui: makeUI(who), t: 0, log: [],
    pointer(type) {
      if (type !== 'down') return;
      if (phase === 'wake') { phase = 'cook'; breath = 1; sfx.whoosh(); note(g, 'wake'); }
      else if (phase === 'cook') {
        // flip now: the score is how close this side was to golden
        phase = 'flip'; flipT = 0; sfx.pop(); note(g, 'flip', +sides[side].toFixed(2));
      }
    },
    update(dt, time) {
      g.t += dt;
      const d = sides[side];
      if (phase === 'cook') {
        sides[side] = d + dt * 0.32;
        if (sides[side] > 1.6) { phase = 'flip'; flipT = 0; sfx.pop(); note(g, 'auto-flip', 1.6); }   // too long: it flips itself
        if (Math.random() < dt * 14) sfx.sizzle(0.8);
      }
      if (phase === 'flip') {
        flipT += dt;
        const k = Math.min(1, flipT / 0.45);
        pg.position.y = 0.42 + Math.sin(k * Math.PI) * 1.1; pg.rotation.x = (side + k) * Math.PI;
        if (k >= 1) { if (side === 0) { side = 1; phase = 'cook'; } else { phase = 'end'; endT = 0; finish(); } }
      }
      // colour: the side facing down cooks; we see the top side, and the cooked side after a flip
      const shown = phase === 'flip' ? sides[side] : (side === 0 ? 0 : sides[0]);
      const top = shown < 0.9 ? RAW.clone().lerp(GOLD, shown / 0.9) : GOLD.clone().lerp(DARK, clamp((shown - 0.9) / 0.7, 0, 1));
      pattyMat.color.copy(top);
      // dragon breath
      breath = Math.max(0, breath - dt * 0.5);
      const fireOn = phase === 'cook' || phase === 'flip';
      const head = (drag.userData as any).head as THREE.Object3D;
      head.rotation.z = phase === 'wake' ? Math.sin(time * 1.3) * 0.05 - 0.1 : -0.3 + Math.sin(time * 9) * 0.06;
      flames.forEach((f, i) => {
        f.visible = fireOn;
        const u = ((time * 1.6 + i / flames.length) % 1);
        f.position.set(-1.5 + u * 1.6 + Math.sin(i * 7 + time * 8) * 0.08, 0.6 - u * 0.25 + Math.sin(i * 3 + time * 11) * 0.06, -0.5 + u * 0.5);
        f.scale.setScalar(1.6 - u);
      });
      fire.intensity = fireOn ? 3 + Math.sin(time * 13) * 0.4 : 1.2;
      if (phase === 'end') { endT += dt; pg.position.y = 0.42 + Math.min(1, endT * 2) * 0.3; if (endT > 0.9) g.done = true; }
      if (phase === 'wake') { say(g, 'Tap to wake the dragon!'); bar(g, null); }
      else if (phase === 'cook') { say(g, sides[side] < 0.7 ? 'Sizzling… wait for golden' : sides[side] <= 1.1 ? 'Golden! Tap to flip!' : 'Tap to flip!'); bar(g, sides[side] / 1.6, [0.7 / 1.6, 1.1 / 1.6]); }
      else if (phase === 'end') say(g, g.result! > 0.85 ? 'Perfect patty!' : g.result! > 0.6 ? 'Nicely grilled!' : 'A bit crispy, still tasty!');
    },
  };
  function finish() {
    const score = (s: number) => clamp(1 - Math.abs(s - 0.9) * 1.6, 0.3, 1);
    g.result = (score(sides[0]) + score(sides[1])) / 2;
    note(g, 'done', +g.result.toFixed(2)); sfx.yay(chef.pitch);
  }
  return g;
}

// ---------------------------------------------------------------- potion stir
function stirGame(who: Who, chef: Chef, st: Workable): Game {
  const sc = baseScene(0x10182a);
  const R = 1.6;
  const rim = mesh(vox(36, 4, 36, 0.11, (x, y, z) => { const d = Math.hypot(x - 17.5, z - 17.5); return d < 17.5 && d > 14.2 ? ((x + z + y) % 3 ? 0xb6b1bd : 0x9a95a3) : null; }, [18, 2, 18]));
  sc.add(rim);
  const liqMat = new THREE.MeshBasicMaterial({ color: 0x4fd8e8 });
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(R, 40), liqMat); liquid.rotation.x = -Math.PI / 2; liquid.position.y = 0.05; sc.add(liquid);
  // a swirl drawn on top that turns as you stir
  const swirlCanvas = document.createElement('canvas'); swirlCanvas.width = swirlCanvas.height = 256;
  const sg = swirlCanvas.getContext('2d')!; sg.strokeStyle = 'rgba(255,255,255,0.55)'; sg.lineWidth = 10; sg.lineCap = 'round';
  for (let a = 0; a < 3; a++) { sg.beginPath(); for (let i = 0; i < 60; i++) { const t = i / 60, r = 20 + t * 100, an = a * 2.1 + t * 5; sg.lineTo(128 + Math.cos(an) * r, 128 + Math.sin(an) * r); } sg.stroke(); }
  const swirlTex = new THREE.CanvasTexture(swirlCanvas);
  const swirl = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 40), new THREE.MeshBasicMaterial({ map: swirlTex, transparent: true }));
  swirl.rotation.x = -Math.PI / 2; swirl.position.y = 0.07; sc.add(swirl);
  const glow = new THREE.PointLight(0x5fd8ff, 3, 6, 1.5); glow.position.set(0, 1.2, 0); sc.add(glow);
  const spoon = mesh(vox(2, 22, 2, 0.08, (_x, y) => (y < 3 ? 0xc79a62 : 0x9a6a3e), [1, 0, 1]));
  const sp = new THREE.Group(); sp.add(spoon); spoon.rotation.x = 0.25; sc.add(sp);
  const bubbles: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd6f6 })); b.visible = false; sc.add(b); bubbles.push(b); }
  const C0 = new THREE.Color(0x4fd8e8), C1 = new THREE.Color(0x9a7cf0), C2 = new THREE.Color(0xe05ad8);
  let down = false, lastA: number | null = null, turned = 0, endT = 0, ang = 0, sx = 0.6, sz = 0;
  const NEED = Math.PI * 2 * 3.5;
  const camera = camFor(who, new THREE.Vector3(0, 6.4, 2.4), new THREE.Vector3(0, 0, 0.35));
  const g: Game = {
    who, chef, station: st, scene: sc, camera, done: false, result: null, ui: makeUI(who), t: 0, log: [],
    pointer(type, u, v) {
      if (type === 'up') { down = false; lastA = null; return; }
      down = true;
      // local coordinates to a point on the liquid (u: right, v: away from the player)
      const x = u * 2.4, z = -v * 1.5;
      sx = clamp(x, -R, R); sz = clamp(z, -R, R);
      const r = Math.hypot(x, z);
      if (r < 0.25 || endT > 0) { lastA = null; return; }
      const a = Math.atan2(z, x);
      if (lastA !== null) { let da = a - lastA; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; turned += Math.abs(da); ang += da; }
      lastA = a;
      if (type === 'down') note(g, 'stir-start');
    },
    update(dt, time) {
      g.t += dt;
      const k = clamp(turned / NEED, 0, 1);
      liqMat.color.copy(k < 0.5 ? C0.clone().lerp(C1, k * 2) : C1.clone().lerp(C2, (k - 0.5) * 2));
      swirl.rotation.z = -ang;
      sp.position.set(sx, 0, sz);
      sp.rotation.y = Math.atan2(sx, sz);
      const fizz = endT > 0 ? 1 : k;
      bubbles.forEach((b, i) => {
        const u = (time * (0.6 + (i % 5) * 0.15) + i * 0.37) % 1;
        b.visible = u < fizz;
        const an = i * 2.4 + time * 0.3, rr = (i % 7) / 7 * R * 0.9;
        b.position.set(Math.cos(an) * rr, 0.08 + u * (endT > 0 ? 1.5 : 0.5), Math.sin(an) * rr);
      });
      glow.color.copy(liqMat.color); glow.intensity = 2.5 + k * 2;
      if (down && Math.random() < dt * 6) sfx.roll(0.8);
      if (k >= 1 && endT === 0) { endT = 0.0001; g.result = 1; sfx.pop(); setTimeout(() => sfx.yay(chef.pitch), 120); note(g, 'done', 1); }
      if (endT > 0) { endT += dt; if (endT > 1.1) g.done = true; }
      say(g, endT > 0 ? 'Fizzy! Potion ready!' : turned < 0.5 ? 'Stir round and round!' : k < 0.7 ? 'Keep stirring…' : 'Almost fizzing!');
      bar(g, k);
    },
  };
  return g;
}

// ---------------------------------------------------------------- open / close / route
export function openGame(chef: Chef, st: Workable) {
  const who: Who = chef.i === 0 ? 'red' : 'blue';
  if (games[who]) return null;
  const g = st.game === 'flip' ? flipGame(who, chef, st) : stirGame(who, chef, st);
  games[who] = g; panes[who] = g;
  if (who === 'red') split.wantRed = 1; else split.wantBlue = 1;
  st.busyBy = chef.i; chef.busy = st.id; chef.ctrl = false;
  chef.face(st.x, st.z);
  note(g, 'open');
  emit('minigame:open', { who, game: st.game });
  return g;
}
function closeGame(g: Game) {
  const who = g.who;
  if (g.result !== null) g.station.finish(g.result);
  g.station.busyBy = null; g.chef.busy = null; g.chef.celebrate = 0.8;
  if (who === 'red') split.wantRed = 0; else split.wantBlue = 0;
  g.ui.remove();
  games[who] = null;
  // the pane stays until the half has slid shut
  setTimeout(() => { if (!games[who]) panes[who] = null; }, 600);
  note(g, 'close', g.result ?? undefined);
  emit('minigame:close', { who, game: g.station.game, q: g.result });
}
export function updateGames(dt: number, time: number) {
  const R = regions();
  for (const who of ['red', 'blue'] as const) {
    const g = games[who]; if (!g) continue;
    g.update(dt, time);
    placeUI(g, R[who]);
    if (g.done) closeGame(g);
  }
}
/** screen point -> that half's local coordinates, turned to face its player */
export function localUV(who: Who, x: number, y: number) {
  const r = regions()[who];
  let u = (x - r.x) / r.w * 2 - 1, v = 1 - (y - r.y) / r.h * 2;
  if (who === 'blue') { u = -u; v = -v; }
  return { u, v };
}
export function regionAt(x: number, y: number): Who | 'kitchen' {
  const R = regions();
  if (R.red.h > 1 && y >= R.red.y) return 'red';
  if (R.blue.h > 1 && y < R.blue.y + R.blue.h) return 'blue';
  return 'kitchen';
}
