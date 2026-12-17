import * as THREE from 'three';
import { vox, shade, mix, hashCell, boxes } from '../voxel/mesher';
import { scene, mesh, MAT } from '../render/renderer';
import { fixedBox } from '../physics/world';
import {
  ROOM, COUNTER_H, FRONT, SERVE_Z, DINING, WINDOW, LANE_X, GRILL, FRYER, FOUNTAIN, CRATES, CRATE_Z, CRATE_HX, CRATE_HZ,
  CRATE_H, ISLAND, ISLAND_SLOTS,
} from './layout';

// The restaurant, built from voxels in code: stone and timber, lanterns, a hearth-warm cooking line, a dining hall
// on the left and the drive-thru lane on the right. Everything that blocks a cook also gets a static collider.

export const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });   // unlit: embers, candles, windows, magic
const place = (m: THREE.Object3D, x: number, y: number, z: number) => { m.position.set(x, y, z); scene.add(m); return m; };

// shared palette
const STONE = 0x8d8a92, STONE_D = 0x6f6b76, GROUT = 0x55515c, OAK = 0x9a6a3e, OAK_D = 0x6e4626, OAK_L = 0xb98552;
const IRON = 0x3a3840, PLANK = 0x7d5434;

export const lights: { grill: THREE.PointLight; fountain: THREE.PointLight; fryer: THREE.PointLight } = {} as any;

export function buildRestaurant() {
  floors();
  walls();
  frontCounter();
  driveWindow();
  island();
  for (const c of CRATES) crate(c.kind, c.x);
  grill(); fryer(); fountain();
  dining();
  lane();
  lanterns();
}

