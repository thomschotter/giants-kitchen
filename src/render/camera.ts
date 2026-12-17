import * as THREE from 'three';
import { CFG } from '../config';
import { damp } from '../core/math';

// A shared directing camera: looks down on the table, leans slightly toward the giant (the same lean
// for both players, who sit on opposite long sides), and smoothly frames whatever matters right now.
export const camera = new THREE.PerspectiveCamera(CFG.camFov, 1, 0.5, 300);
camera.up.set(0, 0, -1);
export const VIEW = { x0: -18.8, x1: CFG.table.x1 + 0.8, z0: CFG.table.z0 - 0.8, z1: CFG.table.z1 + 0.8 };
const tanH = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
const cur = { x: 0, z: 0, d: 40 };
let zoomScale = 1; // accessibility setting: >1 shows more of the table
let fingersDown = () => false;
export const setFingersDown = (f: () => boolean) => { fingersDown = f; };
export const setZoomScale = (k: number) => { zoomScale = k; };

// a small, quickly fading jolt for big moments (a loaf chop, an egg breaking, a long fall). None with reduced motion.
let calm = false, jolt = 0, joltT = 0;
export const shakeLog: { t: number; a: number }[] = [];
export const setCameraCalm = (v: boolean) => { calm = v; };
export function shakeCamera(a: number) {
  if (calm) return;
  jolt = Math.min(0.5, Math.max(jolt, a));
  shakeLog.push({ t: +(performance.now() / 1000).toFixed(2), a: +a.toFixed(2) }); if (shakeLog.length > 40) shakeLog.shift();
}
function place(x: number, z: number, d: number) {
  joltT += 1 / 60;
  const j = calm ? 0 : jolt, ox = Math.sin(joltT * 47) * j * 0.5, oz = Math.cos(joltT * 39) * j * 0.5;
  jolt *= 0.86; if (jolt < 0.005) jolt = 0;
  camera.position.set(x + ox + Math.sin(CFG.camTilt) * d, Math.cos(CFG.camTilt) * d, z + oz);
  camera.lookAt(x + ox, 0, z + oz);
}
function fitDistance(w: number, h: number) { return Math.max(w / (2 * tanH() * camera.aspect), h / (2 * tanH())) * 1.04; }

export function resizeCamera(w: number, h: number) { camera.aspect = w / h; camera.updateProjectionMatrix(); }

/** points of interest -> smooth framing. snap=true jumps straight there. */
export function frameCamera(points: THREE.Vector3[], dt: number, snap = false) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of points) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  if (!points.length) { x0 = VIEW.x0; x1 = VIEW.x1; z0 = VIEW.z0; z1 = VIEW.z1; }
  const m = CFG.camMargin;
  x0 -= m; x1 += m; z0 -= m; z1 += m;
  // never closer than a comfortable minimum, in the screen's own proportions
  const minW = CFG.camMinWidth * zoomScale, minH = minW / camera.aspect;
  if (x1 - x0 < minW) { const c = (x0 + x1) / 2; x0 = c - minW / 2; x1 = c + minW / 2; }
  if (z1 - z0 < minH) { const c = (z0 + z1) / 2; z0 = c - minH / 2; z1 = c + minH / 2; }
  // never further than the whole kitchen
  const VW = VIEW.x1 - VIEW.x0, VH = VIEW.z1 - VIEW.z0;
  let w = Math.min(x1 - x0, VW), h = Math.min(z1 - z0, VH);
  let cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  let d = fitDistance(w, h);
  const dMax = fitDistance(VW, VH);
  d = Math.min(d, dMax);
  // keep the view inside the kitchen bounds
  const vw = 2 * d * tanH() * camera.aspect / 1.04, vh = 2 * d * tanH() / 1.04;
  const clampC = (c: number, half: number, a: number, b: number) => (b - a <= half * 2 ? (a + b) / 2 : Math.max(a + half, Math.min(b - half, c)));
  cx = clampC(cx, vw / 2, VIEW.x0, VIEW.x1); cz = clampC(cz, vh / 2, VIEW.z0, VIEW.z1);
  // while fingers are down the camera drifts much more slowly, so what is under a finger stays under it
  const k = snap ? 1 : damp(CFG.camSmooth * (fingersDown() ? 0.2 : 1), dt);
  cur.x += (cx - cur.x) * k; cur.z += (cz - cur.z) * k; cur.d += (d - cur.d) * k;
  place(cur.x, cur.z, cur.d);
}
