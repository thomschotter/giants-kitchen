import * as THREE from 'three';
import { world, RAPIER, GR, ALL, grp } from '../physics/world';
import { scene } from '../render/renderer';
import { impact, Material } from '../audio/sfx';
import { puff } from '../fx/particles';
import { CFG } from '../config';
import { emit } from '../core/events';
import type { Cook } from '../characters/cook';

/** Anything on the table that physics moves: ingredients, utensils, crumbs of chaos. */
export interface PropDef {
  name: string;
  kind: 'ingredient' | 'utensil' | 'thing';
  object: THREE.Object3D;
  shapes: RAPIER.ColliderDesc[];
  mass: number;
  material: Material;
  spawn: { x: number; y: number; z: number; rotY?: number; rot?: { x: number; y: number; z: number; w: number } };
  grabbable?: boolean;
  /** handles: local points where cooks take hold (long utensils), so two cooks hold opposite ends */
  grabPoints?: [number, number, number][];
  friction?: number;
  restitution?: number;
  angularDamping?: number;
  linearDamping?: number;
  /** speed change that breaks it (egg: 7). Omit for unbreakable things. */
  breakAt?: number;
  onBreak?: (p: Prop, where: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }) => void;
  respawnDelay?: number;
  /** soft-landing on spawn so a dropped-in replacement never breaks on arrival */
  dropIn?: boolean;
  /** slides along x only, never turns (the loaf on the bread-board rail) */
  rail?: boolean;
  /** set by stations: toast doneness, butter coverage... */
  data?: Record<string, any>;
}

export class Prop {
  def: PropDef;
  body!: RAPIER.RigidBody;
  cols: RAPIER.Collider[] = [];
  object: THREE.Object3D;
  grabbers = new Set<Cook>();
  alive = false;
  safe = 0;          // seconds of break immunity
  noGrab = 0;        // seconds where it can't be grabbed (in flight from the spoon)
  lastV = { x: 0, y: 0, z: 0 };
  prev: { p: THREE.Vector3; q: THREE.Quaternion } | null = null;
  idle = 0;
  breaks = 0;
  constructor(def: PropDef) {
    this.def = def;
    this.object = def.object;
    scene.add(this.object);
    this.spawn(false);
  }
  get name() { return this.def.name; }
  get mass() { return this.def.mass; }
  get weight() { return this.def.mass * CFG.g; }
  get col() { return this.cols[0]; }
  spawn(drop = true) {
    // only remove the old body if it is still in the world: remove() already took a broken one out,
    // and removing a stale handle twice can delete whatever body reused that slot (or crash the engine)
    if (this.body && this.alive) this.remove();
    const s = this.def.spawn;
    const d = RAPIER.RigidBodyDesc.dynamic().setTranslation(s.x, s.y + (drop ? 5 : 0), s.z)
      .setCcdEnabled(true).setAngularDamping(this.def.angularDamping ?? 0.5).setLinearDamping(this.def.linearDamping ?? 0.05);
    if (this.def.rail) d.enabledTranslations(true, false, false).lockRotations();
    if (s.rot) d.setRotation(s.rot); else if (s.rotY) d.setRotation({ x: 0, y: Math.sin(s.rotY / 2), z: 0, w: Math.cos(s.rotY / 2) });
    this.body = world.createRigidBody(d);
    this.body.userData = { prop: this };
    this.cols = [];
    const total = this.def.mass, n = this.def.shapes.length;
    for (const sh of this.def.shapes) {
      sh.setMass(total / n).setFriction(this.def.friction ?? 0.6).setRestitution(this.def.restitution ?? 0.15).setCollisionGroups(grp(GR.PROP, ALL));
      sh.setActiveEvents(RAPIER.ActiveEvents.NONE);
      this.cols.push(world.createCollider(sh, this.body));
    }
    this.alive = true; this.grabbers.clear(); this.prev = null; this.idle = 0;
    this.safe = drop || this.def.dropIn ? 2.5 : 0.5;
    this.lastV = { x: 0, y: 0, z: 0 };
    this.object.visible = true;
    if (drop) emit('prop:replaced', this);
  }
  setGroups(filter: number) { for (const c of this.cols) c.setCollisionGroups(grp(GR.PROP, filter)); }
  remove() {
    for (const c of [...this.grabbers]) c.letGo();
    this.alive = false; this.object.visible = false;
    world.removeRigidBody(this.body);
  }
  /** called after each physics step */
  check(dt: number) {
    if (!this.alive) return;
    this.safe = Math.max(0, this.safe - dt);
    this.noGrab = Math.max(0, this.noGrab - dt);
    const t = this.body.translation(), v = this.body.linvel(), lv = this.lastV;
    const dv = Math.hypot(v.x - lv.x, v.y - lv.y, v.z - lv.z);
    this.lastV = { x: v.x, y: v.y, z: v.z };
    if (dv > 2.4 && !this.body.isSleeping()) {
      impact(this.def.material, dv / 9);
      if (dv > 4) puff(t.x, t.y - 0.4, t.z, { n: 4, color: 0xe9d3b0, size: 0.14, spread: 1.6, up: 1, life: 0.5 });
      emit('prop:impact', { prop: this, dv });
    }
    if (this.def.breakAt && this.safe <= 0 && dv > this.def.breakAt) { this.break(t, lv); return; }
    if (t.y < CFG.fallY) {
      // fell off the table: a replacement arrives
      this.remove();
      emit('prop:lost', this);
      setTimeout(() => this.spawn(true), (this.def.respawnDelay ?? 1.4) * 1000);
    }
  }
  break(where: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }) {
    const p = { x: where.x, y: where.y, z: where.z };
    this.remove();
    this.breaks++;
    emit('prop:break', { prop: this, where: p });
    this.def.onBreak?.(this, p, v);
  }
}

export const props: Prop[] = [];
export function addProp(def: PropDef) { const p = new Prop(def); props.push(p); return p; }
/** take a prop out of the game for good (an eaten slice of toast) */
export function retireProp(p: Prop) {
  if (p.alive) p.remove();
  p.object.parent?.remove(p.object);
  const i = props.indexOf(p); if (i >= 0) props.splice(i, 1);
}
export function propOf(col: RAPIER.Collider | null | undefined): Prop | null {
  const b = col?.parent();
  return (b?.userData as any)?.prop ?? null;
}
