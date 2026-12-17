import * as THREE from 'three';
import { world, RAPIER, GR, ALL, grp } from '../physics/world';
import { scene, mesh, MAT } from '../render/renderer';
import { vox, shade } from '../voxel/mesher';
import { on } from '../core/events';
import { cooks, setHopSnap, addHopMagnet, type Cook } from '../characters/cook';
import { sfx } from '../audio/sfx';

// A pad is the game's one "operate" gesture: drag your cook onto it, the cook hops up and stomps it down.
// Knife lever, toaster lever and the pan's tipping step all work this way, like the spoon and the bell.

export interface Pad {
  x: number; z: number; top: number; down: number;
  body: RAPIER.RigidBody; col: RAPIER.Collider; g: THREE.Group;
  /** 0 = up, 1 = fully pressed */
  k: number; held: boolean; cd: number;
  onPress: (c: Cook) => void;
  /** spring back up (called by the station when it is done) */
  release(): void;
  /** who is standing on it now */
  riders(): Cook[];
}
const pads: Pad[] = [];

export function makePad(o: { x: number; z: number; hx: number; hz: number; top: number; down: number; color: number; knob?: number; onPress: (c: Cook) => void }): Pad {
  const hy = 0.12;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(o.x, o.top - hy, o.z));
  const col = world.createCollider(RAPIER.ColliderDesc.cuboid(o.hx, hy, o.hz).setFriction(1).setCollisionGroups(grp(GR.HANDLE, ALL)), body);
  const s = 0.1, nx = Math.round(o.hx * 2 / s), nz = Math.round(o.hz * 2 / s);
  const g = new THREE.Group();
  g.add(mesh(vox(nx, 3, nz, s, (x, y, z) => {
    if (y === 2 && (x === 0 || z === 0 || x === nx - 1 || z === nz - 1)) return null;
    return shade(y === 2 ? (o.knob ?? o.color) : o.color, x, y, z, 0.04, 2, 2);
  }, [nx / 2, 3, nz / 2]), MAT.gloss));
  g.position.set(o.x, o.top, o.z); scene.add(g);
  const pad: Pad = {
    x: o.x, z: o.z, top: o.top, down: o.down, body, col, g, k: 0, held: false, cd: 0, onPress: o.onPress,
    release() { pad.held = false; },
    riders() { return cooks.filter(c => !c.rescuing && Math.abs(c.pos.x - pad.x) < o.hx + 0.35 && Math.abs(c.pos.z - pad.z) < o.hz + 0.35 && c.groundY > pad.down - 0.2); },
  };
  pads.push(pad);
  return pad;
}

/** where the stem of a pad goes (a visual post from the table up to the pad) */
export function padPost(p: Pad, color: number) {
  const h = Math.max(0.2, p.down - 0.15), n = Math.ceil(h / 0.1);
  const m = mesh(vox(3, n, 3, 0.1, (x, y, z) => shade(color, x, y, z, 0.04, 2, 1), [1.5, 0, 1.5]), MAT.metal);
  m.position.set(p.x, 0, p.z); scene.add(m);
  return m;
}

export function initPads() {
  setHopSnap((col) => { const p = pads.find(p => p.col === col); return p ? { x: p.x, z: p.z } : null; });
  addHopMagnet((x, z, feet) => {
    for (const p of pads) {
      const y = p.top + (p.down - p.top) * p.k;
      if (Math.hypot(x - p.x, z - p.z) < 1.3 && y - feet > 0.3 && y - feet < 2.4) return { x: p.x, z: p.z, top: y };
    }
    return null;
  });
  on('cook:land', ({ cook }: { cook: Cook }) => {
    for (const p of pads) {
      const c = cook.pos;
      if (p.held || p.cd > 0) continue;
      if (Math.abs(c.x - p.x) < 0.9 && Math.abs(c.z - p.z) < 0.9 && cook.groundY > p.top - 0.35) {
        p.held = true; p.cd = 0.6;
        sfx.tap(); sfx.clink();
        p.onPress(cook);
      }
    }
  });
}

/** kinematic pads slide toward pressed/up */
export function stepPads(dt: number) {
  for (const p of pads) {
    p.cd = Math.max(0, p.cd - dt);
    const target = p.held ? 1 : 0;
    p.k += (target - p.k) * Math.min(1, dt * (p.held ? 14 : 7));
    const y = p.top + (p.down - p.top) * p.k;
    p.body.setNextKinematicTranslation({ x: p.x, y: y - 0.12, z: p.z });
    p.g.position.y = y;
  }
}
