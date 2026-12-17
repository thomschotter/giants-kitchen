import * as THREE from 'three';

/** A dense voxel grid. data[i] is an sRGB hex colour, or -1 for empty. */
export interface VoxGrid { nx: number; ny: number; nz: number; data: Int32Array; }
export type VoxFn = (x: number, y: number, z: number) => number | null | undefined;

export function grid(nx: number, ny: number, nz: number, f: VoxFn): VoxGrid {
  const data = new Int32Array(nx * ny * nz).fill(-1);
  let i = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    const c = f(x, y, z);
    if (c != null && c >= 0) data[i] = c;
  }
  return { nx, ny, nz, data };
}

const AO_CURVE = [0.58, 0.74, 0.88, 1];
const lin = new THREE.Color();

/**
 * Greedy mesher with per-vertex ambient occlusion.
 * Faces between solid and empty cells are merged into the largest rectangles that share
 * the same colour and the same corner occlusion, so big flat areas cost two triangles.
 * s = voxel size, org = origin in voxel units (subtracted before scaling).
 */
export function meshGrid(g: VoxGrid, s: number, org: [number, number, number] = [g.nx / 2, 0, g.nz / 2], ao = true): THREE.BufferGeometry {
  const dims = [g.nx, g.ny, g.nz];
  const solid = (x: number, y: number, z: number) =>
    x >= 0 && y >= 0 && z >= 0 && x < g.nx && y < g.ny && z < g.nz && g.data[x + g.nx * (y + g.ny * z)] >= 0;
  const colorAt = (x: number, y: number, z: number) => g.data[x + g.nx * (y + g.ny * z)];

  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const p = [0, 0, 0], q = [0, 0, 0];

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3;
    const W = dims[u], H = dims[v];
    const mCol = new Int32Array(W * H), mKey = new Int32Array(W * H);
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      for (let slice = 0; slice < dims[d]; slice++) {
        // build mask for faces of voxels in this slice facing sgn*d
        let n = 0;
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++, n++) {
          p[d] = slice; p[u] = i; p[v] = j;
          mCol[n] = -1;
          if (!solid(p[0], p[1], p[2])) continue;
          q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; q[d] += sgn;
          if (solid(q[0], q[1], q[2])) continue;
          mCol[n] = colorAt(p[0], p[1], p[2]);
          let key = 0;
          if (ao) {
            // corners in order (-,-) (+,-) (+,+) (-,+) over (u,v), sampled in the empty layer q
            const occ = (du: number, dv: number) => {
              const a = [q[0], q[1], q[2]], b = [q[0], q[1], q[2]], c = [q[0], q[1], q[2]];
              a[u] += du; b[v] += dv; c[u] += du; c[v] += dv;
              const s1 = solid(a[0], a[1], a[2]) ? 1 : 0, s2 = solid(b[0], b[1], b[2]) ? 1 : 0, cc = solid(c[0], c[1], c[2]) ? 1 : 0;
              return s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
            };
            key = occ(-1, -1) | (occ(1, -1) << 2) | (occ(1, 1) << 4) | (occ(-1, 1) << 6);
          } else key = 0xff;
          mKey[n] = key;
        }
        // greedy merge
        n = 0;
        for (let j = 0; j < H; j++) for (let i = 0; i < W;) {
          n = i + j * W;
          const c = mCol[n];
          if (c < 0) { i++; continue; }
          const k = mKey[n];
          let w = 1;
          while (i + w < W && mCol[n + w] === c && mKey[n + w] === k) w++;
          let h = 1;
          outer: for (; j + h < H; h++) {
            for (let t = 0; t < w; t++) { const m = n + t + h * W; if (mCol[m] !== c || mKey[m] !== k) break outer; }
          }
          // emit quad
          const plane = sgn > 0 ? slice + 1 : slice;
          const corner = (uu: number, vv: number) => { const r = [0, 0, 0]; r[d] = plane; r[u] = uu; r[v] = vv; return r; };
          const cs = [corner(i, j), corner(i + w, j), corner(i + w, j + h), corner(i, j + h)];
          const aos = [k & 3, (k >> 2) & 3, (k >> 4) & 3, (k >> 6) & 3];
          lin.setHex(c);
          const base = pos.length / 3;
          for (let t = 0; t < 4; t++) {
            pos.push((cs[t][0] - org[0]) * s, (cs[t][1] - org[1]) * s, (cs[t][2] - org[2]) * s);
            const nn = [0, 0, 0]; nn[d] = sgn; nor.push(nn[0], nn[1], nn[2]);
            const f = AO_CURVE[aos[t]];
            col.push(lin.r * f, lin.g * f, lin.b * f);
          }
          // flip the diagonal so AO gradients interpolate cleanly
          const flip = aos[0] + aos[2] < aos[1] + aos[3];
          const tri = flip ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
          if (sgn < 0) for (let t = 0; t < 6; t += 3) { const tmp = tri[t + 1]; tri[t + 1] = tri[t + 2]; tri[t + 2] = tmp; }
          for (const t of tri) idx.push(base + t);
          for (let hh = 0; hh < h; hh++) for (let ww = 0; ww < w; ww++) mCol[n + ww + hh * W] = -1;
          i += w;
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** shorthand: build and mesh */
export const vox = (nx: number, ny: number, nz: number, s: number, f: VoxFn, org?: [number, number, number], ao = true) =>
  meshGrid(grid(nx, ny, nz, f), s, org, ao);

// ---------------------------------------------------------------- colour helpers
const tc = new THREE.Color();
/** brightness variation quantised to a few steps so greedy meshing still merges */
export function shade(hex: number, x: number, y: number, z: number, amount = 0.06, steps = 3, cell = 1): number {
  const h = hashCell(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell));
  const k = 1 + (Math.round(h * (steps - 1)) / (steps - 1) - 0.5) * 2 * amount;
  tc.setHex(hex).multiplyScalar(k);
  return tc.getHex();
}
export const mix = (a: number, b: number, t: number) => tc.setHex(a).lerp(new THREE.Color(b), t).getHex();
const hashCell = (x: number, y: number, z: number) => {
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export { hashCell };

/** boxes list helper: [x0,y0,z0,x1,y1,z1,colour] inclusive, or functions; later entries win */
export type Box = [number, number, number, number, number, number, number] | VoxFn;
export const boxes = (list: Box[]): VoxFn => (x, y, z) => {
  let c: number | null = null;
  for (const b of list) {
    if (typeof b === 'function') { const r = b(x, y, z); if (r !== undefined) c = r; }
    else if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]) c = b[6];
  }
  return c;
};
