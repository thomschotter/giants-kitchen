import * as THREE from 'three';
import { vox, shade } from '../voxel/mesher';
import { scene, mesh, MAT } from '../render/renderer';
import { fixedBox, qy, launchTo } from '../physics/world';
import { Prop } from '../interact/props';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';
import { ease } from '../core/math';
import { makePad, padPost, Pad } from './pad';
import { slices, setToast, SliceData, TOAST } from './slices';

// The toaster: let go of a slice next to it and it slides into the slot (a friendly assist, no precision).
// Hop on the lever: it toasts, then POPS, and the toast flies out onto the table.
// Every round in the toaster makes it a shade darker: bread, golden, dark, burnt.

export const TOASTER = { x: 4.4, z: 6.7, hx: 1.8, hy: 1.3, hz: 1.15 };
const TOAST_TIME = 5;
export const toaster = { state: 'empty' as 'empty' | 'loading' | 'loaded' | 'toasting' | 'popping', t: 0, slice: null as Prop | null, rounds: 0 };
let pad: Pad, glow: THREE.Mesh, warm: THREE.PointLight;
const from = new THREE.Vector3(), slotPos = new THREE.Vector3(TOASTER.x, TOASTER.hy * 2 - 0.6, TOASTER.z);

export function buildToaster() {
  const s = 0.1, nx = Math.round(TOASTER.hx * 2 / s), ny = Math.round(TOASTER.hy * 2 / s), nz = Math.round(TOASTER.hz * 2 / s);
  const body = mesh(vox(nx, ny, nz, s, (x, y, z) => {
    const cx = Math.abs(x - nx / 2 + 0.5) / (nx / 2), cz = Math.abs(z - nz / 2 + 0.5) / (nz / 2);
    // rounded top corners
    if (y > ny - 4 && (cx > 0.92 || cz > 0.9) && (ny - y) < 4 - Math.max(0, (Math.max(cx, cz) - 0.9) * 30)) return null;
    // the slot along the top
    if (y >= ny - 2 && cx < 0.85 && cz < 0.22) return y === ny - 2 ? 0x1c1c20 : null;
    if (y < 2) return 0x2f2f34;
    if (y === Math.round(ny * 0.45) && cz > 0.98) return 0xd9a441;        // a little brass trim line
    return shade(0xc9d1d9, x, y, z, 0.03, 3, 3);
  }, [nx / 2, 0, nz / 2]), MAT.metal);
  body.position.set(TOASTER.x, 0, TOASTER.z); scene.add(body);
  fixedBox(TOASTER.hx, TOASTER.hy, TOASTER.hz, TOASTER.x, TOASTER.hy, TOASTER.z);
  // orange glow in the slot while toasting
  glow = new THREE.Mesh(new THREE.BoxGeometry(TOASTER.hx * 1.6, 0.05, 0.4), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0 }));
  glow.position.set(TOASTER.x, TOASTER.hy * 2 + 0.02, TOASTER.z); scene.add(glow);
  // and a warm light spilling out of the slot onto the table around it (always in the scene, so turning it on costs nothing)
  warm = new THREE.PointLight(0xff8a3a, 0, 9, 1.6);
  warm.position.set(TOASTER.x, TOASTER.hy * 2 + 0.8, TOASTER.z); scene.add(warm);
  // the lever on the front, facing the middle of the table
  pad = makePad({ x: TOASTER.x + 1.0, z: TOASTER.z - TOASTER.hz - 1.05, hx: 0.45, hz: 0.42, top: 1.95, down: 0.95, color: 0x2f2f34, knob: 0x4a4a52, onPress: () => press() });
  padPost(pad, 0x7d7c84);
}

function press() {
  if (toaster.state === 'loaded') { toaster.state = 'toasting'; toaster.t = 0; sfx.clink(); emit('toaster:on'); }
  else if (toaster.state !== 'toasting' && toaster.state !== 'popping') {
    // nothing in it: it just clicks back up with a boing
    setTimeout(() => { pad.release(); sfx.boing(); for (const c of pad.riders()) c.body.setLinvel({ x: 2, y: 6, z: 0 }, true); }, 350);
    emit('toaster:empty');
  }
}

