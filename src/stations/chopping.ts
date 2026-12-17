import * as THREE from 'three';
import { vox, shade, hashCell } from '../voxel/mesher';
import { scene, mesh, MAT } from '../render/renderer';
import { RAPIER, fixedBox } from '../physics/world';
import { addProp, props, retireProp, Prop } from '../interact/props';
import { cooks } from '../characters/cook';
import { spawnDebris } from '../fx/debris';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';
import { ease } from '../core/math';
import { makePad, padPost, Pad } from './pad';
import { makeSlice } from './slices';

// Chopping station: the loaf sits on a bread board with a rail, so it only slides lengthwise.
// One cook (or both) pushes the loaf under the big knife; the other hops on the lever and the knife drops.
// Whatever sticks out past the blade comes off as a slice (or, for fruit, as chunky pieces).

export const BOARD = { x0: 1.4, x1: 12.8, z: -6.6, hz: 1.9, h: 0.25 };
export const KX = 10.6;                     // the blade's line
const S = 0.2, NY = 15, NZ = 16;            // bread voxel size and cross-section
const LOAF_NX = 28, LOAF_START = 5.4;       // a fresh loaf: 5.6 long, centred at x = 5.4
const BLADE = { up: 3.55, down: 0.3, z0: -8.6, z1: -4.6 };

export const chop = { state: 'idle' as 'idle' | 'down' | 'up', t: 0, slices: 0, lastThickness: 0, loafLength: LOAF_NX * S };
export let loaf: Prop | null = null;
let blade: THREE.Group, pad: Pad;

/** the loaf's voxel model: crust on the outside, crumb where it has been cut */
export function breadGeo(nx: number, cutLeft: boolean, cutRight: boolean) {
  return vox(nx, NY, NZ, S, (xx, y, zz) => {
    const cz = (zz + 0.5 - NZ / 2) / (NZ / 2), top = 10 + Math.sqrt(Math.max(0, 1 - cz * cz)) * 5;
    if (y > top) return null;
    const endL = xx === 0 && !cutLeft, endR = xx === nx - 1 && !cutRight;
    const crust = endL || endR || zz === 0 || zz === NZ - 1 || y >= top - 1 || y === 0;
    if (!crust) return hashCell(xx, y, zz) < 0.08 ? 0xe8cf9c : 0xf3dfb4;   // crumb with little air holes
    if (y >= top - 1 && xx % 7 === 3 && Math.abs(cz) < 0.5 && !cutLeft && !cutRight) return 0xe0b070;
    return shade(y > 9 ? 0xb46a2e : 0xc47d3a, xx, y, zz, 0.06, 3, 2);
  }, [nx / 2, 0, NZ / 2]);
}
/** does the bread cross-section cover this (y, z) point? (local, centred) used to mask butter */
export function breadFace(ly: number, lz: number) {
  const y = (ly + 1.5) / S, cz = lz / (NZ * S / 2);
  if (Math.abs(cz) > 1 || y < 0) return false;
  return y <= 10 + Math.sqrt(Math.max(0, 1 - cz * cz)) * 5;
}

function loafDef(nx: number, x: number, cut: boolean) {
  const L = nx * S;
  const o = new THREE.Group(); const m = mesh(breadGeo(nx, false, cut)); m.position.y = -1.5; o.add(m);
  return {
    name: 'bread', kind: 'ingredient' as const, object: o, mass: 30, material: 'soft' as const, rail: true,
    shapes: [RAPIER.ColliderDesc.cuboid(L / 2, 1.0, 1.6).setTranslation(0, -0.5, 0), RAPIER.ColliderDesc.cuboid(L / 2, 0.5, 1.15).setTranslation(0, 1.0, 0)],
    spawn: { x, y: BOARD.h + 1.5 + 0.01, z: BOARD.z }, friction: 0.5, restitution: 0, angularDamping: 2, linearDamping: 1.2,
    data: { nx, cut },
  };
}
function newLoaf() {
  if (loaf) retireProp(loaf);
  loaf = addProp(loafDef(LOAF_NX, LOAF_START, false));
  chop.loafLength = LOAF_NX * S;
  puff(LOAF_START, 2, BOARD.z, { n: 14, color: 0xf3dfb4, size: 0.2, spread: 3, up: 2, life: 0.9 });
}
/** swap the loaf for a shorter one in the same place */
function reshapeLoaf(nx: number, centerX: number) {
  if (!loaf) return;
  retireProp(loaf);
  loaf = addProp(loafDef(nx, centerX, true));
  // stays put where it was cut (QA 0.2: it used to keep the knife's backward shove and slide away down the rail,
  // so the cooks had to walk it all the way back for the next slice)
  loaf.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  chop.loafLength = nx * S;
}

