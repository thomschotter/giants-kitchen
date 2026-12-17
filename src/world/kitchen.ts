import * as THREE from 'three';
import { vox, shade, mix, hashCell } from '../voxel/mesher';
import { scene, mesh, MAT } from '../render/renderer';
import { world, RAPIER, GR, ALL, grp, fixedBox, qy } from '../physics/world';
import { addProp, Prop } from '../interact/props';
import { spawnDebris } from '../fx/debris';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { CFG } from '../config';

const T = CFG.table;
export const NEST = { x: 3.6, z: 0 };

// ---------------------------------------------------------------- the table (a wooden plain the size of a field)
export function buildTable() {
  const s = 0.25, nx = Math.round((T.x1 - T.x0) / s), nz = Math.round((T.z1 - T.z0) / s), ny = 4, PW = 7;
  const plankCols = [0xc8935c, 0xbd8650, 0xd09d66, 0xc08a55, 0xb98251, 0xcc965f, 0xc28c57, 0xb88454];
  const geo = vox(nx, ny, nz, s, (x, y, z) => {
    const plank = Math.floor(z / PW), seam = z % PW === 0;
    let c = plankCols[plank % plankCols.length];
    const grain = Math.sin(x * 0.33 + plank * 3.1 + Math.sin(x * 0.06 + plank) * 2.5);
    if (grain > 0.75) c = mix(c, 0x9a6a3c, 0.18);
    if (seam && y === ny - 1) c = mix(c, 0x5a3a20, 0.45);
    if (y < ny - 1) c = mix(c, 0x6a4526, 0.25);
    // nail heads where planks meet the frame
    if (y === ny - 1 && (x === 3 || x === nx - 4) && z % PW === 3) c = 0x4a4a4e;
    return shade(c, x, 0, z, 0.04, 3, 2);
  }, [nx / 2, ny, nz / 2], true);
  const m = mesh(geo, MAT.matte, false, true);
  m.position.set((T.x0 + T.x1) / 2, 0, (T.z0 + T.z1) / 2);
  scene.add(m);
  fixedBox((T.x1 - T.x0) / 2, 0.5, (T.z1 - T.z0) / 2, (T.x0 + T.x1) / 2, -0.5, (T.z0 + T.z1) / 2, 0.8);
  // legs and floor far below
  for (const [x, z] of [[T.x0 + 0.8, T.z0 + 0.8], [T.x1 - 0.8, T.z0 + 0.8], [T.x0 + 0.8, T.z1 - 0.8], [T.x1 - 0.8, T.z1 - 0.8]]) {
    const leg = mesh(vox(4, 28, 4, 0.25, () => 0x8e5d36, [2, 28, 2]), MAT.matte, false, false);
    leg.position.set(x, -1, z); scene.add(leg);
  }
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x2 = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    x2.fillStyle = (i + j) % 2 ? '#5b3b2c' : '#6e4934'; x2.fillRect(i * 32, j * 32, 32, 32);
    x2.strokeStyle = 'rgba(40,20,10,.35)'; x2.lineWidth = 2; x2.strokeRect(i * 32 + 1, j * 32 + 1, 30, 30);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(12, 12); tex.magFilter = THREE.NearestFilter;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, color: 0x9a8070 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -10; scene.add(floor);
}

// ---------------------------------------------------------------- decor (no physics)
function decorTowel() {
  const s = 0.125, n = 30;
  const m = mesh(vox(n, 1, n, s, (x, y, z) => {
    if ((x === 0 || x === n - 1) && z % 3 === 0) return 0xf4ead8;
    const a = Math.floor(x / 3) % 2, b = Math.floor(z / 3) % 2;
    return a && b ? 0xc7463a : (a || b ? 0xe39a8a : 0xf6ede0);
  }, [n / 2, 0, n / 2], false), MAT.matte, false, true);
  m.position.set(NEST.x, 0, NEST.z); m.rotation.y = 0.12; scene.add(m);
}
function decorCrumbs() {
  // toast crumbs and flour specks scattered about: one instanced mesh
  const n = 90;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
  im.receiveShadow = true; im.castShadow = true;
  const d = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = T.x0 + 1 + Math.random() * (T.x1 - T.x0 - 2), z = T.z0 + 1 + Math.random() * (T.z1 - T.z0 - 2);
    const s = 0.08 + Math.random() * 0.16;
    d.position.set(x, s / 2, z); d.rotation.y = Math.random() * 3; d.scale.set(s, s * 0.8, s * (0.7 + Math.random() * 0.6)); d.updateMatrix();
    im.setMatrixAt(i, d.matrix);
    im.setColorAt(i, c.setHex(Math.random() < 0.3 ? 0xf4efe4 : [0xb8803e, 0xa06a32, 0xd2a060][i % 3]));
  }
  scene.add(im);
}