function load(p: Prop) {
  toaster.slice = p; toaster.state = 'loading'; toaster.t = 0;
  const t = p.body.translation(); from.set(t.x, t.y, t.z);
  p.remove(); p.object.visible = true;          // it now rides the slot animation, not physics
  sfx.whoosh();
  emit('toaster:loaded', p);
}

export function stepToaster(dt: number) {
  toaster.t += dt;
  const gm = glow.material as THREE.MeshBasicMaterial;
  gm.opacity += ((toaster.state === 'toasting' ? 0.85 : 0) - gm.opacity) * Math.min(1, dt * 4);
  warm.intensity = gm.opacity * (5 + Math.sin(toaster.t * 13) * 0.6 + Math.sin(toaster.t * 7.3) * 0.5);
  if (toaster.state === 'empty') {
    // a slice let go next to the toaster gets slurped into the slot
    for (const p of slices) {
      const d = p.def.data as SliceData;
      if (p.grabbers.size) d.fresh = false;              // fresh toast must be picked up before it goes back in
      if (!p.alive || p.grabbers.size || p.noGrab > 0 || d.fresh) continue;
      const t = p.body.translation();
      if (Math.hypot(t.x - TOASTER.x, t.z - TOASTER.z) < 6.2 && t.y < 4) { load(p); break; }
    }
  } else if (toaster.state === 'loading') {
    const p = toaster.slice!, k = Math.min(1, toaster.t / 0.5), o = p.object;
    o.position.lerpVectors(from, slotPos, ease(k)); o.position.y += Math.sin(k * Math.PI) * 2.2;
    o.quaternion.slerp(new THREE.Quaternion(qy(Math.PI / 2).x, qy(Math.PI / 2).y, qy(Math.PI / 2).z, qy(Math.PI / 2).w), Math.min(1, dt * 10));
    if (k >= 1) { toaster.state = 'loaded'; sfx.tap(); }
  } else if (toaster.state === 'toasting') {
    const p = toaster.slice!, d = p.def.data as SliceData;
    p.object.position.y = slotPos.y - 0.9;
    if (Math.random() < dt * 4) puff(TOASTER.x + (Math.random() - 0.5) * 2, TOASTER.hy * 2 + 0.2, TOASTER.z, { n: 1, color: d.toast >= 2 ? 0x4a4038 : 0xe8e2da, size: 0.18, spread: 0.3, up: 1.2, life: 1.2, grav: -0.2 });
    if (toaster.t > TOAST_TIME) pop();
  } else if (toaster.state === 'popping') {
    if (toaster.t > 0.6) { toaster.state = 'empty'; pad.release(); }
  }
}

function pop() {
  const p = toaster.slice!, d = p.def.data as SliceData;
  setToast(p, d.toast + 1);
  d.warm = 25; d.fresh = true; d.bornT = 0;   // bornT: the camera keeps fresh toast in view for a few seconds
  toaster.rounds++;
  toaster.state = 'popping'; toaster.t = 0; toaster.slice = null;
  // POP: the toast leaps out and lands toward the middle of the table
  p.def.spawn = { x: TOASTER.x, y: TOASTER.hy * 2 + 1.7, z: TOASTER.z, rot: qy(Math.PI / 2) };
  p.spawn(false);
  p.noGrab = 0.8;
  launchTo(p.body, 7.2 + (Math.random() - 0.5) * 0.8, 0.8, 0.4 + (Math.random() - 0.5) * 0.8, 0.95);   // onto the open table between the egg nest and the mixing bowl
  p.body.setAngvel({ x: (Math.random() - 0.5) * 4, y: 0, z: -3 - Math.random() * 3 }, true);
  sfx.spoon(); sfx.pop();
  puff(TOASTER.x, TOASTER.hy * 2 + 0.5, TOASTER.z, { n: 10, color: d.toast >= 3 ? 0x3a3330 : 0xf0e6d8, size: 0.25, spread: 1.4, up: 2.5, life: 1.2 });
  for (const c of pad.riders()) c.body.setLinvel({ x: 2.5, y: 7, z: -1 }, true);   // the lever flicks whoever is on it
  emit('toast:popped', { slice: p, stage: TOAST[d.toast] });
}
export const toasterDebug = { toaster, TOASTER, press: () => press() };
