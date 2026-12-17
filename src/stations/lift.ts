import * as THREE from 'three';
import { world, RAPIER, GR, ALL, grp, fixedBox } from '../physics/world';
import { scene, mesh, MAT } from '../render/renderer';
import { vox, shade } from '../voxel/mesher';
import { addProp, Prop } from '../interact/props';
import { cooks, type Cook } from '../characters/cook';
import { makePad, padPost, Pad } from './pad';
import { emit } from '../core/events';
import { sfx } from '../audio/sfx';

// The garnish lift: a cooperative lever (brief section 10, "lever operation").
// One cook stands on the brass pad and holds it down; while it is held, the lift platform beside the spice shelf
// rises. The other cook (or anything put on the platform) rides up to the shelf, where the garnish lives.
// Step off the pad and the lift sinks back down, gently. Garnish on the plate makes the giant very happy.
export const SHELF = { x: -3.7, z: -7.9, hx: 1.25, hz: 1.05, top: 3.2 };
export const LIFT = { x: -1.55, z: -7.9, h: 0.85, low: 0.15, high: SHELF.top, speed: 1.3 };
export const LIFT_PAD = { x: 0.3, z: -6.0 };
export const lift = { y: LIFT.low, held: false, rides: 0, heldBy: null as number | null };
let body: RAPIER.RigidBody, g: THREE.Group, pad: Pad;
export const garnish: Prop[] = [];
const counted = new Set<Cook>();
let hum = 0;

export function buildLift() {
  // the spice shelf: a sturdy wooden block with a lip, too tall to hop onto
  const s = 0.1, nx = Math.round(SHELF.hx * 2 / s), ny = Math.round(SHELF.top / s), nz = Math.round(SHELF.hz * 2 / s);
  const shelf = mesh(vox(nx, ny, nz, s, (x, y, z) => {
    const plank = Math.floor(y / 6) % 2;
    if (y === ny - 1 && (x === 0 || x === nx - 1 || z === 0 || z === nz - 1)) return 0x7a4a26;
    return shade(plank ? 0xb98251 : 0xa9733f, x, y, z, 0.05, 3, 2);
  }, [nx / 2, 0, nz / 2]));
  shelf.position.set(SHELF.x, 0, SHELF.z); scene.add(shelf);
  fixedBox(SHELF.hx, SHELF.top / 2, SHELF.hz, SHELF.x, SHELF.top / 2, SHELF.z, 0.9);
  // a low lip on three sides (open toward the lift) keeps the round garnish from rolling off when a cook bumps it
  const lipH = 0.3, lb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const lips: [number, number, number, number][] = [[0.06, SHELF.hz, SHELF.x - SHELF.hx + 0.06, SHELF.z],
    [SHELF.hx, 0.06, SHELF.x, SHELF.z - SHELF.hz + 0.06], [SHELF.hx, 0.06, SHELF.x, SHELF.z + SHELF.hz - 0.06]];
  for (const [hx, hz, x, z] of lips) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, lipH / 2, hz).setTranslation(x, SHELF.top + lipH / 2, z).setFriction(0.6).setCollisionGroups(grp(GR.STATIC, ALL & ~GR.COOK)), lb);
    const lx = Math.max(1, Math.round(hx * 2 / s)), lz = Math.max(1, Math.round(hz * 2 / s));
    const lm = mesh(vox(lx, 3, lz, s, (a, b, c) => shade(0x7a4a26, a, b, c, 0.05, 2, 2), [lx / 2, 0, lz / 2]));
    lm.position.set(x, SHELF.top, z); scene.add(lm);
  }
  // two brass rails and a grill platform
  for (const dz of [-LIFT.h - 0.12, LIFT.h + 0.12]) {
    const n = Math.round((SHELF.top + 0.9) / 0.1);
    const rail = mesh(vox(2, n, 2, 0.1, (x, y, z) => shade(0xc9a04a, x, y, z, 0.05, 2, 1), [1, 0, 1]), MAT.metal);
    rail.position.set(LIFT.x + LIFT.h, 0, LIFT.z + dz); scene.add(rail);
  }
  const m = Math.round(LIFT.h * 2 / 0.1);
  g = new THREE.Group();
  g.add(mesh(vox(m, 2, m, 0.1, (x, y, z) => (y === 1 && (x + z) % 3 === 0 ? 0x5a5a60 : shade(0x8a8f96, x, y, z, 0.04, 2, 2)), [m / 2, 2, m / 2]), MAT.metal));
  g.position.set(LIFT.x, LIFT.low, LIFT.z); scene.add(g);
  body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(LIFT.x, LIFT.low - 0.1, LIFT.z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(LIFT.h, 0.1, LIFT.h).setFriction(1).setCollisionGroups(grp(GR.HANDLE, ALL)), body);
  // the hold-down pad that works it
  pad = makePad({ x: LIFT_PAD.x, z: LIFT_PAD.z, hx: 0.55, hz: 0.5, top: 1.3, down: 0.75, color: 0xb8892e, knob: 0xe0b552, onPress: (c) => press(c) });
  padPost(pad, 0x7a5a24);
  // garnish on the shelf
  garnish.push(makeParsley(SHELF.x - 0.5, SHELF.z + 0.45), makeCherryTomato(SHELF.x - 0.55, SHELF.z - 0.55));
}

