import * as THREE from 'three';
import { vox, boxes } from '../voxel/mesher';
import { mesh } from '../render/renderer';
import { CFG, CH } from '../config';

const SKIN = 0xf1bd94, WHITE = 0xf7f3ec, EYE = 0x2a1a10, PANTS = 0x4d3a2e, SHOE = 0x2b1d15, HAIR = 0x6b4128;
const S = 0.07 * CFG.cookScale;

export interface CookLook { body: number; hat: number; mark: 'dot' | 'stripe'; }

/** a tiny chef: oversized hat, apron, face that can blink, grin and gasp */
export function buildCook(look: CookLook) {
  const root = new THREE.Group(), tilt = new THREE.Group();
  root.add(tilt);
  tilt.position.y = -CH;
  const torso = mesh(vox(9, 15, 9, S, boxes([
    [1, 3, 1, 7, 8, 6, WHITE],
    [2, 3, 6, 6, 7, 6, look.body],              // apron
    [3, 6, 6, 5, 6, 6, WHITE],                  // apron pocket
    [1, 8, 1, 7, 8, 6, look.body],              // neckerchief
    [1, 9, 1, 7, 13, 6, SKIN],                  // head
    [1, 12, 1, 7, 13, 1, HAIR], [1, 12, 1, 1, 13, 3, HAIR], [7, 12, 1, 7, 13, 3, HAIR],
    [4, 10, 7, 4, 10, 7, 0xe8a47c],              // nose
    [2, 10, 6, 2, 10, 6, 0xf09a8c], [6, 10, 6, 6, 10, 6, 0xf09a8c],
    [1, 14, 1, 7, 14, 6, WHITE],                // hat band
  ]), [4.5, 0, 4]));
  tilt.add(torso);
  // oversized chef hat: puffy and tall, in the player's colour, with a mark on top that isn't colour alone
  const hat = mesh(vox(11, 6, 10, S, (x, y, z) => {
    const cx = Math.abs(x - 5), cz = Math.abs(z - 4.5);
    const r = y >= 5 ? 3.6 : y >= 3 ? 5.2 : 4.6;
    if (cx * cx + cz * cz > r * r) return null;
    if (y === 5 && (look.mark === 'dot' ? cx * cx + cz * cz < 2.2 : Math.abs(x - 5) < 0.6)) return 0xffffff;
    return look.hat;
  }, [5.5, 0, 5]));
  hat.position.set(0, 15 * S, 0.035);
  tilt.add(hat);
  // eyes and mouth as small parts so the face can change
  const eyes = [-1, 1].map(sx => { const e = mesh(vox(1, 2, 1, S, () => EYE, [0.5, 0, 0])); e.position.set(sx * S, 10.5 * S, 2.6 * S); tilt.add(e); return e; });
  const mouthClosed = mesh(vox(3, 1, 1, S, () => 0x9b3b33, [1.5, 0, 0])); mouthClosed.position.set(0, 9.3 * S, 2.6 * S); tilt.add(mouthClosed);
  const mouthOpen = mesh(vox(3, 2, 1, S, (x, y) => (y === 0 && x === 1) ? 0xe35d55 : 0x5a1a16, [1.5, 0, 0])); mouthOpen.position.set(0, 8.9 * S, 2.6 * S); mouthOpen.visible = false; tilt.add(mouthOpen);
  const leg = vox(2, 3, 2, S, (x, y) => (y === 0 ? SHOE : PANTS), [1, 3, 1]);
  const arm = vox(2, 5, 2, S, (x, y) => (y === 0 ? SKIN : WHITE), [1, 5, 1]);
  const legs = [-1, 1].map(sx => { const l = mesh(leg); l.position.set(sx * 0.105 * CFG.cookScale, 0.21 * CFG.cookScale, 0); tilt.add(l); return l; });
  const arms = [-1, 1].map(sx => { const a = mesh(arm); a.position.set(sx * 0.315 * CFG.cookScale, 0.6 * CFG.cookScale, 0); tilt.add(a); return a; });
  return { root, tilt, torso, hat, eyes, mouthClosed, mouthOpen, legs, arms };
}
export type CookParts = ReturnType<typeof buildCook>;