// ---------------------------------------------------------------- floors
function floors() {
  // kitchen: big worn flagstones with dark grout
  const s = 0.25, nx = Math.round((ROOM.x1 - ROOM.x0) / s), nz = Math.round((ROOM.z1 - ROOM.z0) / s);
  const kitchen = vox(nx, 1, nz, s, (x, _y, z) => {
    const tx = Math.floor(x / 6), tz = Math.floor((z + (tx % 2) * 3) / 6);
    const gx = x % 6 === 0, gz = (z + (tx % 2) * 3) % 6 === 0;
    if (gx || gz) return 0x6c6670;
    const h = hashCell(tx, 0, tz);
    return shade(mix(0x958d84, 0x857e86, h), tx, 0, tz, 0.05, 3);
  }, [0, 1, 0], false);
  place(mesh(kitchen, MAT.matte, false, true), ROOM.x0, 0, ROOM.z0);
  // dining hall: warm planks
  const dw = DINING.x1 - DINING.x0, dnx = Math.round(dw / s);
  const dining = vox(dnx, 1, nz, s, (x, _y, z) => {
    const row = Math.floor(z / 3), off = (row * 7) % 12;
    if (z % 3 === 0) return OAK_D;
    if ((x + off) % 12 === 0) return OAK_D;
    return shade(PLANK, Math.floor((x + off) / 12), 0, row, 0.1, 3);
  }, [0, 1, 0], false);
  place(mesh(dining, MAT.matte, false, true), DINING.x0, 0, ROOM.z0);
  // drive-thru lane: cobbles
  const lw = 17 - 11.5, lnx = Math.round(lw / s), lnz = Math.round(22 / s);
  const lane = vox(lnx, 1, lnz, s, (x, _y, z) => {
    const cx = Math.floor((x + (Math.floor(z / 2) % 2)) / 2), cz = Math.floor(z / 2);
    if ((x + (Math.floor(z / 2) % 2)) % 2 === 0 && z % 2 === 0) return 0x3b3a42;
    return shade(0x5d5b66, cx, 0, cz, 0.12, 4);
  }, [0, 1, 0], false);
  place(mesh(lane, MAT.matte, false, true), 11.5, 0, -11);
  // outside: dark grass in the night
  const g = new THREE.Mesh(new THREE.PlaneGeometry(140, 90), new THREE.MeshStandardMaterial({ color: 0x223024, roughness: 1 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -0.27; g.receiveShadow = true; scene.add(g);
}

// ---------------------------------------------------------------- walls: stone below, plaster and timber above
function wallSeg(x0: number, x1: number, z0: number, z1: number, h: number, opts: { windows?: [number, number][] } = {}) {
  const s = 0.25, nx = Math.max(1, Math.round((x1 - x0) / s)), nz = Math.max(1, Math.round((z1 - z0) / s)), ny = Math.round(h / s);
  const along = nx >= nz;
  const geo = vox(nx, ny, nz, s, (x, y, z) => {
    const u = along ? x : z;
    const win = opts.windows?.find(w => u >= w[0] && u < w[1]);
    if (win && y >= 3 && y < ny - 1) {
      // night-blue glass in a timber frame, a cross bar in the middle
      const mid = Math.floor((win[0] + win[1]) / 2);
      if (u === win[0] || u === win[1] - 1 || y === 3 || u === mid) return OAK_D;
      return null;
    }
    if (y === ny - 1) return OAK_D;                                   // timber cap
    if (u % 16 === 0) return OAK;                                     // posts
    if (y < 4) { const bx = Math.floor((u + (Math.floor(y / 2) % 2) * 2) / 4); return (y % 2 === 0) ? GROUT : shade(STONE, bx, y >> 1, 0, 0.1, 3); }
    return shade(0xe6d6bd, u >> 2, y >> 2, 0, 0.04, 2);              // plaster
  }, [0, 0, 0]);
  place(mesh(geo), x0, 0, z0);
  for (const win of opts.windows ?? []) {
    const a = win[0] * s, b = win[1] * s, w = b - a, hh = (ny - 4) * s;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ color: 0x2c4a7a, transparent: true, opacity: 0.85 }));
    if (along) glass.position.set(x0 + a + w / 2, 3 * s + hh / 2, (z0 + z1) / 2);
    else { glass.rotation.y = Math.PI / 2; glass.position.set((x0 + x1) / 2, 3 * s + hh / 2, z0 + a + w / 2); }
    scene.add(glass);
  }
  fixedBox((x1 - x0) / 2, h / 2, (z1 - z0) / 2, (x0 + x1) / 2, h / 2, (z0 + z1) / 2);
}
function walls() {
  const H = ROOM.wallH;
  // back wall (Blue's side) with two windows onto the night
  wallSeg(DINING.x0, ROOM.x1 + 0.5, ROOM.z0 - 0.5, ROOM.z0, H, { windows: [[10, 22], [54, 66], [96, 108]] });
  // front wall (Red's side) kept low, like a cutaway model, so nothing hides the cooks
  wallSeg(DINING.x0, ROOM.x1 + 0.5, ROOM.z1, ROOM.z1 + 0.5, 1.0);
  // right wall with the drive-thru opening
  wallSeg(ROOM.x1, ROOM.x1 + 0.5, ROOM.z0, WINDOW.z - WINDOW.hz, H);
  wallSeg(ROOM.x1, ROOM.x1 + 0.5, WINDOW.z + WINDOW.hz, ROOM.z1, H);
  // dining hall's outer wall on the far left
  wallSeg(DINING.x0 - 0.5, DINING.x0, ROOM.z0, ROOM.z1 - 3, H);
  // pillars at the ends of the front counter
  for (const z of [ROOM.z0 + 0.5, ROOM.z1 - 0.5]) wallSeg(FRONT.x - 0.5, FRONT.x + 0.5, z - 0.5, z + 0.5, H);
}