// ---------------------------------------------------------------- static landmarks
function saltShaker(x: number, z: number, body: number, cap: number, label: number, name = 'salt shaker') {
  // a real prop now: push it hard enough and it topples, and a tipped shaker spills (see world/mess.ts)
  const s = 0.15, r = 6, h = 24, H = (h + 3) * s;
  const geo = vox(13, h + 4, 13, s, (xx, y, zz) => {
    const d = Math.hypot(xx - 6, zz - 6);
    if (y < h) {
      if (d > r) return null;
      if (y > 7 && y < 14 && d > r - 1) return label;
      return d > r - 1 ? body : null; // hollow glass
    }
    const rr = r - (y - h) * 1.3;
    if (d > rr) return null;
    if (y === h + 3 && (xx + zz) % 3 === 0) return 0x2a2a2e; // holes
    return cap;
  }, [6.5, 0, 6.5]);
  const o = new THREE.Group(); const m = mesh(geo, MAT.gloss); m.position.y = -H / 2; o.add(m);
  return addProp({
    name, kind: 'utensil', object: o, mass: 5, material: 'ceramic',
    // a heavy base (half the mass sits in the bottom disc) so it stands steady until a cook really shoves it
    shapes: [RAPIER.ColliderDesc.cylinder(H / 2, r * s + 0.05), RAPIER.ColliderDesc.cylinder(0.1, r * s + 0.05).setTranslation(0, -H / 2 + 0.1, 0)], spawn: { x, y: H / 2 + 0.02, z }, friction: 0.7, restitution: 0.05, angularDamping: 1.2,
    data: { shaker: true, spill: name === 'salt shaker' ? 0xffffff : 0x4a4440, top: H / 2 },
  });
}
/** a kitchen sponge: optional cleaning (drag or push it over a mess) */
function makeSponge(x: number, z: number) {
  const s = 0.1, nx = 16, ny = 6, nz = 11;
  const geo = vox(nx, ny, nz, s, (xx, y, zz) => {
    if (y >= ny - 2) return shade(0x3f9a5a, xx, y, zz, 0.06, 2, 2);         // the green scrubby side
    return (xx * 7 + y * 3 + zz * 5) % 11 === 0 ? 0xe0b52e : shade(0xf6cf4a, xx, y, zz, 0.05, 2, 2);
  }, [nx / 2, ny / 2, nz / 2]);
  return addProp({
    name: 'sponge', kind: 'utensil', object: mesh(geo), mass: 1.2, material: 'soft',
    shapes: [RAPIER.ColliderDesc.cuboid(nx * s / 2, ny * s / 2, nz * s / 2)], spawn: { x, y: ny * s / 2 + 0.05, z }, friction: 0.5, angularDamping: 1.5,
  });
}
function mixingBowl(x: number, z: number) {
  // big enough to swim in: rim 1.7 high, cooks can hop onto the rim and in, and hop back out
  const s = 0.2, R = 16, H = 9;
  const geo = vox(R * 2 + 1, H, R * 2 + 1, s, (xx, y, zz) => {
    const d = Math.hypot(xx - R, zz - R);
    const outer = R - (H - 1 - y) * 0.55, inner = outer - 1.6;
    if (d > outer) return null;
    if (y === 0) return d < outer - 1 ? 0xdfe8ef : 0x8fb3cc;
    if (d < inner) return null;
    if (y === H - 1) return 0xf4f7f9;
    return y % 3 === 1 ? 0x6f9ec2 : 0x8fb3cc;
  }, [R + 0.5, 0, R + 0.5]);
  const m = mesh(geo, MAT.gloss); m.position.set(x, 0, z); scene.add(m);
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0, z));
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.12, (R - 4.4) * s).setTranslation(0, 0.12, 0).setCollisionGroups(grp(GR.STATIC, ALL)), b);
  const N = 24;
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, rr = (R - 1.6) * s;
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.22, H * s / 2, (rr * Math.PI * 2 / N) / 2 + 0.06)
      .setTranslation(Math.cos(a) * rr, H * s / 2, Math.sin(a) * rr).setRotation(qy(-a)).setCollisionGroups(grp(GR.STATIC, ALL)), b);
  }
  return { x, z, r: R * s, h: H * s };
}
function butterDish(x: number, z: number) {
  const s = 0.1;
  const geo = vox(34, 3, 24, s, (xx, y, zz) => {
    const ex = (xx - 16.5) / 17, ez = (zz - 11.5) / 12;
    const r = ex * ex + ez * ez;
    if (r > 1) return null;
    if (y === 2 && r < 0.72) return null;
    return r > 0.85 ? 0x5f8fc0 : 0xf6f8fa;
  }, [17, 0, 12]);
  const m = mesh(geo, MAT.gloss); m.position.set(x, 0, z); scene.add(m);
  fixedBox(1.6, 0.1, 1.1, x, 0.1, z, 0.9);
}