export function buildChopping() {
  // the bread board
  const nx = Math.round((BOARD.x1 - BOARD.x0) / 0.125), nz = Math.round(BOARD.hz * 2 / 0.125);
  const board = mesh(vox(nx, 2, nz, 0.125, (x, y, z) => {
    if (y === 1 && (z === 1 || z === nz - 2)) return 0x8e5d36;         // the rail grooves
    if (y === 1 && x > nx * 0.78 && (x * 3 + z * 7) % 23 === 0) return 0x9c7448;   // old knife marks near the blade
    return shade(Math.sin(x * 0.3 + z * 0.05) > 0.6 ? 0xc49a64 : 0xd2a872, x, y, z, 0.04, 3, 2);
  }, [0, 0, nz / 2]), MAT.matte, false, true);
  board.position.set(BOARD.x0, 0, BOARD.z); scene.add(board);
  fixedBox((BOARD.x1 - BOARD.x0) / 2, BOARD.h / 2, BOARD.hz, (BOARD.x0 + BOARD.x1) / 2, BOARD.h / 2, BOARD.z, 0.6);
  // the knife frame: two posts and a crossbar, like a giant paper guillotine
  const postH = 4.8;
  for (const z of [BLADE.z0 - 0.35, BLADE.z1 + 0.35]) {
    const m = mesh(vox(3, Math.round(postH / 0.1), 3, 0.1, (x, y, zz) => shade(0x6e4a2e, x, y, zz, 0.05, 3, 2), [1.5, 0, 1.5]));
    m.position.set(KX, 0, z); scene.add(m);
    fixedBox(0.15, postH / 2, 0.15, KX, postH / 2, z);
  }
  const bar = mesh(vox(3, 3, Math.round((BLADE.z1 - BLADE.z0 + 1.0) / 0.1), 0.1, (x, y, z) => shade(0x5e3e24, x, y, z, 0.05, 3, 2), [1.5, 0, 0]));
  bar.position.set(KX, postH, BLADE.z0 - 0.5); scene.add(bar);
  // the blade
  blade = new THREE.Group();
  const bz = Math.round((BLADE.z1 - BLADE.z0) / 0.1);
  blade.add(mesh(vox(1, 12, bz, 0.1, (x, y, z) => y === 0 ? 0xf2f6fa : y < 3 ? 0xc9d1d9 : (y > 9 && z % 9 === 4 ? 0x8f98a2 : 0xaab2bb), [0.5, 0, 0]), MAT.metal));
  const spine = mesh(vox(3, 2, bz, 0.1, () => 0x3a3a40, [1.5, 0, 0]), MAT.gloss); spine.position.y = 1.2; blade.add(spine);
  blade.position.set(KX, BLADE.up, BLADE.z0); scene.add(blade);
  // the lever pad in front of the station
  pad = makePad({ x: KX, z: BLADE.z1 + 1.25, hx: 0.55, hz: 0.5, top: 1.5, down: 0.75, color: 0xb0463a, knob: 0xd85a48, onPress: () => dropKnife() });
  padPost(pad, 0x6e4a2e);
  newLoaf();
}

function dropKnife() {
  if (chop.state !== 'idle') { pad.release(); return; }
  chop.state = 'down'; chop.t = 0;
  sfx.whoosh();
}

