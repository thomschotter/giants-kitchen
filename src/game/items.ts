import * as THREE from 'three';
import { vox, boxes } from '../voxel/mesher';
import { scene, mesh, MAT } from '../render/renderer';
import { world, RAPIER, GR, ALL, grp } from '../physics/world';
import { CFG } from '../config';
import { COUNTER_H } from './layout';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';
import type { Chef } from './chef';

// Everything a cook can carry. An item is always in exactly one place: in a cook's hands, sitting in a slot on a
// worktop or station, flying (tossed), or loose on the floor (then it has a small physics body).

export type Kind = 'bun' | 'patty' | 'cooked' | 'burger' | 'root' | 'fries' | 'bottle' | 'potion';
export const DISH: Kind[] = ['burger', 'fries', 'potion'];          // what customers order
export const NAMES: Record<Kind, string> = {
  bun: 'moon bun', patty: 'ember patty', cooked: 'grilled patty', burger: 'Dragon Burger', root: 'mana root',
  fries: 'Mana Fries', bottle: 'empty bottle', potion: 'Fizzy Potion',
};

const S = 0.105;
function model(kind: Kind): THREE.Object3D {
  switch (kind) {
    case 'bun': return mesh(vox(9, 4, 9, S, (x, y, z) => {
      const r = Math.hypot(x - 4, z - 4); if (r > 4.4 - (y === 3 ? 1.2 : 0)) return null;
      if (y === 3 && (x * 5 + z * 3) % 7 === 0) return 0xfff3c8;                      // moon-dust sprinkles
      return y === 0 ? 0xd9a259 : 0xe7b465;
    }, [4.5, 0, 4.5]));
    case 'patty': return mesh(vox(8, 2, 8, S, (x, y, z) => (Math.hypot(x - 3.5, z - 3.5) < 3.9 ? ((x + z + y) % 3 === 0 ? 0xd9605a : 0xc24a46) : null), [4, 0, 4]));
    case 'cooked': return mesh(vox(8, 2, 8, S, (x, y, z) => (Math.hypot(x - 3.5, z - 3.5) < 3.9 ? (y === 1 && x % 2 === 0 ? 0x4a2a1a : 0x7a4228) : null), [4, 0, 4]));
    case 'burger': return mesh(vox(9, 8, 9, S, (x, y, z) => {
      const r = Math.hypot(x - 4, z - 4);
      if (y <= 1) return r < 4.4 ? 0xd9a259 : null;                                  // bottom bun
      if (y === 2) return r < 4.6 ? ((x + z) % 3 ? 0x6fcf5a : 0x55b545) : null;      // leaf
      if (y <= 4) return r < 4.2 ? (y === 4 && x % 2 ? 0x4a2a1a : 0x7a4228) : null;  // patty
      if (y === 5) return r < 4.3 ? 0xffc93a : null;                                 // melty cheese
      return r < 4.4 - (y === 7 ? 1.3 : 0) ? ((x * 5 + z * 3) % 7 === 0 && y === 7 ? 0xfff3c8 : 0xe7b465) : null;
    }, [4.5, 0, 4.5]));
    case 'root': return mesh(vox(6, 9, 6, S, (x, y, z) => {
      const r = Math.hypot(x - 2.5, z - 2.5);
      if (y >= 7) return (x === 2 || z === 3) && r < 2 ? 0x6fcf6a : null;              // leaves
      return r < 2.6 - Math.abs(y - 3.5) * 0.25 ? ((x + y) % 3 === 0 ? 0xb48af0 : 0x8f63d6) : null;
    }, [3, 0, 3]));
    case 'fries': return mesh(vox(7, 9, 5, S, boxes([
      [0, 0, 0, 6, 4, 4, 0x5aa7e8], [1, 3, 0, 5, 4, 0, 0xffe27a],                     // a blue paper cone with a star
      (x, y, z) => (y > 4 && (x + z * 2) % 3 !== 0 && z > 0 && z < 4 && x > 0 && x < 6 ? (y > 7 && (x + z) % 2 ? null : (x + y) % 2 ? 0xf6c445 : 0xe4a92e) : undefined),
    ]), [3.5, 0, 2.5]));
    case 'bottle': case 'potion': {
      const liquid = kind === 'potion';
      return mesh(vox(5, 9, 5, S, (x, y, z) => {
        const r = Math.hypot(x - 2, z - 2);
        if (y >= 7) return r < 1.2 ? (y === 8 ? 0x8a5a2a : 0xc7eef5) : null;          // neck and cork
        if (r > 2.4) return null;
        if (liquid && y < 6 && r < 2) return y === 5 ? 0xffb3f0 : (x + y) % 3 ? 0xe05ad8 : 0xff8ae8;
        return r > 1.6 ? 0xc7eef5 : (liquid ? 0xe05ad8 : null);
      }, [2.5, 0, 2.5]), liquid ? MAT.gloss : MAT.gloss);
    }
  }
}
const K = 0.105 / 0.085;
const HALF: Record<Kind, [number, number, number]> = Object.fromEntries(Object.entries({
  bun: [0.38, 0.17, 0.38], patty: [0.34, 0.09, 0.34], cooked: [0.34, 0.09, 0.34], burger: [0.38, 0.34, 0.38],
  root: [0.25, 0.38, 0.25], fries: [0.3, 0.38, 0.22], bottle: [0.21, 0.38, 0.21], potion: [0.21, 0.38, 0.21],
}).map(([k, v]) => [k, v.map(n => n * K)])) as Record<Kind, [number, number, number]>;