function press(c: Cook) {
  lift.held = true; lift.heldBy = cooks.indexOf(c);
  sfx.clink();
  emit('lift:held', { by: c });
}

export function stepLift(dt: number) {
  // the pad stays down for as long as someone stands on it
  if (pad.held && !pad.riders().length && pad.cd <= 0) { pad.release(); lift.held = false; lift.heldBy = null; emit('lift:released'); }
  const before = lift.y;
  const target = lift.held ? LIFT.high : LIFT.low;
  const v = lift.held ? LIFT.speed : LIFT.speed * 0.8;
  lift.y += Math.sign(target - lift.y) * Math.min(Math.abs(target - lift.y), v * dt);
  // a soft motor whirr while it moves
  hum -= dt;
  if (Math.abs(lift.y - before) > 1e-4 && hum <= 0) { hum = 0.25; sfx.whirr(lift.held ? 1 : 0.6); }
  if (before < LIFT.high - 0.01 && lift.y >= LIFT.high - 0.01) sfx.clink();
  // a ride counts for each cook who is up there with it at the top (also one who hopped on on the way up)
  if (lift.y <= LIFT.low + 0.01) counted.clear();
  else if (lift.y >= LIFT.high - 0.01) {
    const up = riders().filter(c => !counted.has(c));
    if (up.length) { for (const c of up) counted.add(c); lift.rides += up.length; emit('lift:top', { riders: up }); }
  }
  body.setNextKinematicTranslation({ x: LIFT.x, y: lift.y - 0.1, z: LIFT.z });
  g.position.y = lift.y;
}
export function riders() {
  return cooks.filter(c => !c.rescuing && Math.abs(c.pos.x - LIFT.x) < LIFT.h + 0.2 && Math.abs(c.pos.z - LIFT.z) < LIFT.h + 0.2 && Math.abs(c.groundY - lift.y) < 0.4);
}
export function liftState() {
  return { y: +lift.y.toFixed(2), held: lift.held, heldBy: lift.heldBy, riders: riders().map(c => cooks.indexOf(c)), rides: lift.rides,
    padDown: pad.held, garnish: garnish.map(p => { const t = p.alive ? p.body.translation() : null; return { name: p.def.name, onShelf: !!t && t.y > SHELF.top - 0.2, x: t ? +t.x.toFixed(2) : null, z: t ? +t.z.toFixed(2) : null }; }) };
}

// ---------------------------------------------------------------- garnish
function makeParsley(x: number, z: number) {
  const s = 0.1, n = 14, h = 10;
  const geo = vox(n, h, n, s, (xx, y, zz) => {
    const cx = xx - n / 2 + 0.5, cz = zz - n / 2 + 0.5;
    if (y < 5) return Math.abs(cx) < 1 && Math.abs(cz) < 1 ? 0x5f9a3a : null;     // the stalk
    const r = Math.hypot(cx, cz, (y - 7.5) * 1.3);
    if (r > 6.2 || (xx * 5 + y * 3 + zz * 7) % 9 === 0) return null;
    return shade(r > 4.5 ? 0x3f8f3a : 0x4fa645, xx, y, zz, 0.08, 2, 2);
  }, [n / 2, 0, n / 2]);
  const o = new THREE.Group(); const m = mesh(geo, MAT.matte); m.position.y = -0.45; o.add(m);
  return addProp({
    name: 'parsley', kind: 'ingredient', object: o, mass: 0.8, material: 'soft',
    shapes: [RAPIER.ColliderDesc.cylinder(0.45, 0.5)], spawn: { x, y: SHELF.top + 0.5, z }, friction: 1.0, angularDamping: 3, data: { garnish: true },
  });
}
function makeCherryTomato(x: number, z: number) {
  const R = 0.42, s = 0.07, n = Math.ceil(R * 2 / s) + 1;
  const geo = vox(n, n, n, s, (xx, y, zz) => {
    const px = (xx + 0.5 - n / 2) * s, py = (y + 0.5 - n / 2) * s, pz = (zz + 0.5 - n / 2) * s;
    if (Math.hypot(px, py, pz) > R) return null;
    if (py > R * 0.7 && Math.hypot(px, pz) < 0.12) return 0x3f8f3a;
    return shade(0xe2412e, xx, y, zz, 0.07, 3, 1);
  }, [n / 2, n / 2, n / 2]);
  return addProp({
    name: 'cherry tomato', kind: 'ingredient', object: mesh(geo, MAT.gloss), mass: 0.9, material: 'food',
    shapes: [RAPIER.ColliderDesc.ball(R)], spawn: { x, y: SHELF.top + 0.5, z }, friction: 0.7, restitution: 0.2, angularDamping: 1.2, data: { garnish: true },
  });
}
