import * as THREE from 'three';
import { vox, hashCell } from '../voxel/mesher';
import { scene, mesh, MAT } from '../render/renderer';
import { world, RAPIER, GR, ALL, grp, fixedBox, qz, qy, launchTo } from '../physics/world';
import { addProp, Prop } from '../interact/props';
import { makePad, padPost, Pad } from '../stations/pad';
import { plate, PLATE } from '../stations/plate';
import { cooks, Cook, setHopSnap } from '../characters/cook';
import { spawnDebris } from '../fx/debris';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { on, emit } from '../core/events';
import { ease, clamp } from '../core/math';
import { CFG, CH } from '../config';
import { giant, mouthWorld } from './giant';
import { NEST } from './kitchen';
import { addMess } from './mess';

// The breakfast corner from the prototype: egg, spoon catapult, stove and pan, service bell.
// (Version 0.2 turns this into the full Giant Breakfast recipe.)

export const STOVE = { x: -10.0, z: 0, h: 2.6, hw: 1.6 };
export const PAN = { x: STOVE.x, z: 0, y: STOVE.h + 0.1, r: 1.35 };
export const BELL = { x: -7.2, z: 4.4, h: 0.9 };
const SP = { px: -3.9, py: 0.62, rest: -0.3, up: 0.62, ang: -0.3, state: 'rest', t: 0, bowlLX: 1.77, bowlLY: 0.04, bowlRot: 0.3 };
const HANDLE = { top: 1.55 };
const panG = new THREE.Group();
let handlePad: Pad, panTilt = 0;
export let friedEgg: Prop | null = null;
let spoonBody: RAPIER.RigidBody, spoonG: THREE.Group, bellCol: RAPIER.Collider, bellG: THREE.Group;
export let egg: Prop;
const spoonLocal = (lx: number, ly: number, ang = SP.ang) => ({ x: SP.px + lx * Math.cos(ang) - ly * Math.sin(ang), y: SP.py + lx * Math.sin(ang) + ly * Math.cos(ang) });
let BOWL = { x: 0, y: 0 };
const inBowl = (p: { x: number; y: number; z: number }) => Math.abs(p.x - BOWL.x) < 1.25 && Math.abs(p.z) < 1.15 && p.y < BOWL.y + 2.4 && p.y > BOWL.y - 0.3;
const onHandle = (p: { x: number; z: number }, feet: number) => { const tip = spoonLocal(-3.5, 0, SP.rest); return p.x < SP.px - 1.2 && p.x > tip.x - 0.4 && Math.abs(p.z) < 0.7 && feet > 0.85; };

