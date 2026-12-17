import RAPIER from '@dimforge/rapier3d-compat';
import { CFG } from '../config';

export { RAPIER };
export let world: RAPIER.World;

export async function initPhysics() {
  await RAPIER.init();
  world = new RAPIER.World({ x: 0, y: -CFG.g, z: 0 });
  world.timestep = CFG.dt;
}

/** collision groups (membership << 16 | filter) */
export const GR = { STATIC: 1, PROP: 2, COOK: 4, DEBRIS: 8, LEVER: 16, HANDLE: 32 } as const;
export const ALL = 0xffff;
export const grp = (member: number, filter: number) => (member << 16) | filter;

export type V3 = { x: number; y: number; z: number };
export const qz = (a: number) => ({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) });
export const qy = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
export const qx = (a: number) => ({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) });

export function fixedBox(hx: number, hy: number, hz: number, x: number, y: number, z: number, friction = 0.8) {
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
  const c = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(friction).setCollisionGroups(grp(GR.STATIC, ALL)), b);
  return { body: b, col: c };
}

export function castDown(x: number, z: number, fromY = 12, filter = grp(ALL, GR.STATIC | GR.PROP | GR.HANDLE), exclude?: RAPIER.RigidBody) {
  const h = world.castRay(new RAPIER.Ray({ x, y: fromY, z }, { x: 0, y: -1, z: 0 }), fromY + 20, true, undefined, filter, undefined, exclude);
  return h ? { y: fromY - h.timeOfImpact, col: h.collider } : null;
}

/** ballistic velocity that takes a body from where it is to (tx,ty,tz) in T seconds */
export function launchTo(body: RAPIER.RigidBody, tx: number, ty: number, tz: number, T: number) {
  // lift it clear of whatever it rests on first: launched while touching the table, the contact solver ate most of
  // the throw (and could turn it sideways), so a toast let go beside the plate landed short of it
  const p0 = body.translation(), p = { x: p0.x, y: p0.y + 0.2, z: p0.z };
  body.setTranslation(p, true);
  body.setLinearDamping(0);
  const v = { x: (tx - p.x) / T, y: (ty - p.y + 0.5 * CFG.g * T * T) / T, z: (tz - p.z) / T };
  body.setLinvel(v, true);
  return v;
}