// ---------------------------------------------------------------- props (physics ingredients and utensils)
const hull = (pts: number[]) => RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!;
function revolvePts(profile: (t: number) => number, h: number, rings = 10, seg = 12) {
  const pts: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, r = profile(t);
    const k = r < 0.02 ? 1 : seg;
    for (let j = 0; j < k; j++) { const a = j / k * Math.PI * 2; pts.push(Math.cos(a) * r, (t - 0.5) * h, Math.sin(a) * r); }
  }
  return pts;
}

export function makeTomato(x: number, z: number): Prop {
  const R = 1.1, s = 0.1, n = Math.ceil(R * 2 / s) + 1;
  const geo = vox(n, n, n, s, (xx, y, zz) => {
    const px = (xx + 0.5 - n / 2) * s, py = (y + 0.5 - n / 2) * s, pz = (zz + 0.5 - n / 2) * s;
    const ry = R * 0.86;
    const lobe = 1 + 0.05 * Math.cos(Math.atan2(pz, px) * 5);
    const d = Math.hypot(px / lobe, py / ry * R, pz / lobe);
    if (d > R) return null;
    // green star on top
    const a = Math.atan2(pz, px), rr = Math.hypot(px, pz);
    if (py > ry * 0.78 && rr < 0.5 * (0.5 + 0.5 * Math.abs(Math.cos(a * 2.5)))) return 0x3f8a2c;
    if (py > ry * 0.9 && rr < 0.12) return 0x2c6a1c;
    return shade(py > 0.4 ? 0xe8452e : 0xd63a26, xx, y, zz, 0.05, 3, 2);
  }, [n / 2, n / 2, n / 2]);
  const p = addProp({
    name: 'tomato', kind: 'ingredient', object: mesh(geo, MAT.gloss), mass: 6, material: 'food',
    shapes: [RAPIER.ColliderDesc.ball(R * 0.92)], spawn: { x, y: R, z }, friction: 0.7, restitution: 0.25, breakAt: 8.5,
    angularDamping: 0.8,
    onBreak: (pr, w, v) => {
      sfx.squish();
      spawnDebris(w, v, 14, [0xe8452e, 0xd63a26, 0xf26b4f], [0.25, 0.42], 4.5);
      spawnDebris(w, v, 6, [0xffe9a8, 0xf2c96b], [0.12, 0.2], 3);
      puff(w.x, w.y, w.z, { n: 14, color: 0xe8452e, size: 0.18, spread: 3, up: 2.5 });
      setTimeout(() => pr.spawn(true), 2200);
    },
  });
  return p;
}

