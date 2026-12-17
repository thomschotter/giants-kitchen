import * as THREE from 'three';
import { CH } from '../config';
import { unlockAudio, sfx } from '../audio/sfx';
import { chefs, Chef } from './chef';
import { kitchenCam, regions } from './view';
import { games, regionAt, localUV, openGame } from './minigames';
import { items, slots, nearestSlot, Item, type Slot } from './items';
import { crates, takeFromCrate, workables } from './stations';
import { CRATE_HX, CRATE_HZ } from './layout';
import { puff } from '../fx/particles';
import { emit } from '../core/events';

// Every finger is tracked on its own. A finger in the restaurant drives one cook; a finger in a player's minigame
// half plays that minigame. Resting a finger picks up or starts work; lifting it puts down; a flick tosses.

interface Drive { kind: 'kitchen'; c: Chef; x: number; y: number; vx: number; vz: number; vt: number; mt: number; rested: boolean; wx: number; wz: number }
interface Play { kind: 'game'; who: 'red' | 'blue' }
const fingers = new Map<number, Drive | Play>();
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CH * 0.6);
let el: HTMLElement;
let onFirst: (() => void) | null = null;
export const onFirstTouch = (f: () => void) => { onFirst = f; };
export const actionLog: { t: number; cook: number; what: string; kind?: string; where?: string }[] = [];
const act = (c: Chef, what: string, kind?: string, where?: string) => { actionLog.push({ t: +(performance.now() / 1000).toFixed(2), cook: c.i, what, kind, where }); if (actionLog.length > 300) actionLog.shift(); };

export function toWorld(x: number, y: number, out = new THREE.Vector3()) {
  const r = regions().kitchen;
  ndc.set(((x - r.x) / r.w) * 2 - 1, -((y - r.y) / r.h) * 2 + 1);
  ray.setFromCamera(ndc, kitchenCam);
  if (!ray.ray.intersectPlane(plane, out)) out.set(0, 0, 0);
  return out;
}
export function toScreen(x: number, y: number, z: number) {
  const r = regions().kitchen, v = new THREE.Vector3(x, y, z).project(kitchenCam);
  return { x: r.x + (v.x + 1) / 2 * r.w, y: r.y + (1 - v.y) / 2 * r.h };
}
function pick(x: number, y: number): Chef | null {
  const driven = new Set([...fingers.values()].filter((f): f is Drive => f.kind === 'kitchen').map(f => f.c));
  const free = chefs.filter(c => !c.busy && !driven.has(c));
  if (!free.length) return null;
  let best: Chef | null = null, bd = Math.max(70, Math.min(innerWidth, innerHeight) * 0.12);
  for (const c of free) { const p = c.parts.root.position, s = toScreen(p.x, p.y, p.z); const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = c; } }
  if (best) return best;
  const mine = chefs.find(c => c.side === (y > innerHeight / 2 ? 1 : -1));
  if (mine && free.includes(mine)) return mine;
  return free[0];
}

function down(e: PointerEvent) {
  e.preventDefault();
  unlockAudio();
  if (onFirst) { const f = onFirst; onFirst = null; f(); }
  const reg = regionAt(e.clientX, e.clientY);
  try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  if (reg !== 'kitchen') {
    const g = games[reg]; if (!g) return;
    fingers.set(e.pointerId, { kind: 'game', who: reg });
    const { u, v } = localUV(reg, e.clientX, e.clientY); g.pointer('down', u, v);
    return;
  }
  const c = pick(e.clientX, e.clientY); if (!c) return;
  const w = toWorld(e.clientX, e.clientY);
  c.ctrl = true; c.target.set(w.x, 0, w.z);
  fingers.set(e.pointerId, { kind: 'kitchen', c, x: e.clientX, y: e.clientY, vx: 0, vz: 0, vt: e.timeStamp, mt: performance.now(), rested: false, wx: w.x, wz: w.z });
}
function move(e: PointerEvent) {
  const f = fingers.get(e.pointerId); if (!f) return;
  e.preventDefault();
  if (f.kind === 'game') { const g = games[f.who]; if (g) { const { u, v } = localUV(f.who, e.clientX, e.clientY); g.pointer('move', u, v); } return; }
  const dt = (e.timeStamp - f.vt) / 1000;
  if (dt > 0.004) {
    const a = toWorld(f.x, f.y, new THREE.Vector3()), b = toWorld(e.clientX, e.clientY, new THREE.Vector3());
    const k = Math.min(1, dt / 0.06);
    f.vx += ((b.x - a.x) / dt - f.vx) * k; f.vz += ((b.z - a.z) / dt - f.vz) * k; f.vt = e.timeStamp;
  }
  if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > 3) { f.mt = performance.now(); f.rested = false; }
  f.x = e.clientX; f.y = e.clientY;
}
function up(e: PointerEvent) {
  const f = fingers.get(e.pointerId); if (!f) return;
  fingers.delete(e.pointerId);
  if (f.kind === 'game') { const g = games[f.who]; if (g) { const { u, v } = localUV(f.who, e.clientX, e.clientY); g.pointer('up', u, v); } return; }
  const c = f.c; c.ctrl = false;
  if (!c.held || c.busy) return;
  const w = toWorld(e.clientX, e.clientY);
  const fresh = e.timeStamp - f.vt, speed = Math.hypot(f.vx, f.vz);
  lastRelease = { speed: +speed.toFixed(1), sinceMove: Math.round(fresh) };
  if (fresh < 200 && speed > 5 && toss(c, f.vx, f.vz)) return;
  putDown(c, w.x, w.z);
}
export let lastRelease = { speed: 0, sinceMove: 0 };
export function releaseAll() { for (const [, f] of fingers) if (f.kind === 'kitchen') f.c.ctrl = false; fingers.clear(); }

