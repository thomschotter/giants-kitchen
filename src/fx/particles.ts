import * as THREE from 'three';
import { scene } from '../render/renderer';
import { CFG } from '../config';

// Voxel-shaped particles in one instanced mesh: dust, crumbs, sweat, steam, sparkles.
const MAX = CFG.maxParticles;
const pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), MAX);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
pMesh.frustumCulled = false;
scene.add(pMesh);

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; size: number; color: number; grav: number; drag: number; }
const parts: P[] = [];
const dummy = new THREE.Object3D();
const col = new THREE.Color();
export let reducedMotion = false;
export const setReducedMotion = (v: boolean) => { reducedMotion = v; };

export function puff(x: number, y: number, z: number, o: { n?: number; color?: number; size?: number; spread?: number; up?: number; life?: number; grav?: number; drag?: number } = {}) {
  const n = Math.ceil((o.n ?? 6) * (reducedMotion ? 0.4 : 1));
  for (let i = 0; i < n; i++) {
    if (parts.length >= MAX) parts.shift();
    const a = Math.random() * Math.PI * 2, r = Math.random() * (o.spread ?? 1.5);
    parts.push({ x, y, z, vx: Math.cos(a) * r, vy: (o.up ?? 2) * (0.5 + Math.random()), vz: Math.sin(a) * r, t: 0,
      life: (o.life ?? 0.7) * (0.7 + Math.random() * 0.6), size: (o.size ?? 0.12) * (0.7 + Math.random() * 0.6),
      color: o.color ?? 0xffffff, grav: o.grav ?? -6, drag: o.drag ?? 2 });
  }
}
export function updateParticles(dt: number) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    if (p.t >= p.life) { parts.splice(i, 1); continue; }
    p.vy += p.grav * dt;
    const d = Math.exp(-p.drag * dt);
    p.vx *= d; p.vz *= d;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  let n = 0;
  for (const p of parts) {
    const k = 1 - p.t / p.life;
    dummy.position.set(p.x, p.y, p.z);
    dummy.scale.setScalar(p.size * (0.3 + 0.7 * k));
    dummy.rotation.set(p.t * 3, p.t * 2, 0);
    dummy.updateMatrix();
    pMesh.setMatrixAt(n, dummy.matrix);
    pMesh.setColorAt(n, col.setHex(p.color));
    n++;
  }
  pMesh.count = n;
  pMesh.instanceMatrix.needsUpdate = true;
  if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
}
