import * as THREE from 'three';
import { scene } from '../render/renderer';
import { world, RAPIER, GR, grp, V3 } from '../physics/world';
import { CFG } from '../config';

// Food fragments: only a limited number of larger chunks get real physics bodies.
const MAX = CFG.maxDebris;
interface D { body: RAPIER.RigidBody; s: THREE.Vector3; color: number; t: number; life: number; }
export const debris: D[] = [];
const dMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5 }), MAX);
dMesh.castShadow = true; dMesh.receiveShadow = true; dMesh.frustumCulled = false;
dMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(dMesh);
const dummy = new THREE.Object3D(), col = new THREE.Color();

export function spawnDebris(p: V3, v: V3, n: number, colors: number[], size: [number, number] = [0.16, 0.3], burst = 4) {
  for (let i = 0; i < n; i++) {
    if (debris.length >= MAX) { const o = debris.shift()!; world.removeRigidBody(o.body); }
    const sx = size[0] + Math.random() * (size[1] - size[0]), sy = sx * (0.4 + Math.random() * 0.5), sz = size[0] + Math.random() * (size[1] - size[0]);
    const a = Math.random() * Math.PI * 2, up = Math.random();
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(p.x + Math.cos(a) * 0.4, p.y + 0.2 + up * 0.5, p.z + Math.sin(a) * 0.4)
      .setLinvel(v.x * 0.3 + Math.cos(a) * burst * (0.4 + Math.random()), 2 + up * burst, v.z * 0.3 + Math.sin(a) * burst * (0.4 + Math.random()))
      .setAngvel({ x: Math.random() * 10 - 5, y: Math.random() * 10 - 5, z: Math.random() * 10 - 5 })
      .setLinearDamping(0.3).setAngularDamping(0.4).setCanSleep(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setDensity(1).setFriction(0.8).setRestitution(0.2)
      .setCollisionGroups(grp(GR.DEBRIS, GR.STATIC | GR.COOK | GR.LEVER | GR.HANDLE | GR.DEBRIS | GR.PROP)), b);
    debris.push({ body: b, s: new THREE.Vector3(sx, sy, sz), color: colors[i % colors.length], t: 0, life: 7 + Math.random() * 3 });
  }
}
export function updateDebris(dt: number) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.t += dt;
    if (d.t > d.life || d.body.translation().y < CFG.fallY) { world.removeRigidBody(d.body); debris.splice(i, 1); }
  }
  let n = 0;
  for (const d of debris) {
    const t = d.body.translation(), r = d.body.rotation();
    dummy.position.set(t.x, t.y, t.z); dummy.quaternion.set(r.x, r.y, r.z, r.w);
    const k = d.t > d.life - 0.6 ? Math.max(0.01, (d.life - d.t) / 0.6) : 1;
    dummy.scale.copy(d.s).multiplyScalar(k);
    dummy.updateMatrix();
    dMesh.setMatrixAt(n, dummy.matrix); dMesh.setColorAt(n, col.setHex(d.color)); n++;
  }
  dMesh.count = n; dMesh.instanceMatrix.needsUpdate = true; if (dMesh.instanceColor) dMesh.instanceColor.needsUpdate = true;
}
export function kickDebris(y: number) { for (const d of debris) d.body.applyImpulse({ x: 0, y, z: 0 }, true); }