// ---------------------------------------------------------------- build
/** let go of the egg close to the spoon and it rolls into the bowl (same friendly assist as the toaster and the plate) */
function initSpoonAssist() {
  on('cook:release', ({ prop }: { prop: Prop }) => {
    if (prop !== egg || !egg.alive || egg.grabbers.size || SP.state !== 'rest') return;
    const t = egg.body.translation();
    if (inBowl(t)) return;
    const d = Math.hypot(t.x - BOWL.x, t.z);
    if (d > 3.4 || t.y > BOWL.y + 4) return;
    launchTo(egg.body, BOWL.x, BOWL.y + 0.9, 0, 0.5);
    egg.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    egg.safe = Math.max(egg.safe, 1.5);
    // over the heads of the cooks who carried it (and anyone standing in the bowl)
    egg.setGroups(ALL & ~GR.COOK); ghosts.push({ prop: egg, t: 0.6 });
    // anyone standing in the bowl hops out to make room
    for (const c of cooks) {
      const p = c.pos;
      if (!c.rescuing && inBowl({ x: p.x, y: c.groundY, z: p.z })) c.doHop(BOWL.x + 0.4, p.z >= 0 ? 2.3 : -2.3, 0, 0.8);
    }
  });
}
export function buildBreakfast() {
  initSpoonAssist();
  // stove
  fixedBox(STOVE.hw, STOVE.h / 2, STOVE.hw, STOVE.x, STOVE.h / 2, STOVE.z);
  {
    const s = 0.2, n = 16, ny = 13;
    const m = mesh(vox(n, ny, n, s, (x, y, z) => {
      const edge = x === 0 || z === 0 || x === n - 1 || z === n - 1;
      if (y === ny - 1) { const r = Math.hypot(x - 7.5, z - 7.5); if (r > 5.2 && r < 6.6) return 0xff7a2a; return edge ? 0x2b2a2e : 0x38373c; }
      if (y < 2) return 0x232226;
      if (x === n - 1 && (y === 6 || y === 7) && (z === 3 || z === 4 || z === 11 || z === 12)) return 0xd9a441;
      if (y === 9 && edge) return 0x7d7c84;
      return 0x46454b;
    }, [n / 2, 0, n / 2]), MAT.metal);
    m.position.set(STOVE.x, 0, STOVE.z); scene.add(m);
    // the burner's warm glow, brighter while something is frying
    burner.position.set(STOVE.x, STOVE.h + 0.6, STOVE.z); scene.add(burner);
  }
  // pan
  {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(PAN.x, PAN.y, PAN.z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(PAN.r + 0.1, 0.06, PAN.r + 0.1).setFriction(0.9).setCollisionGroups(grp(GR.STATIC, ALL)), b);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.07, 0.22, 0.3).setTranslation(Math.cos(a) * (PAN.r + 0.08), 0.24, Math.sin(a) * (PAN.r + 0.08)).setRotation(qy(-a)).setCollisionGroups(grp(GR.STATIC, ALL)), b);
    }
    const n = 32;
    const m = mesh(vox(n, 5, n, 0.1, (x, y, z) => {
      const r = Math.hypot(x - 15.5, z - 15.5);
      if (r > 15.4) return null;
      if (y === 0) return r > 13.5 ? 0x2a2a2e : 0x3c3c42;
      if (r > 13.6) return y === 4 ? 0x55555c : 0x2f2f34;
      return null;
    }, [n / 2, 0, n / 2]), MAT.metal);
    panG.position.set(PAN.x, PAN.y, PAN.z); scene.add(panG);
    m.position.y = -0.06; panG.add(m);
    // the handle reaches down toward the plate side; its end is a pad a cook can hop onto
    const L = 2.2, drop = PAN.y + 0.15 - HANDLE.top, len = Math.hypot(L, drop);
    const handle = mesh(vox(3, 2, Math.round(len / 0.1), 0.1, (x, y, z) => (z < 4 ? 0x2f2f34 : 0x7a4a2a), [1.5, 1, 0]));
    handle.position.set(0, 0.15, -PAN.r - 0.05); handle.rotation.x = Math.atan2(drop, L); handle.rotation.y = Math.PI; panG.add(handle);
    handlePad = makePad({ x: PAN.x, z: PAN.z - PAN.r - 0.05 - L - 0.35, hx: 0.5, hz: 0.45, top: HANDLE.top, down: HANDLE.top - 0.6, color: 0x7a4a2a, knob: 0x8e5a34, onPress: (c) => tipPan(c) });
    padPost(handlePad, 0x5e3e24);
  }
  // spoon catapult on a sugar-cube fulcrum
  spoonBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(SP.px, SP.py, 0).setRotation(qz(SP.rest)));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.75, 0.1, 0.3).setTranslation(-1.75, 0, 0).setFriction(1).setCollisionGroups(grp(GR.HANDLE, ALL)), spoonBody);
  {
    const rq = qz(SP.bowlRot), cr = Math.cos(SP.bowlRot), sr = Math.sin(SP.bowlRot);
    const part = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(SP.bowlLX + x * cr - y * sr, SP.bowlLY + x * sr + y * cr, z).setRotation(rq).setFriction(0.9).setCollisionGroups(grp(GR.LEVER, ALL & ~GR.COOK)), spoonBody);
    part(1.1, 0.08, 1.0, 0, 0, 0); part(0.08, 0.2, 1.0, 1.12, 0.18, 0); part(0.08, 0.14, 1.0, -1.12, 0.12, 0);
    part(1.1, 0.2, 0.08, 0, 0.18, 1.02); part(1.1, 0.2, 0.08, 0, 0.18, -1.02);
  }
  fixedBox(0.34, 0.3, 0.45, SP.px, 0.3, 0);
  const sugar = mesh(vox(7, 6, 9, 0.1, (x, y, z) => hashCell(x, y, z) < 0.15 ? 0xe9e4da : 0xfbf8f2, [3.5, 0, 4.5]));
  sugar.position.set(SP.px, 0, 0); scene.add(sugar);
  spoonG = new THREE.Group();
  {
    const steel = (x: number, y: number) => (y === 1 ? 0xd8dde3 : 0xaab2bb);
    spoonG.add(mesh(vox(36, 2, 6, 0.1, steel, [36, 1, 3]), MAT.metal));
    const tip = mesh(vox(8, 2, 8, 0.1, (x, y, z) => Math.hypot(x - 3.5, z - 3.5) < 4 ? steel(x, y) : null, [4, 1, 4]), MAT.metal);
    tip.position.x = -3.5; spoonG.add(tip);
    const bowl = new THREE.Group(); bowl.position.set(SP.bowlLX, SP.bowlLY, 0); bowl.rotation.z = SP.bowlRot;
    bowl.add(mesh(vox(24, 5, 22, 0.1, (x, y, z) => {
      const ex = (x - 11.5) / 12, ez = (z - 10.5) / 11, r = ex * ex + ez * ez;
      if (r > 1) return null;
      if (y === 0) return 0xb8c0c8;
      return r > 0.78 && y <= (r > 0.9 ? 4 : 3) ? (y === 4 ? 0xe4e9ee : 0xa3abb4) : null;
    }, [12, 1, 11]), MAT.metal));
    spoonG.add(bowl);
    const neck = mesh(vox(8, 2, 4, 0.1, steel, [0, 1, 2]), MAT.metal); neck.rotation.z = SP.bowlRot * 0.4; spoonG.add(neck);
  }
  spoonG.position.set(SP.px, SP.py, 0); scene.add(spoonG);
  BOWL = spoonLocal(SP.bowlLX, SP.bowlLY, SP.rest);
  // bell
  {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(BELL.x, BELL.h / 2, BELL.z));
    bellCol = world.createCollider(RAPIER.ColliderDesc.cylinder(BELL.h / 2, 0.62).setFriction(1).setCollisionGroups(grp(GR.STATIC, ALL)), b);
    bellG = new THREE.Group();
    const s = 0.1;
    const base = mesh(vox(15, 2, 15, s, (x, y, z) => Math.hypot(x - 7, z - 7) <= 7.2 ? (y ? 0x6e4a2e : 0x4f3320) : null, [7.5, 0, 7.5]));
    const dome = mesh(vox(13, 8, 13, s, (x, y, z) => { const r = Math.hypot(x - 6, z - 6), R = 6.3 * Math.sqrt(Math.max(0, 1 - (y / 7.5) ** 2)); return r <= R ? (y === 0 ? 0xb88a2c : 0xe8b84a) : null; }, [6.5, 0, 6.5]), MAT.metal);
    dome.position.y = 0.2;
    const knob = mesh(vox(3, 2, 3, s, () => 0xf3cf6a, [1.5, 0, 1.5]), MAT.metal); knob.position.y = 0.95;
    bellG.add(base, dome, knob); bellG.userData.dome = dome;
    bellG.position.set(BELL.x, 0, BELL.z); scene.add(bellG);
  }
  buildEgg();
  buildFry();
  // hop onto the middle of the spoon handle or the top of the bell, not their edges
  setHopSnap((col, x, z) => {
    if (!col) return null;
    if (col.parent() === spoonBody) return { x: clamp(x, spoonLocal(-3.3, 0, SP.rest).x, SP.px - 1.6), z: 0 };
    if (col === bellCol) return { x: BELL.x, z: BELL.z };
    return null;
  });
  on('cook:land', ({ cook }: { cook: Cook }) => onLand(cook));
  for (const t of [0, 1, 2]) arrows.push(makeArrow());
}