// ---------------------------------------------------------------- worktops
function worktop(nx: number, nz: number, s: number, top: number, base: number, trim: number) {
  const ny = Math.round(COUNTER_H / s);
  return vox(nx, ny, nz, s, (x, y, z) => {
    if (y >= ny - 1) return shade(top, x >> 1, 0, z >> 1, 0.05, 3);          // wooden top
    const edge = x === 0 || z === 0 || x === nx - 1 || z === nz - 1;
    if (!edge) return y < 1 ? base : null;
    if (y === ny - 2) return trim;
    if (y === 0) return 0x2e2a30;
    return shade(base, x >> 1, y >> 1, z >> 1, 0.07, 3);
  });
}
function frontCounter() {
  const s = 0.25, len = FRONT.z1 - FRONT.z0;
  const geo = worktop(Math.round(FRONT.hx * 2 / s), Math.round(len / s), s, OAK_L, STONE_D, OAK_D);
  place(mesh(geo), FRONT.x, 0, (FRONT.z0 + FRONT.z1) / 2);
  fixedBox(FRONT.hx, COUNTER_H / 2, len / 2, FRONT.x, COUNTER_H / 2, (FRONT.z0 + FRONT.z1) / 2);
  // a woven mat at each serving spot, so it's clear where food goes
  for (const z of SERVE_Z) {
    const m = mesh(vox(5, 1, 7, 0.22, (x, _y, zz) => ((x + zz) % 2 ? 0xd9b26a : 0xc4974c), [2.5, 0, 3.5], false), MAT.matte, false, true);
    place(m, FRONT.x, COUNTER_H + 0.005, z);
  }
}
function driveWindow() {
  const s = 0.25, nz = Math.round(WINDOW.hz * 2 / s);
  const geo = worktop(4, nz, s, OAK_L, STONE_D, OAK_D);
  place(mesh(geo), WINDOW.x + 0.25, 0, WINDOW.z);
  fixedBox(0.5, COUNTER_H / 2, WINDOW.hz, WINDOW.x + 0.25, COUNTER_H / 2, WINDOW.z);
  const mat = mesh(vox(5, 1, 7, 0.22, (x, _y, zz) => ((x + zz) % 2 ? 0xd9b26a : 0xc4974c), [2.5, 0, 3.5], false), MAT.matte, false, true);
  place(mat, WINDOW.x, COUNTER_H + 0.005, WINDOW.z);
  // a little awning over the window, striped
  const aw = mesh(vox(6, 1, nz + 4, s, (x, _y, z) => (Math.floor(z / 2) % 2 ? 0xc7432f : 0xf1e2c4), [0, 0, (nz + 4) / 2]));
  aw.rotation.z = -0.35; place(aw, WINDOW.x + 0.2, ROOM.wallH + 0.1, WINDOW.z);
}
function island() {
  const s = 0.25;
  const geo = worktop(Math.round(ISLAND.hx * 2 / s), Math.round(ISLAND.hz * 2 / s), s, 0xc39a68, OAK, OAK_D);
  place(mesh(geo), ISLAND.x, 0, ISLAND.z);
  fixedBox(ISLAND.hx, COUNTER_H / 2, ISLAND.hz, ISLAND.x, COUNTER_H / 2, ISLAND.z);
  // round wooden boards marking the three spots
  for (const x of ISLAND_SLOTS) {
    const b = mesh(vox(7, 1, 7, 0.2, (xx, _y, z) => Math.hypot(xx - 3, z - 3) < 3.4 ? ((xx + z) % 3 ? 0xd8b07a : 0xcda06a) : null, [3.5, 0, 3.5], false), MAT.matte, false, true);
    place(b, ISLAND.x + x, COUNTER_H + 0.005, ISLAND.z);
  }
}

// ---------------------------------------------------------------- ingredient crates
const CRATE_LOOK: Record<string, (x: number, y: number, z: number) => number | null> = {
  bun: (x, y, z) => (Math.hypot((x % 4) - 1.5, (z % 4) - 1.5) < 1.8 ? (y === 1 ? 0xe9b46a : 0xd48f3e) : null),
  patty: (x, y, z) => ((x % 4) < 3 && (z % 4) < 3 ? (y === 1 ? 0xc9504a : 0xb0403c) : null),
  root: (x, y, z) => ((x + z * 2) % 5 < 3 ? (y === 1 ? 0x9a6dd8 : 0x7d52b8) : ((x + z) % 7 === 0 ? 0x6fcf6a : null)),
  bottle: (x, y, z) => ((x % 3) === 1 && (z % 3) === 1 ? (y === 1 ? 0xbfe7ef : 0x8fcad8) : null),
};
function crate(kind: string, x: number) {
  const s = 0.2, nx = Math.round(CRATE_HX * 2 / s), nz = Math.round(CRATE_HZ * 2 / s), ny = Math.round(CRATE_H / s);
  const look = CRATE_LOOK[kind];
  const geo = vox(nx, ny + 2, nz, s, (xx, y, z) => {
    const edge = xx === 0 || z === 0 || xx === nx - 1 || z === nz - 1;
    if (y < ny) {
      if (edge) return (y % 2 === 0 || xx % 5 === 0 || z % 5 === 0) ? OAK_D : shade(OAK, xx, y, z, 0.06, 2);
      return y === ny - 1 ? 0x4a3020 : null;
    }
    if (edge) return null;
    return look(xx - 1, y - ny + 1, z - 1);
  });
  place(mesh(geo), x, 0, CRATE_Z);
  fixedBox(CRATE_HX, CRATE_H / 2, CRATE_HZ, x, CRATE_H / 2, CRATE_Z);
}