// ---------------------------------------------------------------- pick up, put down, work, toss
const REACH = 2.3;
function chooseSlot(c: Chef, it: Item, fx: number, fz: number) {
  const p = c.pos;
  // the spot nearest the finger, among the spots the cook can reach
  let best: Slot | null = null, bd = Infinity;
  for (const s of slots) {
    if (s.items.length >= s.cap || !s.accepts(it)) continue;
    if (Math.hypot(s.x - p.x, s.z - p.z) > REACH) continue;
    const d = Math.hypot(s.x - fx, s.z - fz); if (d < bd) { bd = d; best = s; }
  }
  return best;
}
function putDown(c: Chef, fx: number, fz: number) {
  const it = c.held!, p = c.pos;
  const best = chooseSlot(c, it, fx, fz);
  if (best) {
    it.toSlot(best); sfx.tap(); act(c, 'place', it.kind, best.id); emit('item:placed', { cook: c, item: it, slot: best.id });
    // putting a raw patty on the grill or a bottle at the fountain starts the minigame straight away
    const w = workables.find(w => w.slot === best);
    if (w && w.canWork() && w.busyBy === null) { openGame(c, w); act(c, 'work', w.game, w.id); }
    return;
  }
  const yaw = c.yaw;
  it.drop(p.x + Math.sin(yaw) * 0.7, 0.6, p.z + Math.cos(yaw) * 0.7);
  sfx.let(c.pitch); act(c, 'drop', it.kind);
}
type Pick = { kind: 'work'; w: (typeof workables)[number] } | { kind: 'item'; it: Item } | { kind: 'crate'; cr: (typeof crates)[number] };
function findPick(c: Chef, wx: number, wz: number, near = true): Pick | null {
  const p = c.pos, reach = (x: number, z: number, r: number) => !near || Math.hypot(x - p.x, z - p.z) < r;
  if (c.held) return null;
  // a station with work waiting: rest a finger on it to work it
  for (const w of workables) {
    if (w.busyBy !== null || !w.canWork()) continue;
    if (Math.hypot(w.x - wx, w.z - wz) < 1.7 && reach(w.x, w.z, REACH + 0.6)) return { kind: 'work', w };
  }
  // an item in a spot or on the floor
  let best: Item | null = null, bd = 1.4;
  for (const it of items) {
    if (it.state !== 'slot' && it.state !== 'loose') continue;
    if (it.slot?.locked?.()) continue;
    if (it.slot && /^(counter|window)/.test(it.slot.id)) continue;           // served food belongs to the customer
    const q = it.obj.position, d = Math.hypot(q.x - wx, q.z - wz);
    if (d < bd && reach(q.x, q.z, REACH)) { bd = d; best = it; }
  }
  if (best) return { kind: 'item', it: best };
  // a crate: a fresh ingredient
  for (const cr of crates) {
    if (Math.abs(wx - cr.x) < CRATE_HX + 0.5 && Math.abs(wz - cr.z) < CRATE_HZ + 0.6 && reach(cr.x, cr.z, REACH + 0.6)) return { kind: 'crate', cr };
  }
  return null;
}
function tryPick(c: Chef, wx: number, wz: number) {
  const k = findPick(c, wx, wz);
  if (!k) return false;
  if (k.kind === 'work') { openGame(c, k.w); act(c, 'work', k.w.game, k.w.id); return true; }
  if (k.kind === 'item') { const it = k.it, from = it.slot?.id ?? 'floor'; it.toHands(c); sfx.grab(c.pitch); act(c, 'pick', it.kind, from); emit('item:picked', { cook: c, item: it }); return true; }
  const cr = k.cr, it = takeFromCrate(cr.kind); it.obj.position.set(cr.x, cr.y, cr.z); it.toHands(c);
  sfx.grab(c.pitch); puff(cr.x, cr.y + 0.4, cr.z, { n: 5, color: 0xfff2c8, size: 0.08, up: 1.4 });
  act(c, 'pick', cr.kind, 'crate'); emit('item:picked', { cook: c, item: it });
  return true;
}
/** what the finger is pointing at, for the hint ring: where the held thing would go, or what a rest would pick up */
export function hintFor(c: Chef): { x: number; y: number; z: number; r: number } | null {
  const f = [...fingers.values()].find((f): f is Drive => f.kind === 'kitchen' && f.c === c);
  if (!f || c.busy) return null;
  if (c.held) { const s = chooseSlot(c, c.held, f.wx, f.wz); return s ? { x: s.x, y: s.y, z: s.z, r: 0.75 } : null; }
  const k = findPick(c, f.wx, f.wz, false);
  if (!k) return null;
  if (k.kind === 'work') return { x: k.w.x, y: 1.32, z: k.w.z + 0.1, r: 1.0 };
  if (k.kind === 'item') { const q = k.it.obj.position; return { x: q.x, y: q.y + 0.02, z: q.z, r: 0.6 }; }
  return { x: k.cr.x, y: k.cr.y + 0.05, z: k.cr.z, r: 1.0 };
}
function toss(c: Chef, vx: number, vz: number) {
  const it = c.held!, p = c.pos, sp = Math.hypot(vx, vz), dx = vx / sp, dz = vz / sp;
  const other = chefs.find(k => k !== c);
  let to: THREE.Vector3, catcher: Chef | null = null;
  if (other && !other.busy) {
    const o = other.pos, ox = o.x - p.x, oz = o.z - p.z, od = Math.hypot(ox, oz);
    if (od > 1.5 && od < 16 && (ox * dx + oz * dz) / od > Math.cos(0.6)) { to = new THREE.Vector3(o.x, 1.2, o.z); catcher = other; }
  }
  if (!catcher) {
    const dist = Math.max(2, Math.min(7, sp * 0.6));
    to = new THREE.Vector3(p.x + dx * dist, 0.5, p.z + dz * dist);
    // a toss that ends near a spot that takes it lands right in it
    const s = nearestSlot(it, to.x, to.z, 1.6); if (s) to.set(s.x, s.y, s.z);
  }
  it.detach(); it.state = 'fly';
  const from = it.obj.position.clone();
  it.fly = { from, to: to!, t: 0, T: 0.45 + from.distanceTo(to!) * 0.035, catcher, by: c };
  c.throwT = 0.45; c.face(to!.x, to!.z);
  sfx.whoosh(); sfx.toss();
  act(c, 'toss', it.kind, catcher ? 'partner' : 'free');
  emit('toss', { by: c, item: it, to: catcher });
  return true;
}

/** per frame: fingers steer cooks; a finger resting for a moment picks up or starts work */
export function updateFingers() {
  const now = performance.now();
  for (const f of fingers.values()) {
    if (f.kind !== 'kitchen') continue;
    const c = f.c;
    if (c.busy) continue;
    const w = toWorld(f.x, f.y);
    f.wx = w.x; f.wz = w.z;
    c.target.set(w.x, 0, w.z);
    if (!f.rested && now - f.mt > 300) {
      // wait until the cook is close enough, then act once per rest
      if (tryPick(c, w.x, w.z)) f.rested = true;
    }
  }
}

export function initInput(target: HTMLElement) {
  el = target;
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, e => e.preventDefault(), { passive: false });
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(t, e => e.preventDefault(), { passive: false } as any);
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
}
export const fingerCount = () => fingers.size;
export const fingerState = () => [...fingers.values()].map(f => f.kind === 'game' ? { game: f.who } : { cook: f.c.i, rested: f.rested, x: +f.wx.toFixed(2), z: +f.wz.toFixed(2) });
