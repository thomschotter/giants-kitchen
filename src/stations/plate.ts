import * as THREE from 'three';
import { vox } from '../voxel/mesher';
import { mesh, MAT } from '../render/renderer';
import { RAPIER, launchTo, ALL, GR } from '../physics/world';
import { on } from '../core/events';
import { addProp, props, Prop } from '../interact/props';
import { cooks, Cook } from '../characters/cook';

// The giant's plate: a dinner plate the size of a paddling pool. Anything resting on it gets served.

export const PLATE = { x: -9.4, z: -6.6, r: 2.0 };
export let plate: Prop;

export function buildPlate() {
  const n = 42, s = 0.1;
  const geo = vox(n, 2, n, s, (x, y, z) => {
    const r = Math.hypot(x - n / 2 + 0.5, z - n / 2 + 0.5);
    if (r > n / 2) return null;
    if (y === 1 && r < n / 2 - 3) return null;                     // the well of the plate
    if (r > n / 2 - 2) return y ? 0xe9f0f4 : 0xd6e0e6;
    if (r > n / 2 - 3.2) return 0x5f8fc0;                          // a blue band
    return 0xfafcfd;
  }, [n / 2, 0, n / 2]);
  const o = new THREE.Group(); const m = mesh(geo, MAT.gloss); m.position.y = -0.1; o.add(m);
  plate = addProp({
    name: 'plate', kind: 'utensil', object: o, mass: 4, material: 'ceramic',
    shapes: [RAPIER.ColliderDesc.cylinder(0.08, PLATE.r - 0.1), RAPIER.ColliderDesc.cylinder(0.1, 0.3).setTranslation(0, 0.02, 0)],
    spawn: { x: PLATE.x, y: 0.12, z: PLATE.z }, friction: 1, restitution: 0.05, angularDamping: 3, linearDamping: 0.6, dropIn: true,
  });
}

/** let go of food close to the plate and it hops on (the same friendly assist as the toaster slot) */
export function initPlateAssist() {
  on('cook:release', ({ prop }: { prop: Prop }) => {
    if (!plate?.alive || !prop?.alive || prop.grabbers.size || !(prop.def.data?.slice || prop.def.name === 'fried egg')) return;
    const c = plate.body.translation(), t = prop.body.translation();
    const d = Math.hypot(t.x - c.x, t.z - c.z);
    if (d < PLATE.r - 0.6 || d > PLATE.r + 3.2 || t.y > c.y + 4) return;
    // aim a little off centre so a second item doesn't land on top of the first
    const off = plateContents().items.length ? 0.7 : 0;
    const ax = (t.x - c.x) / (d || 1), az = (t.z - c.z) / (d || 1);
    launchTo(prop.body, c.x + ax * off, c.y + 0.9, c.z + az * off, 0.6);
    prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    // it hops over the cook who was dragging it
    prop.setGroups(ALL & ~GR.COOK);
    setTimeout(() => { if (prop.alive && !prop.grabbers.size) prop.setGroups(ALL); }, 700);
  });
}

/** what is on the plate right now (food resting on it, and any cook who climbed aboard) */
export function plateContents(): { items: Prop[]; riders: Cook[] } {
  if (!plate?.alive) return { items: [], riders: [] };
  const c = plate.body.translation();
  const items = props.filter(p => p !== plate && p.alive && p.def.name !== 'bread' && !p.grabbers.size && (() => {
    const t = p.body.translation();
    return Math.hypot(t.x - c.x, t.z - c.z) < PLATE.r + 0.1 && t.y > c.y - 0.2 && t.y < c.y + 3.5;
  })());
  const riders = cooks.filter(k => !k.rescuing && Math.hypot(k.pos.x - c.x, k.pos.z - c.z) < PLATE.r && k.groundY > c.y - 0.1 && k.groundY < c.y + 2);
  return { items, riders };
}