// ---------------------------------------------------------------- the egg
const EGG = { rx: 0.9, ry: 1.2 };
const eggProfile = (t: number) => EGG.rx * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.1 * t);
function buildEgg() {
  const s = 0.08, n = Math.ceil(EGG.rx * 2 / s) + 1, ny = Math.ceil(EGG.ry * 2 / s) + 1;
  const geo = vox(n, ny, n, s, (x, y, z) => {
    const px = (x + 0.5 - n / 2) * s, py = (y + 0.5 - ny / 2) * s, pz = (z + 0.5 - n / 2) * s;
    const t = py / EGG.ry;
    if (Math.abs(t) > 1) return null;
    const r = eggProfile(t);
    if (px * px + pz * pz > r * r) return null;
    if (hashCell(x, y, z) < 0.035) return 0xc9a57c;
    return t < -0.5 ? 0xeedcc0 : 0xf6e8d2;
  }, [n / 2, ny / 2, n / 2]);
  const pts: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = -1 + i / 5, r = eggProfile(t), k = i === 0 || i === 10 ? 1 : 12;
    for (let j = 0; j < k; j++) { const a = j / k * Math.PI * 2; pts.push(Math.cos(a) * r, t * EGG.ry, Math.sin(a) * r); }
  }
  egg = addProp({
    name: 'egg', kind: 'ingredient', object: mesh(geo, MAT.gloss), mass: 8, material: 'shell',
    shapes: [RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!], spawn: { x: NEST.x, y: EGG.ry + 0.05, z: NEST.z },
    friction: 0.55, restitution: 0.15, breakAt: 7, dropIn: true, respawnDelay: 1.6,
    onBreak: (p, w, v) => crackOnTable(w, v),
  });
  // a replacement egg always comes back to the towel
  egg.def.spawn = { x: NEST.x, y: EGG.ry + 0.05, z: NEST.z };
}
function crackOnTable(w: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }) {
  sfx.crack(); sfx.splat();
  spawnDebris(w, v, 14, [0xf6e8d2, 0xeedcc0, 0xfdf6ea], [0.18, 0.34], 4.5);
  spawnDebris(w, v, 9, [0xffb21a, 0xffc93a, 0xfff7e8], [0.2, 0.36], 3);
  addSplat(w.x, Math.max(0, w.y - EGG.ry), w.z);
  setTimeout(() => { if (!egg.alive && !fry.on) egg.spawn(true); }, 1700);
}
function crackInPan() {
  const p = egg.body.translation();
  if (fry.on) { egg.break(p, { x: 0, y: -2, z: 0 }); return; }      // one egg at a time in this pan
  egg.remove();
  sfx.crack(); sfx.splat();
  spawnDebris({ x: p.x, y: PAN.y + 0.3, z: p.z }, { x: 0, y: 0, z: 0 }, 10, [0xf6e8d2, 0xeedcc0, 0xfdf6ea], [0.18, 0.32], 3.5);
  const dx = p.x - PAN.x, dz = p.z - PAN.z, dd = Math.hypot(dx, dz), k = dd > 0.5 ? 0.5 / dd : 1;
  startFry(PAN.x + dx * k, PAN.z + dz * k);
  giant.react('yay');
  emit('egg:inpan');
}

