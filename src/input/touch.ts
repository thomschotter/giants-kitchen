import * as THREE from 'three';
import { camera } from '../render/camera';
import { cooks, Cook } from '../characters/cook';
import { CH } from '../config';
import { unlockAudio } from '../audio/sfx';
import { tryToss } from '../interact/toss';

// Shared-tablet input: every finger is tracked by its own pointer id, so both players
// (and a stray third or fourth finger) never interfere. Each finger drives one cook;
// the cook walks toward wherever that finger is, and grabs what it's dragged onto.
interface Drive { c: Cook; ox: number; oz: number; }
const drives = new Map<number, { list: Drive[]; x: number; y: number; px?: number; py?: number; vx: number; vz: number; vt: number }>();
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CH), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
let el: HTMLElement;
let onFirst: (() => void) | null = null;
export const onFirstTouch = (f: () => void) => { onFirst = f; };

function toWorld(x: number, y: number, out = new THREE.Vector3()) {
  const r = el.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (!ray.ray.intersectPlane(plane, out)) out.set(0, 0, 0);
  return out;
}
function toScreen(c: Cook) {
  const p = c.parts.root.position, v = tmp.set(p.x, p.y, p.z).project(camera), r = el.getBoundingClientRect();
  return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
}
function pick(x: number, y: number): Cook | null {
  const free = cooks.filter(c => (!c.ctrl || c.sticky) && !c.rescuing);
  if (!free.length) return null;
  // the cook under (or near) the finger
  let best: Cook | null = null, bd = Math.max(70, Math.min(innerWidth, innerHeight) * 0.12);
  for (const c of free) { const s = toScreen(c); const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = c; } }
  if (best) return best;
  // otherwise: the cook of the player sitting on that side of the tablet
  const r = el.getBoundingClientRect();
  const mine = cooks.find(c => c.side === (y > r.top + r.height / 2 ? 1 : -1));
  if (mine && free.includes(mine)) return mine;
  return free[0];
}

function down(e: PointerEvent) {
  e.preventDefault();
  unlockAudio();
  if (onFirst) { const f = onFirst; onFirst = null; f(); }
  let list: Drive[];
  const w = toWorld(e.clientX, e.clientY);
  if (e.pointerType === 'mouse' && e.shiftKey) {
    // desktop testing aid: Shift-drag moves every cook together
    list = cooks.filter(c => (!c.ctrl || c.sticky) && !c.rescuing).map(c => { const p = c.pos; return { c, ox: p.x - w.x, oz: p.z - w.z }; });
  } else {
    const c = pick(e.clientX, e.clientY);
    list = c ? [{ c, ox: 0, oz: 0 }] : [];
  }
  if (!list.length) return;
  try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  for (const d of list) { d.c.ctrl = true; d.c.sticky = false; d.c.target.set(w.x + d.ox, w.y, w.z + d.oz); }
  drives.set(e.pointerId, { list, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, vx: 0, vz: 0, vt: e.timeStamp });
}
function move(e: PointerEvent) {
  const d = drives.get(e.pointerId);
  if (!d) return;
  e.preventDefault();
  // the finger's speed across the table (for flicks): measured with the same camera at both ends
  const dt = (e.timeStamp - d.vt) / 1000;
  if (dt > 0.004) {
    const a = toWorld(d.x, d.y, tmp), b = toWorld(e.clientX, e.clientY, tmp2);
    const k = Math.min(1, dt / 0.06);
    d.vx += ((b.x - a.x) / dt - d.vx) * k; d.vz += ((b.z - a.z) / dt - d.vz) * k;
    d.vt = e.timeStamp;
  }
  d.x = e.clientX; d.y = e.clientY;
}
function up(e: PointerEvent) {
  const d = drives.get(e.pointerId);
  if (!d) return;
  drives.delete(e.pointerId);
  // desktop testing aid: let go with Shift held and the cook keeps standing there, holding on
  if (e.pointerType === 'mouse' && e.shiftKey && e.type === 'pointerup') { for (const { c } of d.list) c.sticky = true; return; }
  // a finger flicked off the glass while holding something light throws it (toward the partner if roughly aimed there)
  const still = (e.timeStamp - d.vt) > 120;
  for (const { c } of d.list) {
    c.ctrl = false;
    if (!still && c.grab && tryToss(c, d.vx, d.vz)) continue;
    c.letGo();
  }
}
export function releaseAll() {
  for (const d of drives.values()) for (const { c } of d.list) { c.ctrl = false; c.sticky = false; c.letGo(); }
  drives.clear();
}

/** called every frame: fingers that hold still still steer as the camera glides */
export function updateTargets() {
  for (const d of drives.values()) {
    const w = toWorld(d.x, d.y, tmp);
    // how far the finger itself moved on the glass, in table units (the camera gliding under a still finger doesn't count)
    let moved = 0;
    if (d.px !== undefined) { const wp = toWorld(d.px, d.py!, tmp2); moved = Math.hypot(w.x - wp.x, w.z - wp.z); }
    d.px = d.x; d.py = d.y;
    for (const it of d.list) { if (it.c.rescuing) continue; it.c.target.set(w.x + it.ox, w.y, w.z + it.oz); it.c.fingerMove += moved; }
  }
}

export function initInput(target: HTMLElement) {
  el = target;
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  // no scrolling, zooming, text selection or long-press menus during play
  for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, e => e.preventDefault(), { passive: false });
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(t, e => e.preventDefault(), { passive: false } as any);
  // interrupted gestures: app switch, focus loss, rotation
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  addEventListener('orientationchange', releaseAll);
}
export const fingerCount = () => drives.size;
