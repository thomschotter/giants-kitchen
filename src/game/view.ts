import * as THREE from 'three';
import { renderer, scene } from '../render/renderer';
import { CFG } from '../config';
import { VIEW } from './layout';
import { damp } from '../core/math';

// The dynamic split screen. Red sits at the bottom edge of the tablet, Blue at the top.
// Normally the whole screen shows the restaurant. A player who starts a minigame gets their own half (Red the bottom
// half, Blue the top half, turned to face Blue); the restaurant squeezes into what's left. Both in minigames: each
// half is a minigame. Halves slide open and closed (instantly with Reduced motion).

export const kitchenCam = new THREE.PerspectiveCamera(CFG.camFov, 1, 0.5, 300);
kitchenCam.up.set(0, 0, -1);

export interface Rect { x: number; y: number; w: number; h: number }      // CSS pixels, y from the top
export interface Pane { scene: THREE.Scene; camera: THREE.PerspectiveCamera; }
export const split = { red: 0, blue: 0, wantRed: 0, wantBlue: 0, instant: false };
export const panes: { red: Pane | null; blue: Pane | null } = { red: null, blue: null };

let jolt = 0, joltT = 0, calm = false;
export const shakeLog: { t: number; a: number }[] = [];
export const setCalm = (v: boolean) => { calm = v; split.instant = v; };
export function shake(a: number) { if (calm) return; jolt = Math.min(0.4, Math.max(jolt, a)); shakeLog.push({ t: +(performance.now() / 1000).toFixed(2), a }); if (shakeLog.length > 40) shakeLog.shift(); }

export function regions() {
  const W = innerWidth, H = innerHeight, hr = Math.round(H / 2 * split.red), hb = Math.round(H / 2 * split.blue);
  return {
    blue: { x: 0, y: 0, w: W, h: hb } as Rect,
    kitchen: { x: 0, y: hb, w: W, h: H - hb - hr } as Rect,
    red: { x: 0, y: H - hr, w: W, h: hr } as Rect,
  };
}

function frameKitchen(r: Rect) {
  kitchenCam.aspect = Math.max(0.2, r.w / Math.max(1, r.h));
  kitchenCam.updateProjectionMatrix();
  const tanH = Math.tan(THREE.MathUtils.degToRad(kitchenCam.fov / 2));
  const w = VIEW.x1 - VIEW.x0, h = VIEW.z1 - VIEW.z0;
  const d = Math.max(w / (2 * tanH * kitchenCam.aspect), h / (2 * tanH)) * 1.02;
  const cx = (VIEW.x0 + VIEW.x1) / 2, cz = (VIEW.z0 + VIEW.z1) / 2;
  joltT += 1 / 60;
  const ox = Math.sin(joltT * 47) * jolt * 0.5, oz = Math.cos(joltT * 39) * jolt * 0.5;
  jolt *= 0.86; if (jolt < 0.005) jolt = 0;
  kitchenCam.position.set(cx + ox + Math.sin(CFG.camTilt) * d, Math.cos(CFG.camTilt) * d, cz + oz);
  kitchenCam.lookAt(cx + ox, 0, cz + oz);
}

function draw(sc: THREE.Scene, cam: THREE.Camera, r: Rect) {
  if (r.w < 2 || r.h < 2) return;
  const H = innerHeight;
  renderer.setViewport(r.x, H - r.y - r.h, r.w, r.h);
  renderer.setScissor(r.x, H - r.y - r.h, r.w, r.h);
  renderer.render(sc, cam);
}

const dTop = document.createElement('div'), dBot = document.createElement('div');
dTop.className = dBot.className = 'divider';
export function initView() { document.body.append(dTop, dBot); }

export function renderAll(dt: number) {
  const k = split.instant ? 1 : damp(9, dt);
  split.red += (split.wantRed - split.red) * k; split.blue += (split.wantBlue - split.blue) * k;
  if (Math.abs(split.red - split.wantRed) < 0.002) split.red = split.wantRed;
  if (Math.abs(split.blue - split.wantBlue) < 0.002) split.blue = split.wantBlue;
  const R = regions();
  renderer.setScissorTest(true);
  if (R.kitchen.h > 1) { frameKitchen(R.kitchen); draw(scene, kitchenCam, R.kitchen); }
  for (const [who, r] of [['red', R.red], ['blue', R.blue]] as const) {
    const p = panes[who];
    if (p && r.h > 1) { p.camera.aspect = r.w / r.h; p.camera.updateProjectionMatrix(); draw(p.scene, p.camera, r); }
  }
  renderer.setScissorTest(false);
  // a carved wooden divider along each seam
  dTop.style.display = R.blue.h > 1 ? 'block' : 'none'; dTop.style.top = `${R.blue.h - 5}px`;
  dBot.style.display = R.red.h > 1 && !(R.blue.h > 1 && R.kitchen.h < 4) ? 'block' : 'none'; dBot.style.top = `${R.red.y - 5}px`;
  return R;
}