export function makeStrawberry(x: number, z: number, rotY = 0): Prop {
  // the size of a small car, lying on its side
  const L = 2.8, W = 1.1, s = 0.1, nx = Math.ceil(L / s) + 2, nr = Math.ceil(W * 2 / s) + 2;
  const prof = (t: number) => W * Math.pow(Math.sin(Math.min(1, t * 1.25) * Math.PI / 2), 0.6) * (1 - 0.55 * Math.max(0, t - 0.55) / 0.45) ;
  const geo = vox(nx, nr, nr, s, (xx, y, zz) => {
    const t = 1 - (xx + 0.5) / nx; // 0 = leafy top, 1 = tip
    const py = (y + 0.5 - nr / 2) * s, pz = (zz + 0.5 - nr / 2) * s;
    const r = Math.hypot(py, pz);
    if (t < 0.08) return r < W * 0.75 && hashCell(y, zz, 0) > 0.3 ? 0x3f8a2c : null; // leaves
    const R = prof((t - 0.08) / 0.92);
    if (r > R) return null;
    if (r > R - s * 1.2 && (xx * 7 + y * 13 + zz * 5) % 11 === 0) return 0xf7d15a; // seeds
    return shade(t > 0.85 ? 0xff6b5a : 0xd8242e, xx, y, zz, 0.05, 3, 2);
  }, [nx / 2, nr / 2, nr / 2]);
  const pts: number[] = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, R = Math.max(0.05, prof(t)); for (let j = 0; j < 10; j++) { const a = j / 10 * Math.PI * 2; pts.push((0.5 - (0.08 + t * 0.92)) * L * 0.98 + 0.02, Math.cos(a) * R, Math.sin(a) * R); } }
  return addProp({
    name: 'strawberry', kind: 'ingredient', object: mesh(geo, MAT.gloss), mass: 5, material: 'food',
    shapes: [hull(pts)], spawn: { x, y: W + 0.05, z, rotY }, friction: 0.8, restitution: 0.1, angularDamping: 0.9,
  });
}

export function makeBread(x: number, z: number, rotY = 0): Prop {
  // a loaf the size of a house: too heavy to lift, but two cooks can shove it
  const s = 0.2, nx = 28, ny = 15, nz = 16;
  const geo = vox(nx, ny, nz, s, (xx, y, zz) => {
    const cz = (zz + 0.5 - nz / 2) / (nz / 2), top = 10 + Math.sqrt(Math.max(0, 1 - cz * cz)) * 5;
    if (y > top) return null;
    const edge = xx === 0 || xx === nx - 1 || zz === 0 || zz === nz - 1 || y >= top - 1 || y === 0;
    if (!edge) return 0xf3dfb4;
    if (y >= top - 1 && xx % 7 === 3 && Math.abs(cz) < 0.5) return 0xe0b070; // scoring cuts
    return shade(y > 9 ? 0xb46a2e : 0xc47d3a, xx, y, zz, 0.06, 3, 2);
  }, [nx / 2, 0, nz / 2]);
  const o = new THREE.Group(); const m = mesh(geo); m.position.y = -1.5; o.add(m);
  return addProp({
    name: 'bread', kind: 'ingredient', object: o, mass: 30, material: 'soft',
    shapes: [RAPIER.ColliderDesc.cuboid(nx * s / 2, 1.0, nz * s / 2).setTranslation(0, -0.5, 0), RAPIER.ColliderDesc.capsule(nx * s / 2 - 1.2, 1.25).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setTranslation(0, 0.2, 0)],
    spawn: { x, y: 1.5, z, rotY }, friction: 0.9, restitution: 0, angularDamping: 2,
  });
}