// splats left on the table
const splatGeo = vox(26, 1, 26, 0.1, (x, y, z) => {
  const r = Math.hypot(x - 12.5, z - 12.5) + Math.sin(Math.atan2(z - 12.5, x - 12.5) * 5) * 1.6 + (hashCell(x, 0, z) - 0.5) * 1.5;
  if (r > 12) return null;
  return r < 4.5 ? 0xffb21a : 0xf4efe4;
}, [13, 0, 13], false);
const splats: { m: THREE.Mesh; t: number }[] = [];
function addSplat(x: number, y: number, z: number) {
  const m = new THREE.Mesh(splatGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, transparent: true, opacity: 0.92 }));
  m.position.set(x, y + 0.01, z); m.rotation.y = Math.random() * 6; m.scale.setScalar(0.2); m.receiveShadow = true;
  scene.add(m); splats.push({ m, t: 0 });
  addMess('egg', x, z, { r: 1.25, mesh: m });     // the mess system owns it from now on (footprints, cleaning)
}

// ---------------------------------------------------------------- frying
const fry = { on: false, t: 0, group: new THREE.Group(), white: null as any as THREE.Mesh, yolk: null as any as THREE.Mesh, sizzleT: 0 };
export const DONE = { raw: 3.5, ok: 13, burnt: 21 };
const COL = { rawW: new THREE.Color(0xd9d7cf), cookW: new THREE.Color(0xffffff), brownW: new THREE.Color(0xc88a4a), burntW: new THREE.Color(0x3a2a1e), yolkRaw: new THREE.Color(0xffa31a), yolkDone: new THREE.Color(0xffc23a), yolkBurnt: new THREE.Color(0x5a3a1a) };
function buildFry() {
  fry.white = new THREE.Mesh(vox(24, 1, 24, 0.09, (x, y, z) => {
    const a = Math.atan2(z - 11.5, x - 11.5), r = Math.hypot(x - 11.5, z - 11.5) + Math.sin(a * 4) + Math.sin(a * 7 + 1) * 0.6;
    return r < 11 ? (r > 9.4 ? 0xe9d2a8 : 0xffffff) : null;
  }, [12, 0, 12], false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, transparent: true, opacity: 0.75 }));
  fry.yolk = new THREE.Mesh(vox(8, 4, 8, 0.09, (x, y, z) => Math.hypot(x - 3.5, z - 3.5) < 3.9 * Math.sqrt(Math.max(0, 1 - (y / 3.6) ** 2)) ? 0xffffff : null, [4, 0, 4]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 }));
  fry.yolk.position.set(0.15, 0.09, -0.1);
  fry.white.receiveShadow = true; fry.yolk.castShadow = true;
  fry.group.add(fry.white, fry.yolk); fry.group.visible = false; scene.add(fry.group);
}
function startFry(x: number, z: number) {
  fry.on = true; fry.t = 0; fry.group.visible = true;
  fry.group.position.set(x, PAN.y + 0.02, z); fry.group.scale.setScalar(0.3); fry.group.rotation.set(0, Math.random() * 6, 0);
}
export const fryStage = () => fry.t < DONE.raw ? 'raw' : fry.t < DONE.ok ? 'perfect' : fry.t < DONE.burnt ? 'brown' : 'burnt';
const burner = new THREE.PointLight(0xff7a2a, 1.2, 7, 1.8);
let flick = 0;
function updateFry(dt: number) {
  flick += dt;
  const want = (fry.on ? 4 : 1.2) * (1 + Math.sin(flick * 11) * 0.06 + Math.sin(flick * 6.1) * 0.05);
  burner.intensity += (want - burner.intensity) * Math.min(1, dt * 3);
  if (!fry.on) return;
  fry.t += dt;
  fry.group.scale.setScalar(Math.min(1, fry.group.scale.x + dt * 4));
  const t = fry.t, w = fry.white.material as THREE.MeshStandardMaterial, y = fry.yolk.material as THREE.MeshStandardMaterial;
  if (t < DONE.raw) { w.color.copy(COL.rawW).lerp(COL.cookW, t / DONE.raw); w.opacity = 0.75 + 0.25 * t / DONE.raw; y.color.copy(COL.yolkRaw); }
  else if (t < DONE.ok) { w.color.copy(COL.cookW); w.opacity = 1; y.color.copy(COL.yolkRaw).lerp(COL.yolkDone, (t - DONE.raw) / (DONE.ok - DONE.raw)); }
  else if (t < DONE.burnt) { const k = (t - DONE.ok) / (DONE.burnt - DONE.ok); w.color.copy(COL.cookW).lerp(COL.brownW, k); y.color.copy(COL.yolkDone).lerp(COL.yolkBurnt, k * 0.6); }
  else { const k = Math.min(1, (t - DONE.burnt) / 4); w.color.copy(COL.brownW).lerp(COL.burntW, k); y.color.copy(COL.yolkDone).lerp(COL.yolkBurnt, 0.6 + 0.4 * k); }
  fry.sizzleT -= dt;
  if (fry.sizzleT <= 0) {
    fry.sizzleT = 0.12 + Math.random() * 0.1;
    sfx.sizzle(t > DONE.ok ? 1.3 : 1);
    const p = fry.group.position;
    if (t < DONE.raw) puff(p.x + (Math.random() - 0.5) * 1.6, p.y + 0.1, p.z + (Math.random() - 0.5) * 1.6, { n: 1, color: 0xffffff, size: 0.08, spread: 0.2, up: 0.6, life: 0.3, grav: 0 });
    // hot oil spits little golden droplets out over the rim now and then
    if (t < DONE.burnt && Math.random() < 0.35) { const a = Math.random() * Math.PI * 2; puff(p.x + Math.cos(a) * 1.1, p.y + 0.15, p.z + Math.sin(a) * 1.1, { n: 1, color: 0xffe08a, size: 0.06, spread: 1.8, up: 3, life: 0.5, grav: -14, drag: 0.5 }); }
    // soft steam while it cooks, before any smoke
    if (t > DONE.raw * 0.5 && t < DONE.ok && Math.random() < 0.6) puff(p.x + (Math.random() - 0.5) * 1.2, p.y + 0.4, p.z + (Math.random() - 0.5) * 1.2, { n: 1, color: 0xf4f1ec, size: 0.22, spread: 0.25, up: 1.1, life: 1.4, grav: 0.6, drag: 1.5 });
    if (t > DONE.ok) puff(p.x, p.y + 0.3, p.z, { n: t > DONE.burnt ? 3 : 1, color: t > DONE.burnt ? 0x3c3530 : 0xd9d2c8, size: 0.28, spread: 0.6, up: 1.6, life: 1.6, grav: 1.2, drag: 1 });
  }
}

