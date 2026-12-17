import * as THREE from 'three';
import { RAPIER, world } from '../physics/world';
import { addProp, props, Prop } from '../interact/props';
import { cooks } from '../characters/cook';
import { addMess } from '../world/mess';
import { mesh } from '../render/renderer';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';
import { breadGeo, breadFace } from './chopping';

// Slices of bread: carried by one cook (or tossed between two), toasted, buttered, put on the plate.
// Butter is spread by dragging the butter across the slice: every bit of the face it passes over turns buttery.

export const TOAST = ['bread', 'golden', 'dark', 'burnt'] as const;
const TINT = [new THREE.Color(1, 1, 1), new THREE.Color(1.0, 0.78, 0.5), new THREE.Color(0.78, 0.52, 0.3), new THREE.Color(0.34, 0.25, 0.2)];
const G = 10;                                   // butter grid per face (G x G)
export interface SliceData { slice: true; toast: number; warm: number; butter: [Uint8Array, Uint8Array]; mask: Uint8Array; cells: number; tex: [THREE.DataTexture, THREE.DataTexture]; fresh?: boolean; edgeT?: number; bornT?: number; mat: THREE.MeshStandardMaterial; th: number; }
export const slices: Prop[] = [];

/** clear spots in front of the bread board, best first */
export const SLICE_SPOTS = [{ x: 8.0, z: -2.6 }, { x: 5.0, z: -2.8 }, { x: 11.6, z: -0.6 }, { x: 8.2, z: 0.6 }];
function freeSpot(self: Prop | null) {
  const busy = (x: number, z: number) =>
    props.some(p => p !== self && p.alive && !p.def.rail && p.def.name !== 'cutting board' && Math.hypot(p.body.translation().x - x, p.body.translation().z - z) < 2.3) ||
    cooks.some(c => Math.hypot(c.pos.x - x, c.pos.z - z) < 2.0);
  return SLICE_SPOTS.find(s => !busy(s.x, s.z)) ?? SLICE_SPOTS[0];
}
export function makeSlice(n: number, x: number, y: number, z: number, land?: { x: number; z: number } | true) {
  const th = n * 0.2;
  const o = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const m = mesh(breadGeo(n, true, true), mat); m.position.y = -1.5; o.add(m);
  // butter layers on both big faces (whichever ends up on top gets buttered)
  const mask = new Uint8Array(G * G); let cells = 0;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    const ly = -1.5 + (i + 0.5) * 3 / G, lz = -1.6 + (j + 0.5) * 3.2 / G;
    if (breadFace(ly, lz) && breadFace(ly + 0.2, lz)) { mask[i * G + j] = 1; cells++; }
  }
  const butter: [Uint8Array, Uint8Array] = [new Uint8Array(G * G), new Uint8Array(G * G)];
  const tex: THREE.DataTexture[] = [];
  for (const side of [1, -1]) {
    const t = new THREE.DataTexture(new Uint8Array(G * G * 4), G, G); t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    tex.push(t);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    plane.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    plane.position.x = side * (th / 2 + 0.02);
    o.add(plane);
  }
  const d: SliceData = { slice: true, toast: 0, warm: 0, butter, mask, cells, tex: tex as any, mat, th };
  const data = d;
  const p = addProp({
    name: 'bread slice', kind: 'ingredient', object: o, mass: 3, material: 'soft',
    shapes: [RAPIER.ColliderDesc.cuboid(th / 2, 1.45, 1.6)],
    spawn: { x, y, z, rot: { x: 0, y: 0, z: Math.sin(-0.18), w: Math.cos(-0.18) } }, friction: 0.9, restitution: 0.05, angularDamping: 0.8, data,
  });
  if (land) {
    // flips off the board onto a clear spot in front of it, lying flat, where the cooks can reach it and the camera sees it
    // a scripted arc (kinematic), so the blade, the loaf and the cooks can't get in its way
    p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    const spot = land === true ? freeSpot(p) : land;
    flights.push({ p, from: new THREE.Vector3(x, y, z), to: new THREE.Vector3(spot.x, th / 2 + 0.05, spot.z), t: 0, T: 0.75, auto: land === true });
    p.noGrab = 0.8;
    d.fresh = false; d.bornT = 0;
  } else {
    // topples over onto the board, away from the knife
    p.body.setAngvel({ x: 0, y: 0, z: -4.5 }, true);
    p.body.setLinvel({ x: 0.4, y: 1.0, z: 0 }, true);
  }
  slices.push(p);
  return p;
}

