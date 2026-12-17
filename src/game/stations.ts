import * as THREE from 'three';
import { addSlot, spawnItem, Item, Slot, SLOT_Y, type Kind } from './items';
import { GRILL, FRYER, FOUNTAIN, CRATES, CRATE_Z, CRATE_H, ISLAND, ISLAND_SLOTS, COUNTER_H } from './layout';
import { grillDragon, fountainCrystal, lights } from './build';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';

// Crates hand out raw ingredients; the grill and the fountain need a cook to work them (a minigame);
// the cauldron fryer cooks on its own; the assembly table turns a bun and a grilled patty into a burger.

export const crates = CRATES.map(c => ({ kind: c.kind as Kind, x: c.x, z: CRATE_Z, y: CRATE_H }));

export interface Workable { id: 'grill' | 'fountain'; x: number; z: number; slot: Slot; game: 'flip' | 'stir'; busyBy: number | null; canWork(): boolean; finish(q: number): void; }

export const grillSlot = addSlot({ id: 'grill', x: GRILL.x, y: SLOT_Y, z: GRILL.z + 0.1, cap: 1,
  accepts: it => it.kind === 'patty' || it.kind === 'cooked', locked: () => grillStation.busyBy !== null,
  onPlace: it => { if (it.kind === 'patty') { sfx.sizzle(1.4); emit('grill:loaded'); } } });
export const fountainSlot = addSlot({ id: 'fountain', x: FOUNTAIN.x, y: SLOT_Y, z: FOUNTAIN.z + 0.1, cap: 1,
  accepts: it => it.kind === 'bottle' || it.kind === 'potion', locked: () => fountainStation.busyBy !== null,
  onPlace: () => sfx.clink() });
export const fryerSlot = addSlot({ id: 'fryer', x: FRYER.x, y: COUNTER_H - 0.15, z: FRYER.z + 0.1, cap: 1,
  accepts: it => it.kind === 'root',
  onPlace: () => { fry.t = 0; sfx.splat(0.6); puff(FRYER.x, COUNTER_H, FRYER.z, { n: 8, color: 0xb8ff6a, size: 0.12, up: 2 }); emit('fryer:loaded'); },
  onTake: () => { fry.t = 0; } });
const fry = { t: 0, bubT: 0 };
export const FRY_TIME = 6;

export const grillStation: Workable = {
  id: 'grill', x: GRILL.x, z: GRILL.z, slot: grillSlot, game: 'flip', busyBy: null,
  canWork: () => grillSlot.items[0]?.kind === 'patty',
  finish(q) { const it = grillSlot.items[0]; if (it) { it.setKind('cooked'); it.q = q; } emit('grill:done', { q }); },
};
export const fountainStation: Workable = {
  id: 'fountain', x: FOUNTAIN.x, z: FOUNTAIN.z, slot: fountainSlot, game: 'stir', busyBy: null,
  canWork: () => fountainSlot.items[0]?.kind === 'bottle',
  finish(q) { const it = fountainSlot.items[0]; if (it) { it.setKind('potion'); it.q = q; } emit('fountain:done', { q }); },
};
export const workables = [grillStation, fountainStation];

// three spots on the assembly table: anything can wait there; a bun and a grilled patty become a Dragon Burger
export const islandSlots = ISLAND_SLOTS.map((dx, i) => addSlot({
  id: 'island' + i, x: ISLAND.x + dx, y: SLOT_Y, z: ISLAND.z, cap: 2,
  accepts(it) {
    const here = this.items as Item[];
    if (!here.length) return true;
    if (here.length === 1) return (here[0].kind === 'bun' && it.kind === 'cooked') || (here[0].kind === 'cooked' && it.kind === 'bun');
    return false;
  },
  onPlace() {
    const here = (this as Slot).items;
    if (here.length === 2) {
      const patty = here.find(i => i.kind === 'cooked')!, bun = here.find(i => i.kind === 'bun')!;
      bun.remove();
      patty.setKind('burger');
      patty.obj.position.set((this as Slot).x, (this as Slot).y, (this as Slot).z);
      sfx.pop(); puff((this as Slot).x, COUNTER_H + 0.6, (this as Slot).z, { n: 10, color: 0xffe27a, size: 0.1, up: 2.2 });
      emit('burger:made');
    }
  },
}));

