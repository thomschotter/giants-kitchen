import * as THREE from 'three';
import { vox, boxes, type Box } from '../voxel/mesher';
import { mesh } from '../render/renderer';

// Customer models, built from voxels: an elf, a dwarf and an orc, plus the beast that pulls drive-thru carts.

export type Race = 'elf' | 'dwarf' | 'orc';
export const RACES: Race[] = ['elf', 'dwarf', 'orc'];
const S = 0.125;

interface Look { w: number; h: number; legs: number; skin: number; body: number; trim: number; hair: number; extra: Box[] }
function look(r: Race): Look {
  const skin = { elf: 0xf3d6bd, dwarf: 0xe9b48f, orc: 0x87a46a }[r];
  if (r === 'elf') return { w: 7, h: 22, legs: 7, skin, body: 0x3f8a5a, trim: 0xe8c86a, hair: 0xf2dc8a, extra: [
    [0, 17, 2, 0, 18, 3, skin], [6, 17, 2, 6, 18, 3, skin], [-1, 18, 2, -1, 19, 2, skin], [7, 18, 2, 7, 19, 2, skin],   // pointed ears
    [1, 21, 0, 5, 21, 4, 0xf2dc8a], [1, 15, 0, 5, 20, 0, 0xf2dc8a],                                                    // hair
    [2, 9, 5, 4, 9, 5, 0xe8c86a],                                                                                      // brooch
  ] };
  if (r === 'dwarf') return { w: 9, h: 15, legs: 4, skin, body: 0xa8402e, trim: 0x6b4a2a, hair: 0xa0552a, extra: [
    [1, 6, 5, 7, 11, 5, 0xb5642e], [2, 5, 5, 6, 5, 5, 0xb5642e], [3, 4, 5, 5, 4, 5, 0xb5642e],                        // big beard
    [0, 14, 0, 8, 15, 5, 0x9aa0a8], [4, 16, 2, 4, 16, 3, 0x9aa0a8],                                                    // iron helmet
    [0, 6, 0, 8, 6, 5, 0x6b4a2a], [4, 6, 6, 4, 6, 6, 0xe8c86a],                                                        // belt + buckle
  ] };
  return { w: 10, h: 21, legs: 7, skin, body: 0x6e5236, trim: 0x4a3626, hair: 0x2a2420, extra: [
    [2, 14, 6, 2, 15, 6, 0xf3ead2], [7, 14, 6, 7, 15, 6, 0xf3ead2],                                                    // tusks
    [1, 20, 1, 8, 20, 4, 0x2a2420], [4, 21, 1, 5, 22, 4, 0x2a2420],                                                    // top knot
    [0, 12, 0, 9, 12, 5, 0x9a8a7a],                                                                                    // fur collar
  ] };
}

export function buildFolk(r: Race) {
  const L = look(r), D = 6, EYE = r === 'orc' ? 0xf5d23a : 0x2a1a10;
  const headH = r === 'dwarf' ? 6 : 7, top = L.h - 1, headY = top - headH + 1;
  const torso = mesh(vox(L.w + 2, L.h + 2, D + 2, S, boxes([
    [0, L.legs, 0, L.w - 1, headY - 1, D - 1, L.body],                                    // body / tunic
    [0, L.legs, D - 1, L.w - 1, L.legs, D - 1, L.trim],
    [1, headY, 0, L.w - 2, top, D - 1, L.skin],                                           // head
    [2, headY + headH - 3, D, 2, headY + headH - 3, D, EYE], [L.w - 3, headY + headH - 3, D, L.w - 3, headY + headH - 3, D, EYE],
    [3, headY + 1, D, L.w - 4, headY + 1, D, r === 'orc' ? 0x3a2a20 : 0xa0443a],          // mouth
    ...L.extra,
  ].map(b => (typeof b === 'function' ? b : [b[0] + 1, b[1], b[2] + 1, b[3] + 1, b[4], b[5] + 1, b[6]] as Box))), [(L.w + 2) / 2, 0, (D + 2) / 2]));
  const g = new THREE.Group(), tilt = new THREE.Group();
  g.add(tilt); tilt.add(torso);
  const leg = vox(3, L.legs, 3, S, (_x, y) => (y === 0 ? 0x2b1d15 : r === 'elf' ? 0x6a5a3a : 0x4a3a2e), [1.5, L.legs, 1.5]);
  const legs = [-1, 1].map(sx => { const m = mesh(leg); m.position.set(sx * (L.w / 4) * S, L.legs * S, 0); tilt.add(m); torso.position.y = 0; return m; });
  const armLen = Math.round((headY - L.legs) * 0.9);
  const arm = vox(2, armLen, 2, S, (_x, y) => (y < 2 ? L.skin : L.body), [1, armLen, 1]);
  const arms = [-1, 1].map(sx => { const m = mesh(arm); m.position.set(sx * (L.w / 2 + 1) * S, (headY - 1) * S, 0); tilt.add(m); return m; });
  // torso mesh holds legs region too (empty below the body), legs are separate meshes so they can swing
  g.userData = { legs, arms, tilt, height: (L.h + 1) * S };
  return g;
}

/** the cart for the drive-thru: a wooden cart pulled by a big friendly lizard */
export function buildCart() {
  const g = new THREE.Group();
  const cart = mesh(vox(14, 8, 26, S, (x, y, z) => {
    const edge = x === 0 || x === 13 || z === 0 || z === 25;
    if (y < 3) return null;
    if (y === 3) return 0x7a5232;
    if (edge) return y === 7 ? 0x5a3a22 : (z % 6 === 0 ? 0x5a3a22 : 0x9a6a3e);
    return null;
  }, [7, 0, 13]));
  g.add(cart);
  const wheel = vox(1, 7, 7, S, (_x, y, z) => (Math.hypot(y - 3, z - 3) < 3.6 ? (Math.hypot(y - 3, z - 3) < 1.2 || y === 3 || z === 3 ? 0x5a3a22 : (Math.hypot(y - 3, z - 3) > 2.6 ? 0x3a2a1a : null)) : null), [0.5, 0, 3.5]);
  const wheels: THREE.Mesh[] = [];
  for (const [x, z] of [[-0.75, -0.8], [0.75, -0.8], [-0.75, 0.8], [0.75, 0.8]]) { const w = mesh(wheel); w.position.set(x, 0, z); g.add(w); wheels.push(w); }
  // the lizard, harnessed in front (toward -z, the way the cart drives)
  const liz = mesh(vox(10, 9, 26, S, boxes([
    [1, 2, 4, 8, 6, 18, 0x4f9a6a], [2, 2, 5, 7, 2, 17, 0xd8e6a0],                  // body, belly
    [2, 4, 0, 7, 8, 5, 0x5aa676], [2, 7, 1, 2, 7, 1, 0x1a1a10], [7, 7, 1, 7, 7, 1, 0x1a1a10],   // head, eyes
    [3, 5, 0, 6, 5, 0, 0xc04a3a],                                                    // smile
    [4, 3, 19, 5, 5, 25, 0x4f9a6a],                                                  // tail
    [1, 0, 6, 2, 1, 7, 0x3e7a52], [7, 0, 6, 8, 1, 7, 0x3e7a52], [1, 0, 15, 2, 1, 16, 0x3e7a52], [7, 0, 15, 8, 1, 16, 0x3e7a52],
    [0, 6, 8, 9, 6, 9, 0x8a5a2a],                                                    // harness
  ]), [5, 0, 26]));
  liz.position.set(0, 0, -1.0); g.add(liz);
  g.userData = { wheels, liz };
  return g;
}