export function makeButter(x: number, z: number): Prop {
  const s = 0.1, nx = 16, ny = 9, nz = 10;
  const geo = vox(nx, ny, nz, s, (xx, y, zz) => {
    if (y === ny - 1 && (xx === 0 || xx === nx - 1 || zz === 0 || zz === nz - 1)) return null;
    if (xx > 11 && y > 5 && xx - 11 > (ny - 1 - y) + 1) return null; // a corner already sliced off
    return shade(y === ny - 1 ? 0xfff3a6 : 0xfbe27a, xx, y, zz, 0.03, 2, 2);
  }, [nx / 2, ny / 2, nz / 2]);
  return addProp({
    name: 'butter', kind: 'ingredient', object: mesh(geo, MAT.gloss), mass: 2.2, material: 'soft',
    shapes: [RAPIER.ColliderDesc.cuboid(nx * s / 2, ny * s / 2, nz * s / 2)], spawn: { x, y: 0.2 + ny * s / 2 + 0.02, z }, friction: 0.25, angularDamping: 1.2,
  });
}

export function makeBlueberry(x: number, z: number): Prop {
  const R = 0.45, s = 0.075, n = Math.ceil(R * 2 / s) + 1;
  const geo = vox(n, n, n, s, (xx, y, zz) => {
    const px = (xx + 0.5 - n / 2) * s, py = (y + 0.5 - n / 2) * s, pz = (zz + 0.5 - n / 2) * s;
    if (Math.hypot(px, py, pz) > R) return null;
    if (py > R * 0.75 && Math.hypot(px, pz) < 0.15) return 0x2a2440;
    return shade(0x3d4a8f, xx, y, zz, 0.08, 3, 1);
  }, [n / 2, n / 2, n / 2]);
  return addProp({ name: 'blueberry', kind: 'ingredient', object: mesh(geo, MAT.gloss), mass: 0.7, material: 'food', shapes: [RAPIER.ColliderDesc.ball(R)], spawn: { x, y: 1.2, z }, friction: 0.6, restitution: 0.3, angularDamping: 0.6 });
}

export function makeSugarCube(x: number, z: number): Prop {
  const s = 0.1, n = 7;
  const geo = vox(n, n, n, s, (xx, y, zz) => hashCell(xx, y, zz) < 0.18 ? 0xe6e0d6 : 0xfbf8f2, [n / 2, n / 2, n / 2]);
  return addProp({ name: 'sugar', kind: 'thing', object: mesh(geo), mass: 0.8, material: 'ceramic', shapes: [RAPIER.ColliderDesc.cuboid(n * s / 2, n * s / 2, n * s / 2)], spawn: { x, y: n * s / 2 + 0.01, z, rotY: Math.random() }, friction: 0.7 });
}

export function makeRollingPin(x: number, z: number, rotY = 0): Prop {
  // lies across the table and rolls when pushed
  const s = 0.1, L = 64, r = 6;
  const geo = vox(2 * r + 1, 2 * r + 1, L, s, (xx, y, zz) => {
    const d = Math.hypot(xx - r, y - r);
    const handle = zz < 9 || zz >= L - 9;
    const rr = handle ? 2.6 : r;
    if (d > rr) return null;
    if (handle && (zz === 0 || zz === L - 1)) return 0x8a5a30;
    if (zz === 9 || zz === L - 10) return 0x9b6a3c;
    return shade(handle ? 0xb07a44 : 0xd8a86a, xx, y, zz, 0.05, 3, 3);
  }, [r + 0.5, r + 0.5, L / 2]);
  const o = new THREE.Group(); o.add(mesh(geo));
  return addProp({
    name: 'rolling pin', kind: 'utensil', object: o, mass: 6, material: 'wood',
    shapes: [RAPIER.ColliderDesc.cylinder((L - 18) * s / 2, (r + 0.4) * s).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }),
      RAPIER.ColliderDesc.cylinder(L * s / 2, 0.27).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })],
    spawn: { x, y: r * s + 0.05, z, rotY }, friction: 0.9, restitution: 0.05, angularDamping: 0.15, linearDamping: 0.05,
    grabPoints: [[0, 0, (L / 2 - 4.5) * s], [0, 0, -(L / 2 - 4.5) * s]],
  });
}