// ---------------------------------------------------------------- cooking line
function grill() {
  // a stone hearth with an iron grate, glowing coals, and a sleepy little dragon on the back
  const s = 0.2, nx = Math.round(GRILL.hx * 2 / s), nz = Math.round(GRILL.hz * 2 / s), ny = Math.round(COUNTER_H / s);
  const geo = vox(nx, ny, nz, s, (x, y, z) => {
    const edge = x === 0 || z === 0 || x === nx - 1 || z === nz - 1;
    if (y === ny - 1) return edge ? STONE_D : (x % 2 === 0 ? IRON : null);
    if (y === ny - 2 && !edge) return null;
    if (y === ny - 3 && !edge) return null;
    if (y === ny - 4 && !edge) return null;
    if (y < ny - 4 && !edge) return y === ny - 5 ? 0x3a2a24 : null;
    if (z === nz - 1 && y > 1 && y < ny - 2 && x > 2 && x < nx - 3) return null;         // the opening
    return shade(STONE, x >> 1, y >> 1, z >> 1, 0.1, 3);
  });
  place(mesh(geo), GRILL.x, 0, GRILL.z);
  const coals = mesh(vox(nx - 2, 1, nz - 2, s, (x, _y, z) => ((x * 3 + z * 5) % 4 === 0 ? 0xffd27a : (x + z) % 3 === 0 ? 0xff7a2a : 0xd0441c), [(nx - 2) / 2, 0, (nz - 2) / 2], false), GLOW, false, false);
  place(coals, GRILL.x, (ny - 4) * s, GRILL.z);
  fixedBox(GRILL.hx, COUNTER_H / 2, GRILL.hz, GRILL.x, COUNTER_H / 2, GRILL.z);
  // the dragon: curled up on a ledge at the back of the hearth
  const dragon = buildDragon();
  place(dragon, GRILL.x + 0.6, COUNTER_H, GRILL.z - GRILL.hz - 0.15);
  dragon.rotation.y = -0.4;
  grillDragon.obj = dragon;
  lights.grill = new THREE.PointLight(0xff8a3a, 6, 9, 1.6);
  place(lights.grill, GRILL.x, COUNTER_H + 0.9, GRILL.z + 0.6);
}
export const grillDragon = { obj: null as THREE.Object3D | null };
export function buildDragon(scale = 0.11) {
  const R1 = 0xd2452e, R2 = 0xb53424, BELLY = 0xf2c26b, EYE = 0x1d1410, HORN = 0xf3e6c6, WING = 0xe0763a;
  const g = new THREE.Group();
  const body = mesh(vox(10, 6, 7, scale, boxes([
    [1, 0, 1, 8, 4, 5, R1], [2, 0, 2, 7, 1, 4, BELLY], [0, 1, 2, 0, 2, 4, R2],
    (x, y, z) => (y === 5 && x % 2 === 0 && x > 1 && x < 8 && z === 3 ? 0xf0a040 : undefined),   // spines
  ]), [5, 0, 3.5]));
  g.add(body);
  const head = mesh(vox(6, 5, 5, scale, boxes([
    [0, 0, 0, 5, 3, 4, R1], [4, 0, 1, 5, 1, 3, BELLY], [1, 2, 0, 1, 2, 0, EYE], [1, 2, 4, 1, 2, 4, EYE],
    [0, 4, 0, 0, 4, 0, HORN], [0, 4, 4, 0, 4, 4, HORN], [5, 2, 1, 5, 2, 1, 0x7a1e14], [5, 2, 3, 5, 2, 3, 0x7a1e14],
  ]), [0, 0, 2.5]));
  head.position.set(4.2 * scale, 1.5 * scale, 0); g.add(head);
  const wing = mesh(vox(5, 1, 4, scale, (x, _y, z) => (x + z < 7 ? WING : null), [0, 0, 0]));
  wing.position.set(-1 * scale, 5 * scale, -0.5 * scale); wing.rotation.z = 0.5; g.add(wing);
  const tail = mesh(vox(6, 2, 2, scale, (x) => (x < 5 ? R2 : 0xf0a040), [6, 0, 1]));
  tail.position.set(-4.5 * scale, 0.5 * scale, 1.5 * scale); tail.rotation.y = -0.6; g.add(tail);
  g.userData = { head, wing, tail };
  return g;
}
function fryer() {
  // a squat black cauldron on a stone stand, bubbling green
  const s = 0.2, nx = Math.round(FRYER.hx * 2 / s), nz = Math.round(FRYER.hz * 2 / s), ny = Math.round(COUNTER_H / s);
  const stand = vox(nx, 3, nz, s, (x, y, z) => shade(STONE_D, x >> 1, y, z >> 1, 0.1, 3));
  place(mesh(stand), FRYER.x, 0, FRYER.z);
  const r = Math.min(nx, nz) / 2 + 0.5;
  const pot = vox(nx, ny - 3, nz + 2, s, (x, y, z) => {
    const d = Math.hypot((x - nx / 2 + 0.5) * 0.8, z - (nz + 2) / 2 + 0.5);
    const rr = r * (y < 2 ? 0.75 + y * 0.12 : 1);
    if (d > rr) return null;
    if (y === ny - 4) return d > rr - 1.2 ? 0x2a2830 : null;
    if (d > rr - 1.2) return 0x26242c;
    return null;
  });
  place(mesh(pot, MAT.metal), FRYER.x, 3 * s, FRYER.z);
  const brew = mesh(vox(nx - 2, 1, nz, s, (x, _y, z) => (Math.hypot((x - (nx - 2) / 2 + 0.5) * 0.8, z - nz / 2 + 0.5) < r - 1.2 ? ((x * 7 + z * 3) % 5 === 0 ? 0xb8ff6a : 0x6ad24a) : null), [(nx - 2) / 2, 0, nz / 2], false), GLOW, false, false);
  place(brew, FRYER.x, COUNTER_H - 0.5, FRYER.z);
  fixedBox(FRYER.hx, COUNTER_H / 2, FRYER.hz, FRYER.x, COUNTER_H / 2, FRYER.z);
  lights.fryer = new THREE.PointLight(0x8cff6a, 1.4, 6, 1.8);
  place(lights.fryer, FRYER.x, COUNTER_H + 0.6, FRYER.z + 0.5);
}
function fountain() {
  // a stone basin with a floating blue crystal pouring sparkling potion
  const s = 0.2, nx = Math.round(FOUNTAIN.hx * 2 / s), nz = Math.round(FOUNTAIN.hz * 2 / s), ny = Math.round(COUNTER_H / s);
  const geo = vox(nx, ny, nz, s, (x, y, z) => {
    const edge = x === 0 || z === 0 || x === nx - 1 || z === nz - 1;
    if (!edge && y >= ny - 2) return y === ny - 2 ? 0x4fd8e8 : null;
    if (!edge && y < ny - 2) return null;
    return shade(0xb6b1bd, x >> 1, y >> 1, z >> 1, 0.08, 3);
  });
  place(mesh(geo), FOUNTAIN.x, 0, FOUNTAIN.z);
  const pool = mesh(vox(nx - 2, 1, nz - 2, s, (x, _y, z) => ((x + z) % 4 === 0 ? 0xb8fbff : 0x56d6ea), [(nx - 2) / 2, 0, (nz - 2) / 2], false), GLOW, false, false);
  place(pool, FOUNTAIN.x, COUNTER_H - 0.18, FOUNTAIN.z);
  fixedBox(FOUNTAIN.hx, COUNTER_H / 2, FOUNTAIN.hz, FOUNTAIN.x, COUNTER_H / 2, FOUNTAIN.z);
  const crystal = mesh(vox(3, 6, 3, 0.14, (x, y, z) => (Math.abs(x - 1) + Math.abs(z - 1) <= (y < 3 ? y * 0.7 + 0.3 : (5 - y) * 0.7 + 0.3) ? (y % 2 ? 0x7fe9ff : 0xc4f7ff) : null), [1.5, 0, 1.5]), GLOW, false, false);
  crystal.name = 'crystal';
  place(crystal, FOUNTAIN.x - 0.6, COUNTER_H + 1.0, FOUNTAIN.z - 0.35);
  fountainCrystal.obj = crystal;
  lights.fountain = new THREE.PointLight(0x5fd8ff, 3, 8, 1.6);
  place(lights.fountain, FOUNTAIN.x, COUNTER_H + 1.0, FOUNTAIN.z + 0.4);
}
export const fountainCrystal = { obj: null as THREE.Object3D | null };