// ---------------------------------------------------------------- spoon
const ghosts: { prop?: Prop; t: number }[] = [];
export function fireSpoon(by: Cook | null) {
  if (SP.state !== 'rest') return;
  SP.state = 'launch'; SP.t = 0;
  sfx.spoon();
  let launched = false;
  if (egg.alive && inBowl(egg.body.translation())) {
    const p = egg.body.translation();
    for (const c of [...egg.grabbers]) c.letGo();
    // stomping the outer half of the handle gives full power; nearer the fulcrum it falls short
    const bp = by ? by.pos : { x: SP.px - 3 };
    const lx = (SP.px - bp.x) / Math.cos(SP.rest);
    const power = clamp((lx - 1.2) / (1.9 - 1.2), 0.3, 1) * (0.97 + Math.random() * 0.06);   // full power over most of the handle
    // where the egg sits in the bowl nudges the aim a little, but a full stomp always lands in the pan
    const ex = clamp((p.x - BOWL.x) * 0.5, -0.4, 0.4), ez = clamp(p.z * 0.6, -0.45, 0.45) + (Math.random() - 0.5) * 0.3;
    const tx = BOWL.x + (PAN.x + ex - BOWL.x) * power;
    const v = launchTo(egg.body, tx, power > 0.9 ? PAN.y + 1.2 : 0.9, PAN.z + ez * power, 0.55 + 0.5 * power);
    egg.body.setAngvel({ x: (Math.random() - 0.5) * 6, y: 0, z: 4 + Math.random() * 3 }, true);
    egg.lastV = v; egg.safe = 0; egg.noGrab = 1.2;
    egg.setGroups(ALL & ~GR.LEVER & ~GR.HANDLE);
    ghosts.push({ prop: egg, t: 0.35 });
    giant.react('ooh');
    launched = true;
  }
  for (const c of cooks) {
    if (c === by || c.rescuing) continue;
    if (inBowl(c.pos)) {
      c.fling(PAN.x + (Math.random() - 0.3) * 3.2, PAN.y + 1.2, PAN.z + (Math.random() - 0.5) * 3.6, 1.1);
      launched = true;
    }
  }
  if (!launched) setTimeout(() => giant.react('puzzled'), 250);
}
function stepSpoon(dt: number) {
  SP.t += dt;
  if (SP.state === 'launch') {
    SP.ang = SP.rest + (SP.up - SP.rest) * ease(Math.min(1, SP.t / 0.14));
    if (SP.t > 0.7) { SP.state = 'return'; SP.t = 0; }
  } else if (SP.state === 'return') {
    SP.ang += (SP.rest - SP.ang) * Math.min(1, dt * 4);
    if (Math.abs(SP.ang - SP.rest) < 0.01) { SP.ang = SP.rest; SP.state = 'rest'; sfx.clink(); }
  }
  spoonBody.setNextKinematicRotation(qz(SP.ang));
  for (let i = ghosts.length - 1; i >= 0; i--) {
    ghosts[i].t -= dt;
    if (ghosts[i].t <= 0) { const p = ghosts[i].prop; if (p?.alive && !p.grabbers.size) p.setGroups(ALL); ghosts.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- landing on things
function onLand(c: Cook) {
  const p = c.pos, feet = c.groundY;
  if (onHandle(p, feet) && SP.state === 'rest') fireSpoon(c);
  if (Math.hypot(p.x - BELL.x, p.z - BELL.z) < 0.9 && feet > BELL.h - 0.25) ringBell();
  if (Math.hypot(p.x - PAN.x, p.z - PAN.z) < PAN.r + 0.2 && feet > PAN.y - 0.2) {
    // hot pan: ow ow ow, hop straight back out
    setTimeout(() => {
      const q = c.pos;
      launchTo(c.body, STOVE.x + STOVE.hw + 1.6, CH, q.z * 1.2 + (q.z >= 0 ? 0.8 : -0.8), 0.9);
      c.tumble = 0.9; sfx.ow(c.pitch);
      puff(q.x, q.y, q.z, { n: 6, color: 0xd9d2c8, size: 0.22, spread: 1, up: 2.5, life: 0.9, grav: 1 });
    }, 250);
  }
}

// ---------------------------------------------------------------- tipping the egg out of the pan
function tipPan(c: Cook) {
  panTilt = 1;
  if (!fry.on) { setTimeout(() => handlePad.release(), 400); giant.react('puzzled'); return; }
  const from = fry.group.position.clone();
  fry.on = false;
  const stage = fryStage();
  // the egg in the pan becomes a real object you can carry (its own copy of the fried-egg model)
  const g = fry.group.clone(true);
  g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.material = (m.material as THREE.Material).clone(); });
  g.rotation.set(0, 0, 0); g.scale.setScalar(1); g.position.set(0, 0, 0);
  fry.group.visible = false;
  friedEgg = addProp({
    name: 'fried egg', kind: 'ingredient', object: g, mass: 1.2, material: 'food',
    shapes: [RAPIER.ColliderDesc.cylinder(0.06, 0.95)], spawn: { x: from.x, y: from.y + 0.3, z: from.z },
    friction: 1, restitution: 0, angularDamping: 2, data: { stage, t: fry.t },
  });
  // aim for the plate if it is anywhere near, otherwise onto the table on the handle side.
  // The flip is a scripted arc (the body rides it kinematically), so nothing in the way can knock it off course.
  const pt = plate?.alive ? plate.body.translation() : null;
  const near = !!pt && Math.hypot(pt.x - PAN.x, pt.z - PAN.z) < 9;
  const to = new THREE.Vector3(near ? pt!.x + (Math.random() - 0.5) * 0.4 : PAN.x, (near ? pt!.y : 0) + 0.35, near ? pt!.z + (Math.random() - 0.5) * 0.4 : PLATE.z);
  friedEgg.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  flip = { p: friedEgg, from: new THREE.Vector3(from.x, from.y + 0.3, from.z), to, t: 0, T: 0.9 };
  friedEgg.noGrab = 1.2;
  friedEgg.def.spawn = { x: PLATE.x, y: 1.2, z: PLATE.z };   // if it ever falls off the table, it comes back by the plate
  sfx.whoosh(); sfx.boing();
  giant.react('ooh');
  emit('egg:flipped', { stage, by: c });
  setTimeout(() => handlePad.release(), 700);
  setTimeout(() => { if (!egg.alive) egg.spawn(true); }, 3000);   // another egg waits in the nest
}

// ---------------------------------------------------------------- the bell (serving is handled by the recipe)
let bellWob = 0, bellCD = 0;
const plates: THREE.Mesh[] = [];
const plateGeo = vox(16, 1, 16, 0.1, (x, y, z) => { const r = Math.hypot(x - 7.5, z - 7.5); return r < 8 ? (r > 6.2 ? 0xe9f0f4 : r > 5.6 ? 0x5f8fc0 : 0xfafcfd) : null; }, [8, 0, 8]);
export let served = 0;
function ringBell() {
  if (bellCD > 0) return;
  bellCD = 1.2; bellWob = 1;
  sfx.ding();
  emit('bell:rung');
}
/** a stack of clean plates grows by the giant's hand, one per meal */
export function stackPlate() {
  const m = mesh(plateGeo); m.position.set(-12.6, 0.02 + plates.length * 0.12, 3.2); scene.add(m); plates.push(m);
  served++;
}

// ---------------------------------------------------------------- hint arrows (wordless nudges)
const arrowGeo = vox(5, 1, 5, 0.12, (x, y, z) => (z === 2 && x < 4) || (Math.abs(z - 2) === 4 - x) || (Math.abs(z - 2) === 3 - x && x < 3) ? 0xffffff : null, [2.5, 0, 2.5], false);
const arrows: THREE.Mesh[] = [];
function makeArrow() { const m = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0 })); m.rotation.z = -Math.PI / 2; scene.add(m); return m; }
let bowlWait = 0, timeAcc = 0;
export let bellHint = false;
export const setBellHint = (v: boolean) => { bellHint = v; };
function updateHints(dt: number) {
  timeAcc += dt;
  const resting = egg.alive && inBowl(egg.body.translation()) && !egg.grabbers.size && SP.state === 'rest';
  bowlWait = resting ? bowlWait + dt : 0;
  const tip = spoonLocal(-2.9, 0, SP.rest);
  const show = (m: THREE.Mesh, onn: boolean, x: number, y: number, z: number) => {
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.opacity += ((onn ? 0.9 : 0) - mat.opacity) * Math.min(1, dt * 6);
    m.visible = mat.opacity > 0.02;
    m.position.set(x, y + 1.6 + Math.abs(Math.sin(timeAcc * 5)) * 0.5, z);
  };
  show(arrows[0], bowlWait > 2.5, tip.x, tip.y, 0);
  show(arrows[1], fry.on && fryStage() === 'perfect' && fry.t > DONE.raw + 2, handlePad.x, handlePad.top, handlePad.z);
  show(arrows[2], bellHint, BELL.x, BELL.h, BELL.z);
  bellCD -= dt; bellWob = Math.max(0, bellWob - dt * 1.5);
  const nudge = bellHint ? Math.max(0, Math.sin(timeAcc * 6)) * 0.06 : 0;
  panTilt = Math.max(0, panTilt - dt * 1.6);
  panG.rotation.x = -Math.sin(Math.min(1, panTilt) * Math.PI) * 0.35;
  bellG.userData.dome.rotation.z = Math.sin(timeAcc * 40) * 0.12 * bellWob + nudge * Math.sin(timeAcc * 20);
  bellG.userData.dome.scale.setScalar(1 + bellWob * 0.08);
}