export function makeWoodenSpoon(x: number, z: number, rotY = 0): Prop {
  const s = 0.1, L = 70;
  const geo = vox(L, 3, 16, s, (xx, y, zz) => {
    const cz = Math.abs(zz - 7.5);
    if (xx < 50) { if (cz > 2 || y > 1) return null; return shade(0xc08a52, xx, y, zz, 0.05, 3, 4); }
    const ex = (xx - 60) / 10, ez = cz / 7.5;
    const r = ex * ex + ez * ez;
    if (r > 1) return null;
    if (y === 2 && r < 0.75) return null;
    return shade(r > 0.75 ? 0xb07a44 : 0xc8965e, xx, y, zz, 0.05, 3, 3);
  }, [L / 2, 0, 8]);
  return addProp({
    name: 'wooden spoon', kind: 'utensil', object: mesh(geo), mass: 3, material: 'wood',
    shapes: [RAPIER.ColliderDesc.cuboid(2.5, 0.12, 0.22).setTranslation(-1, 0.12, 0), RAPIER.ColliderDesc.cuboid(1.0, 0.15, 0.75).setTranslation(2.5, 0.15, 0)],
    spawn: { x, y: 0.02, z, rotY }, friction: 0.7, angularDamping: 1,
  });
}

export function makeCuttingBoard(x: number, z: number, rotY = 0): Prop {
  const s = 0.125, nx = 48, nz = 30, ny = 3;
  const geo = vox(nx + 8, ny, nz, s, (xx, y, zz) => {
    if (xx >= nx) { // handle with a hole
      const cz = Math.abs(zz - nz / 2 + 0.5);
      if (cz > 4) return null; if (xx > nx + 2 && xx < nx + 6 && cz < 2) return null;
    }
    if ((xx === 0 || xx === nx + 7 || zz === 0 || zz === nz - 1) && y === ny - 1) return null;
    const ring = Math.sin(Math.hypot(xx - 10, zz - 40) * 0.5) > 0.7;
    // old knife marks
    if (y === ny - 1 && (xx * 3 + zz * 5) % 41 === 0) return 0x9c7448;
    return shade(ring ? 0xc49a64 : 0xd2a872, xx, y, zz, 0.04, 3, 2);
  }, [(nx + 8) / 2, ny / 2, nz / 2]);
  return addProp({
    name: 'cutting board', kind: 'utensil', object: mesh(geo), mass: 12, material: 'wood',
    shapes: [RAPIER.ColliderDesc.cuboid((nx + 8) * s / 2, ny * s / 2, nz * s / 2)], spawn: { x, y: ny * s / 2 + 0.01, z, rotY }, friction: 0.8, angularDamping: 2,
  });
}

// ---------------------------------------------------------------- layout
export function buildKitchen() {
  buildTable();
  decorTowel();
  decorCrumbs();
  saltShaker(-9.4, 6.7, 0xe9eef2, 0xb9c0c8, 0x6a9fc4);
  saltShaker(-10.6, 5.5, 0x6f6a66, 0xb9c0c8, 0xc4553a, 'pepper shaker');
  makeSponge(-2.4, 5.2);
  const bowl = mixingBowl(10.8, 5.4);
  butterDish(0.5, 6.9);
  makeButter(0.5, 6.9);
  for (let i = 0; i < 4; i++) makeBlueberry(bowl.x + Math.cos(i * 1.7) * 1.2, bowl.z + Math.sin(i * 1.7) * 1.2);
  makeStrawberry(-4.2, 2.8, 0.4);
  makeStrawberry(-12.4, 6.4, 1.9);    // clear of the walk to the pan handle
  makeTomato(7.2, 3.0);
  makeRollingPin(9.7, 1.1, Math.PI / 2);       // out of the toaster's landing zone, both handles reachable (QA 0.3: one end was boxed in by the bowl)
  makeWoodenSpoon(-4.6, 7.4, 0.2);
  // (the loaf now lives on the chopping station's bread board, see stations/chopping.ts)
  for (let i = 0; i < 4; i++) makeSugarCube(-1.6 + i * 0.9, 2.6 + (i % 2) * 0.7);
  return { bowl };
}