export function setToast(p: Prop, stage: number) {
  const d = p.def.data as SliceData;
  d.toast = Math.min(3, stage);
  d.mat.color.copy(TINT[d.toast]);
  p.def.name = d.toast === 0 ? 'bread slice' : 'toast';
}

/** which face points up (1 = local +x, -1 = local -x), or 0 if the slice is standing on its edge */
const q = new THREE.Quaternion(), ax = new THREE.Vector3();
function upFace(p: Prop) {
  const r = p.body.rotation(); q.set(r.x, r.y, r.z, r.w);
  ax.set(1, 0, 0).applyQuaternion(q);
  return ax.y > 0.7 ? 1 : ax.y < -0.7 ? -1 : 0;
}
export function coverage(p: Prop) {
  const d = p.def.data as SliceData;
  let a = 0, b = 0;
  for (let i = 0; i < G * G; i++) if (d.mask[i]) { a += d.butter[0][i] ? 1 : 0; b += d.butter[1][i] ? 1 : 0; }   // share of the face with any butter, 0..1
  return Math.max(a, b) / d.cells;
}

// ---------------------------------------------------------------- spreading
let butterProp: Prop | null = null;
let lastSmear: { x: number; z: number } | null = null;
const BUTTER_FULL = 110;
let butterLeft = BUTTER_FULL;
export const spread = { get butterLeft() { return butterLeft; } };
const inv = new THREE.Quaternion(), lp = new THREE.Vector3();
const flights: { p: Prop; from: THREE.Vector3; to: THREE.Vector3; t: number; T: number; auto: boolean; checked?: boolean; r0?: number }[] = [];
const fqa = new THREE.Quaternion(), fax2 = new THREE.Vector3(0, 0, 1);
// just landed: if it came down overlapping something, it is eased apart instead of being shot into the air
const settling: { p: Prop; t: number }[] = [];
function stepFlights(dt: number) {
  for (let i = settling.length - 1; i >= 0; i--) {
    const st = settling[i]; st.t -= dt;
    if (!st.p.alive || st.t <= 0) { settling.splice(i, 1); continue; }
    const v = st.p.body.linvel(), sp = Math.hypot(v.x, v.y, v.z);
    if (sp > 2.5) st.p.body.setLinvel({ x: v.x * 2.5 / sp, y: v.y * 2.5 / sp, z: v.z * 2.5 / sp }, true);
  }
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    if (!f.p.alive) { flights.splice(i, 1); continue; }
    f.t += dt; const u = Math.min(1, f.t / f.T);
    // halfway: if a cook or something else has moved onto the landing spot, pick another one
    if (f.auto && !f.checked && u > 0.5) {
      f.checked = true;
      const s = freeSpot(f.p);
      if (Math.hypot(s.x - f.to.x, s.z - f.to.z) > 0.1) {
        const p = f.p.body.translation();
        f.r0 = u; f.from.set(p.x, p.y, p.z); f.to.set(s.x, f.to.y, s.z); f.t = 0; f.T = 0.5; f.auto = false;
        continue;
      }
    }
    const y = f.from.y + (f.to.y - f.from.y) * u + 4 * 2.2 * u * (1 - u);
    f.p.body.setNextKinematicTranslation({ x: f.from.x + (f.to.x - f.from.x) * u, y, z: f.from.z + (f.to.z - f.from.z) * u });
    // tips from standing (just cut) to lying flat, cut face up
    const r0 = f.r0 ?? 0; f.p.body.setNextKinematicRotation(fqa.setFromAxisAngle(fax2, Math.PI / 2 * (r0 + (1 - r0) * u)));
    if (u >= 1) {
      f.p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      f.p.body.setLinvel({ x: 0, y: -0.5, z: 0 }, true); f.p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      settling.push({ p: f.p, t: 0.6 });
      flights.splice(i, 1);
    }
  }
}
export function stepSpreading(dt: number) {
  stepFlights(dt);
  butterProp ??= props.find(p => p.def.name === 'butter') ?? null;
  for (const s of slices) {
    if (!s.alive) continue;
    const d = s.def.data as SliceData;
    d.warm = Math.max(0, d.warm - dt);
    if (d.bornT !== undefined) d.bornT += dt;
    flop(s, d, dt);
  }
  const b = butterProp;
  if (!b?.alive) return;
  const bt = b.body.translation();
  // butter carried low over the bare table leaves a slippery trail (not over a slice or its dish)
  if (b.grabbers.size && bt.y < 1.6) {   // (a carried butter rides at about 1.2-1.35: QA 0.3 found 0.75 was never reached)
    if (!lastSmear || Math.hypot(bt.x - lastSmear.x, bt.z - lastSmear.z) > 1.8) {
      const onSlice = slices.some(s => s.alive && Math.hypot(s.body.translation().x - bt.x, s.body.translation().z - bt.z) < 2.0);
      const onDish = Math.hypot(bt.x - 0.5, bt.z - 6.9) < 1.6;
      // and none at the other cook's feet (a pass to them shouldn't leave them skating where they wait to catch)
      const nearPartner = cooks.some(c => !b.grabbers.has(c) && Math.hypot(c.pos.x - bt.x, c.pos.z - bt.z) < 3);
      if (!onSlice && !onDish && !nearPartner) { addMess('butter', bt.x, bt.z); butterLeft -= 1.5; }
      lastSmear = { x: bt.x, z: bt.z };
    }
  }
  for (const s of slices) {
    if (!s.alive) continue;
    const d = s.def.data as SliceData;
    const side = upFace(s);
    if (!side) continue;
    // butter must be held against the slice by a cook, or be melting on warm toast
    const held = b.grabbers.size > 0;
    if (!held && d.warm <= 0) continue;
    const st = s.body.translation(), r = s.body.rotation();
    inv.set(-r.x, -r.y, -r.z, r.w);
    lp.set(bt.x - st.x, bt.y - st.y, bt.z - st.z).applyQuaternion(inv);
    const above = lp.x * side;
    if (above < d.th / 2 - 0.25 || above > d.th / 2 + 1.3 || Math.abs(lp.y) > 1.9 || Math.abs(lp.z) > 2.0) continue;
    // the edge of the butter counts too: clamp to the nearest cell of the face
    const ci = Math.max(0, Math.min(G - 1, Math.floor((lp.y + 1.5) / 3 * G))), cj = Math.max(0, Math.min(G - 1, Math.floor((lp.z + 1.6) / 3.2 * G)));
    const grid = d.butter[side > 0 ? 0 : 1];
    const rad = held ? 2 : 0;          // a generous knife-wide smear
    let added = 0;
    for (let i = ci - rad; i <= ci + rad; i++) for (let j = cj - rad; j <= cj + rad; j++) {
      if (i < 0 || j < 0 || i >= G || j >= G) continue;
      const k = i * G + j;
      if (!d.mask[k] || grid[k] >= 2) continue;
      if (!held && Math.random() > dt * 3) continue;           // slow melt when just sitting on warm toast
      grid[k]++; added++;
    }
    if (added) {
      paint(d, side > 0 ? 0 : 1);
      butterLeft -= added * 0.5;
      if (Math.random() < 0.3) sfx.squish();
      puff(bt.x, st.y + 0.6, bt.z, { n: 1, color: 0xfff3a6, size: 0.1, spread: 0.3, up: 0.4, life: 0.4 });
      const cov = coverage(s);
      emit('butter:spread', { slice: s, coverage: cov });
      b.object.scale.setScalar(Math.max(0.4, Math.cbrt(Math.max(0, butterLeft) / BUTTER_FULL)));
      if (butterLeft <= 0) {
        // used up: a fresh pat appears on the butter dish
        b.remove(); butterLeft = BUTTER_FULL;
        setTimeout(() => { b.object.scale.setScalar(1); b.spawn(true); }, 2500);
        return;
      }
    }
  }
}
/** a slice left resting on its edge or propped against something tips over flat, so it can be buttered and plated */
const up = new THREE.Vector3(0, 1, 0), tq = new THREE.Vector3();
const downRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
function flop(s: Prop, d: SliceData, dt: number) {
  if (!s.body.isDynamic()) { d.edgeT = 0; s.body.setLinearDamping(0); return; }
  if (s.grabbers.size) {
    // carried like a tray: a held slice turns itself flat, instead of being dragged along the table on its edge (QA 0.3)
    d.edgeT = 0; s.body.setLinearDamping(0);
    const r = s.body.rotation(); q.set(r.x, r.y, r.z, r.w);
    ax.set(1, 0, 0).applyQuaternion(q);
    if (Math.abs(ax.y) < 0.9) {
      tq.crossVectors(ax, up).multiplyScalar(ax.y >= 0 ? 1 : -1).multiplyScalar(3);
      const w = s.body.angvel(), k = Math.min(1, dt * 6);
      s.body.setAngvel({ x: w.x + (tq.x - w.x) * k, y: w.y * (1 - k), z: w.z + (tq.z - w.z) * k }, true);
    }
    return;
  }
  const v = s.body.linvel(), w = s.body.angvel();
  const r = s.body.rotation(); q.set(r.x, r.y, r.z, r.w);
  ax.set(1, 0, 0).applyQuaternion(q);
  // a slice lying flat stays put (like bread sticking to the table) so a cook scrubbing butter over it doesn't shove it away
  // (only when it is actually resting on something: at the top of a plate-assist arc it is flat and slow too)
  const flat = Math.abs(ax.y) > 0.8 && Math.abs(v.y) < 0.5;
  let resting = false;
  if (flat) { const t = s.body.translation(); downRay.origin = { x: t.x, y: t.y, z: t.z }; resting = !!world.castRay(downRay, 0.45, true, undefined, undefined, undefined, s.body); }
  s.body.setLinearDamping(resting ? 25 : 0);
  if (Math.abs(ax.y) > 0.8 || Math.hypot(v.x, v.y, v.z) > 0.4 || Math.hypot(w.x, w.y, w.z) > 0.6) { d.edgeT = 0; return; }
  d.edgeT = (d.edgeT ?? 0) + dt;
  if (d.edgeT < 0.5) return;
  d.edgeT = 0;
  // turn the nearer big face up: rotate the face normal toward +y (or -y)
  tq.crossVectors(ax, up).multiplyScalar(ax.y >= 0 ? 1 : -1);
  if (tq.lengthSq() < 1e-4) tq.set(0, 0, 1);
  tq.normalize().multiplyScalar(4);
  s.body.setLinvel({ x: v.x, y: 2.2, z: v.z }, true);
  s.body.setAngvel({ x: tq.x, y: tq.y, z: tq.z }, true);
}
function paint(d: SliceData, f: 0 | 1) {
  const img = d.tex[f].image.data as Uint8Array, g = d.butter[f];
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    const k = i * G + j, a = d.mask[k] ? g[k] : 0;
    // texture rows run bottom to top; columns along the slice's z (mirrored on the -x face)
    const col = f === 0 ? (G - 1 - j) : j;
    const o = (i * G + col) * 4;
    img[o] = 255; img[o + 1] = a > 1 ? 222 : 236; img[o + 2] = a > 1 ? 110 : 150; img[o + 3] = a ? (a > 1 ? 235 : 160) : 0;
  }
  d.tex[f].needsUpdate = true;
}
/** forget slices that were eaten */
export function dropSlice(p: Prop) { const i = slices.indexOf(p); if (i >= 0) slices.splice(i, 1); }

/** slices the players will want to see: new ones, not yet picked up (for the camera) */
export function freshSlices() {
  return slices.filter(s => s.alive && !s.grabbers.size && ((s.def.data as SliceData).bornT ?? 99) < 8);
}