// ---------------------------------------------------------------- per step / per frame
let flip: { p: Prop; from: THREE.Vector3; to: THREE.Vector3; t: number; T: number } | null = null;
const fq = new THREE.Quaternion(), fax = new THREE.Vector3(1, 0, 0);
function stepFlip(dt: number) {
  if (!flip) return;
  const f = flip;
  if (!f.p.alive) { flip = null; return; }
  f.t += dt;
  const u = Math.min(1, f.t / f.T);
  const h = 3.2;                                                    // height of the arc above the higher end
  const y = f.from.y + (f.to.y - f.from.y) * u + 4 * h * u * (1 - u);
  f.p.body.setNextKinematicTranslation({ x: f.from.x + (f.to.x - f.from.x) * u, y, z: f.from.z + (f.to.z - f.from.z) * u });
  f.p.body.setNextKinematicRotation(fq.setFromAxisAngle(fax, u * Math.PI * 2));   // one full flip
  if (u >= 1) {
    f.p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    f.p.body.setLinvel({ x: 0, y: -1, z: 0 }, true); f.p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    flip = null;
  }
}
export function stepBreakfast(dt: number) { stepSpoon(dt); stepFlip(dt); }
/** after the physics step, before props update their impact memory */
export function postStepBreakfast() {
  if (egg.alive && egg.safe <= 0) {
    const t = egg.body.translation(), v = egg.body.linvel(), lv = egg.lastV;
    const dv = Math.hypot(v.x - lv.x, v.y - lv.y, v.z - lv.z);
    const inPan = Math.hypot(t.x - PAN.x, t.z - PAN.z) < PAN.r + 0.35 && t.y > PAN.y - 0.3;
    if (inPan && (dv > 1.5 || Math.hypot(v.x, v.y, v.z) < 0.4)) crackInPan();
  }
}
export function frameBreakfast(dt: number) {
  spoonG.rotation.z = SP.ang;
  updateFry(dt); updateHints(dt);
  for (let i = splats.length - 1; i >= 0; i--) {
    const s = splats[i]; s.t += dt;
    s.m.scale.setScalar(Math.min(1, 0.2 + s.t * 6));
    if (s.t > 0.5) splats.splice(i, 1);           // grown: from here on it is just a mess on the table
  }
  // the giant watches the egg, the flying breakfast, or the bell when it's ready
  if (bellHint && Math.floor(timeAcc / 1.5) % 2) giant.lookAt = bellG.position;
  else if (fry.on && fryStage() === 'perfect' && Math.floor(timeAcc / 1.5) % 2) giant.lookAt = panG.position;
  else if (egg.alive) giant.lookAt = egg.object.position;
  else if (fry.on) giant.lookAt = fry.group.position;
  else giant.lookAt = null;
}
export function focusPoints(out: THREE.Vector3[]) {
  if (fry.on) out.push(new THREE.Vector3(PAN.x, 0, PAN.z), new THREE.Vector3(handlePad.x, 0, handlePad.z));
  if (egg.alive && egg.noGrab > 0) { const t = egg.body.translation(); out.push(new THREE.Vector3(t.x, 0, t.z), new THREE.Vector3(PAN.x, 0, PAN.z)); }
}
export const debugBreakfast = { SP, PAN, fry, plates, fireSpoon, ringBell, tipPan: () => tipPan(cooks[0]), fryStage, get friedEgg() { return friedEgg; }, get BOWL() { return BOWL; } };