function cut() {
  sfx.tap(); sfx.crack();
  emit('table:thump');
  // cooks right under the blade get a fright (never hurt: they tumble out of the way)
  for (const c of cooks) {
    const p = c.pos;
    if (Math.abs(p.x - KX) < 0.6 && p.z > BLADE.z0 && p.z < BLADE.z1) c.knock({ x: KX, z: p.z }, 3, 2);
  }
  let cutSomething = false;
  if (loaf?.alive) {
    const t = loaf.body.translation(), L = chop.loafLength, end = t.x + L / 2, over = end - KX;
    if (over >= 0.4) {
      const n = Math.max(3, Math.min(4, Math.round(Math.min(over, 0.8) / S)));
      const th = n * S, left = t.x - L / 2, rest = Math.round((L - th) / S);
      // it lands on a clear spot in front of the board (cooks' side, on screen), chosen again just before landing
      makeSlice(n, KX + th / 2 + 0.03, BOARD.h + 1.5 + 0.02, BOARD.z, true);
      chop.slices++; chop.lastThickness = th;
      emit('bread:sliced', { thickness: th });
      if (rest * S < 1.2) {
        // the heel: crumbs everywhere, and the giant brings a new loaf
        spawnDebris({ x: left + rest * S / 2, y: 1.5, z: BOARD.z }, { x: 0, y: 0, z: 0 }, 6, [0xc47d3a, 0xf3dfb4], [0.2, 0.35], 2);
        retireProp(loaf); loaf = null;
        setTimeout(newLoaf, 2200);
      } else {
        // the shorter loaf must not start with the blade inside it (that shoved it back down the rail)
        reshapeLoaf(rest, Math.min(left + rest * S / 2, KX - 0.12 - rest * S / 2));
      }
      puff(KX + 0.3, 1.5, BOARD.z, { n: 10, color: 0xf3dfb4, size: 0.12, spread: 2.5, up: 1.5, life: 0.7 });
      cutSomething = true;
    }
  }
  // fruit under the blade comes apart in chunky pieces (and a fresh one turns up later)
  for (const p of [...props]) {
    if (!p.alive || p === loaf || p.def.data?.slice) continue;
    const t = p.body.translation();
    if (Math.abs(t.x - KX) > 0.8 || t.z < BLADE.z0 - 0.2 || t.z > BLADE.z1 + 0.2 || t.y > BLADE.up) continue;
    const colors = CHUNKS[p.def.name];
    if (!colors) continue;
    if (p.def.onBreak) { p.break(t, { x: 0, y: 0, z: 0 }); }
    else {
      p.remove();
      spawnDebris(t, { x: 0, y: 0, z: 0 }, 10, colors, [0.25, 0.4], 2.5);
      setTimeout(() => p.spawn(true), 4000);
    }
    emit('food:chopped', p.def.name);
    cutSomething = true;
  }
  if (!cutSomething) emit('knife:miss');
}
const CHUNKS: Record<string, number[]> = {
  tomato: [0xe8452e], strawberry: [0xd8242e, 0xff6b5a, 0xf7d15a], blueberry: [0x3d4a8f, 0x6a5aa8], butter: [0xfbe27a, 0xfff3a6], sugar: [0xfbf8f2],
};

export function stepChopping(dt: number) {
  // keep the loaf on its board
  if (loaf?.alive) {
    const t = loaf.body.translation(), L = chop.loafLength;
    const lo = BOARD.x0 + L / 2, hi = KX + 1.1 - L / 2;
    if (t.x < lo || t.x > hi) { loaf.body.setTranslation({ x: Math.min(hi, Math.max(lo, t.x)), y: t.y, z: t.z }, true); loaf.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
  }
  chop.t += dt;
  if (chop.state === 'down') {
    const k = Math.min(1, chop.t / 0.14);
    blade.position.y = BLADE.up + (BLADE.down - BLADE.up) * k * k;
    if (k >= 1) { cut(); chop.state = 'up'; chop.t = 0; }
  } else if (chop.state === 'up') {
    if (chop.t > 0.5) {
      pad.release();
      blade.position.y = BLADE.down + (BLADE.up - BLADE.down) * ease(Math.min(1, (chop.t - 0.5) / 0.6));
      if (chop.t > 1.1) { chop.state = 'idle'; blade.position.y = BLADE.up; }
    }
  }
}
export const chopDebug = { chop, KX, BOARD, get loaf() { return loaf; }, dropKnife };