export interface Slot {
  id: string; x: number; y: number; z: number;
  items: Item[]; cap: number;
  accepts: (it: Item) => boolean;
  onPlace?: (it: Item) => void;
  onTake?: (it: Item) => void;
  /** items in this slot can't be picked up while true (e.g. something being worked on) */
  locked?: () => boolean;
}
export const slots: Slot[] = [];
export const addSlot = (s: Omit<Slot, 'items'> & { items?: Item[] }) => { const v = { items: [], ...s } as Slot; slots.push(v); return v; };

let nextId = 1;
export class Item {
  id = nextId++;
  kind: Kind; q = 1;                     // q: how well it was made, 0..1 (affects the tip a little)
  obj: THREE.Object3D;
  state: 'held' | 'slot' | 'loose' | 'fly' = 'loose';
  holder: Chef | null = null; slot: Slot | null = null; body: RAPIER.RigidBody | null = null;
  fly: { from: THREE.Vector3; to: THREE.Vector3; t: number; T: number; catcher: Chef | null; by: Chef } | null = null;
  constructor(kind: Kind) { this.kind = kind; this.obj = model(kind); scene.add(this.obj); }

  get pos() { return this.obj.position; }
  setKind(k: Kind) {
    const old = this.obj; this.kind = k; this.obj = model(k);
    this.obj.position.copy(old.position); this.obj.quaternion.copy(old.quaternion); scene.add(this.obj); scene.remove(old);
    if (this.body) { this.removeBody(); this.makeBody(); }
  }
  detach() {
    if (this.slot) { const s = this.slot; s.items.splice(s.items.indexOf(this), 1); this.slot = null; s.onTake?.(this); layoutSlot(s); }
    if (this.holder) { this.holder.held = null; this.holder = null; }
    this.removeBody(); this.fly = null;
  }
  toSlot(s: Slot) {
    this.detach();
    this.state = 'slot'; this.slot = s; s.items.push(this);
    layoutSlot(s);
    s.onPlace?.(this);
  }
  toHands(c: Chef) {
    this.detach();
    this.state = 'held'; this.holder = c; c.held = this;
  }
  drop(x: number, y: number, z: number, v = { x: 0, y: 0, z: 0 }) {
    this.detach();
    this.state = 'loose';
    this.obj.position.set(x, y, z);
    this.makeBody();
    this.body!.setLinvel(v, true);
  }
  makeBody() {
    const [hx, hy, hz] = HALF[this.kind], p = this.obj.position;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + hy, p.z).setLinearDamping(0.6).setAngularDamping(2));
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setMass(0.5).setFriction(0.8).setRestitution(0.15).setCollisionGroups(grp(GR.PROP, ALL & ~GR.COOK)), this.body);
    this.body.userData = { item: this };
  }
  removeBody() { if (this.body) { world.removeRigidBody(this.body); this.body = null; } }
  remove() { this.detach(); scene.remove(this.obj); const i = items.indexOf(this); if (i >= 0) items.splice(i, 1); }
}
export const items: Item[] = [];
export function spawnItem(kind: Kind) { const it = new Item(kind); items.push(it); return it; }