// ---------------------------------------------------------------- dining hall
function dining() {
  const s = 0.2;
  const tables = [[-15.7, -6.2], [-15.7, -2.1], [-15.7, 2.1]];
  for (const [x, z] of tables) {
    const t = vox(9, 5, 9, s, (xx, y, zz) => {
      if (y === 4) return shade(OAK_L, xx >> 1, 0, zz >> 1, 0.06, 2);
      if ((xx === 1 || xx === 7) && (zz === 1 || zz === 7)) return OAK_D;
      return null;
    });
    place(mesh(t), x, 0, z);
    // a candle on each table
    const c = mesh(vox(1, 3, 1, 0.12, (_x, y) => (y < 2 ? 0xf4ead2 : 0xffc85a), [0.5, 0, 0.5], false), GLOW, false, false);
    place(c, x, 1.0, z);
    for (const dz of [-1.5, 1.5]) {
      const st = vox(3, 3, 3, s, (_x, y) => (y === 2 ? OAK : (y < 2 ? OAK_D : null)));
      place(mesh(st), x + 0.2, 0, z + dz);
    }
  }
  // barrels and a shelf of jars along the outer wall
  for (const [x, z] of [[-16.8, -7.3], [-16.6, 5.0]]) {
    const b = vox(6, 7, 6, s, (xx, y, zz) => (Math.hypot(xx - 2.5, zz - 2.5) < (y === 0 || y === 6 ? 2.4 : 2.9) ? (y === 1 || y === 5 ? IRON : shade(OAK, xx, y, zz, 0.06, 2)) : null));
    place(mesh(b), x, 0, z);
  }
}