export function takeFromCrate(kind: Kind) { const it = spawnItem(kind); return it; }

let tick = 0;
export function updateStations(dt: number, time: number) {
  tick += dt;
  // the fryer: a root in the brew becomes a cone of fries after a few seconds
  const r = fryerSlot.items[0];
  if (r) {
    fry.t += dt; fry.bubT -= dt;
    r.obj.position.y = FRYER_Y() + Math.sin(time * 6) * 0.05;
    if (fry.bubT <= 0) { fry.bubT = 0.25; sfx.sizzle(0.7); puff(FRYER.x + (Math.random() - 0.5), COUNTER_H - 0.2, FRYER.z + (Math.random() - 0.5) * 0.6, { n: 1, color: 0xb8ff6a, size: 0.1, up: 1.4, life: 0.6, grav: 0 }); }
    if (fry.t > FRY_TIME && r.kind === 'root') { r.setKind('fries'); r.obj.position.y = COUNTER_H + 0.05; sfx.pop(); puff(FRYER.x, COUNTER_H + 0.4, FRYER.z, { n: 10, color: 0xffe27a, size: 0.1, up: 2 }); emit('fryer:done'); }
    if (r.kind === 'fries') r.obj.position.y = COUNTER_H + 0.05;
  }
  fryerSlot.accepts = it => it.kind === 'root' && !fryerSlot.items.length;
  // the grill dragon dozes, and breathes on the grill while a patty cooks
  const d = grillDragon.obj;
  if (d) {
    const u = d.userData as { head: THREE.Object3D; wing: THREE.Object3D; tail: THREE.Object3D };
    const awake = grillStation.busyBy !== null;
    u.head.rotation.z = awake ? -0.35 + Math.sin(time * 9) * 0.08 : Math.sin(time * 1.3) * 0.05 - 0.05;
    u.wing.rotation.z = 0.5 + (awake ? Math.sin(time * 14) * 0.3 : Math.sin(time * 1.3) * 0.05);
    u.tail.rotation.y = -0.6 + Math.sin(time * (awake ? 6 : 1.5)) * 0.25;
    if (!awake && Math.random() < dt * 0.6) puff(d.position.x + 0.5, d.position.y + 0.4, d.position.z, { n: 1, color: 0xd8d0c8, size: 0.08, up: 0.6, life: 1.2, grav: 0.4 });   // snore smoke
  }
  const hot = grillStation.busyBy !== null || grillSlot.items[0]?.kind === 'patty';
  lights.grill.intensity = (hot ? 9 : 5) * (1 + Math.sin(time * 11) * 0.06 + Math.sin(time * 6.3) * 0.05);
  lights.fryer.intensity = (r ? 2.6 : 1.4) * (1 + Math.sin(time * 7) * 0.08);
  const c = fountainCrystal.obj;
  if (c) { c.position.y = COUNTER_H + 1.0 + Math.sin(time * 1.6) * 0.12; c.rotation.y = time * 0.8; }
  lights.fountain.intensity = (fountainStation.busyBy !== null ? 5 : 3) * (1 + Math.sin(time * 2.1) * 0.1);
  if (Math.random() < dt * 2 && c) puff(c.position.x, c.position.y - 0.2, c.position.z, { n: 1, color: 0xb8fbff, size: 0.06, up: -0.8, life: 0.7, grav: -2, spread: 0.2 });
}
const FRYER_Y = () => COUNTER_H - 0.25;
export const fryState = () => ({ t: +fry.t.toFixed(1), item: fryerSlot.items[0]?.kind ?? null });