/** where items sit in a slot: one in the middle, several in a little row */
export function layoutSlot(s: Slot) {
  const n = s.items.length;
  s.items.forEach((it, i) => {
    const off = n > 1 ? (i - (n - 1) / 2) * 0.75 : 0;
    it.obj.position.set(s.x, s.y, s.z + off);
    it.obj.rotation.set(0, 0, 0);
  });
}

/** per frame: held items ride in the hands, flying items follow their arc, loose items follow their bodies */
export function updateItems(dt: number) {
  for (const it of items) {
    if (it.state === 'held' && it.holder) {
      const c = it.holder, p = c.parts.root.position, yaw = c.yaw;
      it.obj.position.set(p.x + Math.sin(yaw) * 0.55, p.y + 0.15 * CFG.cookScale + Math.sin(c.walk * 2) * 0.03, p.z + Math.cos(yaw) * 0.55);
      it.obj.rotation.set(0, yaw, 0);
    } else if (it.state === 'fly' && it.fly) {
      const f = it.fly; f.t += dt;
      const k = Math.min(1, f.t / f.T);
      it.obj.position.lerpVectors(f.from, f.to, k); it.obj.position.y += Math.sin(k * Math.PI) * (1.2 + f.from.distanceTo(f.to) * 0.18);
      it.obj.rotation.x += dt * 9;
      // a partner holding their finger down catches it on the way in
      const ct = f.catcher;
      if (ct && !ct.held && ct.ctrl && !ct.busy && k > 0.55 && it.obj.position.distanceTo(ct.parts.root.position) < 1.9) {
        it.toHands(ct); sfx.hup(ct.pitch); ct.catchT = 0.5; emit('catch', { by: ct, item: it, from: f.by }); continue;
      }
      if (k >= 1) landFlying(it);
    } else if (it.state === 'loose' && it.body) {
      const t = it.body.translation(), r = it.body.rotation(), hy = HALF[it.kind][1];
      it.obj.position.set(t.x, t.y - hy, t.z); it.obj.quaternion.set(r.x, r.y, r.z, r.w);
      if (t.y < -3) { it.body.setTranslation({ x: 0, y: 2, z: 2.5 }, true); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    }
  }
}
function landFlying(it: Item) {
  const p = it.obj.position;
  // landed on (or right next to) a spot that takes it: it goes in
  const s = nearestSlot(it, p.x, p.z, 1.3);
  if (s) { it.toSlot(s); sfx.tap(); puff(p.x, s.y + 0.2, p.z, { n: 4, color: 0xfff2c8, size: 0.08, up: 1 }); emit('toss:landed', { item: it, slot: s.id }); return; }
  it.drop(p.x, Math.max(p.y, 0.4), p.z); sfx.land(1);
  emit('toss:landed', { item: it, slot: null });
}
export function nearestSlot(it: Item, x: number, z: number, reach: number) {
  let best: Slot | null = null, bd = reach;
  for (const s of slots) {
    if (s.items.length >= s.cap || !s.accepts(it)) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
export const SLOT_Y = COUNTER_H + 0.02;