// ---------------------------------------------------------------- drive-thru lane
function lane() {
  // a lamp post and a hanging sign with a dragon on it
  const post = mesh(vox(1, 18, 1, 0.2, (_x, y) => (y > 15 ? 0x3a3840 : 0x4a3a2a), [0.5, 0, 0.5]));
  place(post, 16.3, 0, 3.4);
  const lamp = mesh(vox(3, 3, 3, 0.16, (x, y, z) => (x === 1 && z === 1 ? 0xffd27a : y === 2 ? IRON : 0xffe2a0), [1.5, 0, 1.5], false), GLOW, false, false);
  place(lamp, 16.3, 3.6, 3.4);
  const sign = mesh(vox(9, 6, 1, 0.2, (x, y) => (x === 0 || x === 8 || y === 0 || y === 5 ? OAK_D : (x > 2 && x < 6 && y > 1 && y < 4 ? 0xd2452e : 0xe9d3a6)), [4.5, 0, 0.5]));
  sign.rotation.y = Math.PI / 2; place(sign, 16.4, 2.2, -3.2);
  const sp = mesh(vox(1, 11, 1, 0.2, () => OAK_D, [0.5, 0, 0.5])); place(sp, 16.4, 0, -3.2);
}

// ---------------------------------------------------------------- lanterns
export const lanternLights: THREE.PointLight[] = [];
function lanterns() {
  for (const [x, z] of [[-6.4, 2.2], [6.4, 2.2]]) {
    const p = new THREE.PointLight(0xffb866, 7, 13, 1.5);
    place(p, x, 3.5, z);
    lanternLights.push(p);
  }
}
