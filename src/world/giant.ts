import * as THREE from 'three';
import { vox } from '../voxel/mesher';
import { scene, mesh, MAT } from '../render/renderer';
import { fixedBox } from '../physics/world';
import { sfx } from '../audio/sfx';
import { puff } from '../fx/particles';
import { on } from '../core/events';
import { damp, ease, clamp } from '../core/math';
import { CFG, CH } from '../config';
import type { Cook } from '../characters/cook';

// The friendly giant: sits at the end of the table, watches everything, laughs at mishaps,
// and scoops up any cook who falls off the table.
const GSKIN = 0xe6a27c;
export const HEAD = { x: -16.3, y: 1.6 };
const HAND_Z = 5.2, HAND_X = -13.0;

type Mood = { mouth: string; brow: number; browY: number; t: number; next?: string; say?: string; bob?: number; browTilt?: number; drum?: number; closed?: number; shake?: number; tint?: number; cough?: number };
const MOOD: Record<string, Mood> = {
  idle: { mouth: 'smile', brow: 0, browY: 0, t: 0 },
  eager: { mouth: 'grin', brow: 0.15, browY: 0.1, t: 2.5, say: 'mmm' },
  ooh: { mouth: 'o', brow: 0.3, browY: 0.15, t: 1.4, say: 'ooh' },
  oops: { mouth: 'o', brow: 0.35, browY: 0.2, t: 0.7, next: 'laugh', say: 'oh' },
  laugh: { mouth: 'laugh', brow: 0.2, browY: 0.1, t: 1.8, bob: 1, say: 'hoho' },
  yay: { mouth: 'grin', brow: 0.25, browY: 0.12, t: 2.2, bob: 0.5, say: 'mmm' },
  puzzled: { mouth: 'flat', brow: -0.3, browY: 0, t: 1.5, browTilt: 1, say: 'hmm' },
  hmph: { mouth: 'frown', brow: -0.45, browY: -0.05, t: 2.2, drum: 1, say: 'hmph' },
  open: { mouth: 'o', brow: 0.3, browY: 0.15, t: 1.2 },
  yum: { mouth: 'grin', brow: 0.3, browY: 0.15, t: 3.2, bob: 0.7, closed: 1, say: 'yum' },
  meh: { mouth: 'flat', brow: -0.1, browY: 0, t: 2.6, browTilt: 1, say: 'meh' },
  yuck: { mouth: 'wavy', brow: -0.35, browY: -0.05, t: 3, shake: 1, tint: 1, say: 'hmm' },
  cough: { mouth: 'o', brow: -0.3, browY: 0, t: 3, shake: 0.6, cough: 1, say: 'hmm' },
  giggle: { mouth: 'laugh', brow: 0.2, browY: 0.1, t: 1.2, bob: 0.6, say: 'hehe' },
  careful: { mouth: 'o', brow: 0.25, browY: 0.1, t: 2.2, say: 'hmm' },
};

export const giant = {
  g: new THREE.Group(), head: new THREE.Group(), mood: 'idle', moodT: 0, blinkT: 2, lock: 0,
  mouths: {} as Record<string, THREE.Mesh>, eyes: [] as { g: THREE.Group; pupil: THREE.Mesh; lid: THREE.Mesh; brow: THREE.Mesh; sz: number }[],
  fingers: [] as THREE.Mesh[][], headMat: MAT.matte.clone(), tint: 0, chomp: 0,
  lookAt: null as THREE.Vector3 | null, lookAtFallback: new THREE.Vector3(0, 0, 0),
  react(m: string) {
    if (this.lock > 0 && !['yum', 'meh', 'yuck', 'cough', 'open', 'hmph'].includes(m)) return;
    this.mood = m; this.moodT = 0;
    const d = MOOD[m]; if (d.say) sfx.giant(d.say);
  },
};

function handGeo() {
  const g = new THREE.Group();
  const palm = mesh(vox(8, 5, 9, 0.15, () => GSKIN, [0, 0, 4.5])); g.add(palm);
  const fingers: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const f = mesh(vox(6, 3, 2, 0.15, (x) => (x === 5 ? 0xf2c3a8 : GSKIN), [0, 0, 1]));
    f.position.set(1.2, 0, (i - 1.5) * 0.33); g.add(f); fingers.push(f);
  }
  return { g, fingers };
}

export function buildGiant() {
  const s = 0.2, RX = 1.9, RY = 2.3, RZ = 2.9;
  const headM = mesh(vox(20, 24, 34, s, (x, y, z) => {
    const px = (x + 0.5 - 10) * s, py = (y + 0.5 - 12) * s, pz = (z + 0.5 - 17) * s;
    const e = (px / RX) ** 2 + (py / RY) ** 2 + (pz / RZ) ** 2;
    const ear = Math.abs(pz) > RZ - 0.4 && Math.abs(pz) < RZ + 0.35 && Math.abs(py - 0.1) < 0.55 && Math.abs(px + 0.1) < 0.35;
    if (e > 1 && !ear) return null;
    if (ear) return 0xd98f6c;
    if (py > 0.9 && px < 0.6 && e > 0.55) return py > 1.9 ? GSKIN : 0x6a4128;
    if (px > 1.2 && py < -0.3 && py > -0.7 && Math.abs(pz) > 0.9 && Math.abs(pz) < 1.6) return 0xf08f86;
    return GSKIN;
  }, [10, 12, 17]), giant.headMat);
  giant.head.add(headM);
  const nose = mesh(vox(4, 4, 4, s, () => 0xd98a68, [0, 2, 2])); nose.position.set(1.72, 0.05, 0); giant.head.add(nose);
  const stache = mesh(vox(2, 2, 14, s, (x, y, z) => (y === 1 && (z < 2 || z > 11)) ? null : 0x5a3622, [1, 1, 7])); stache.position.set(1.75, -0.48, 0); giant.head.add(stache);
  giant.eyes = [-1, 1].map(sz => {
    const eg = new THREE.Group(); eg.position.set(1.58, 0.6, sz * 1.0);
    const white = mesh(vox(2, 4, 4, s, () => 0xfdfaf2, [1, 2, 2]));
    const pupil = mesh(vox(1, 2, 2, s, () => 0x241812, [0, 1, 1])); pupil.position.x = 0.2;
    const lid = mesh(vox(2, 4, 5, s, () => 0xdc9672, [0, 4, 2.5])); lid.position.set(0.05, 0.42, 0); lid.scale.y = 0.05;
    const brow = mesh(vox(1, 1, 5, s, () => 0x4e2f1c, [0.5, 0.5, 2.5])); brow.position.set(0.12, 0.62, 0);
    eg.add(white, pupil, lid, brow); giant.head.add(eg);
    return { g: eg, pupil, lid, brow, sz };
  });
  const defs: Record<string, [number, number, (x: number, y: number) => number | null]> = {
    smile: [8, 3, (x, y) => (y === 0 && x > 1 && x < 6) || (y === 1 && (x === 1 || x === 6)) || (y === 2 && (x === 0 || x === 7)) ? 0x7a2a22 : null],
    grin: [8, 4, (x, y) => { if (y === 3) return (x === 0 || x === 7) ? null : 0xfbf6ee; if (y === 0) return x > 1 && x < 6 ? 0xd9574f : (x > 0 && x < 7 ? 0x5a1a16 : null); return 0x5a1a16; }],
    o: [4, 4, (x, y) => ((x === 0 || x === 3) && (y === 0 || y === 3)) ? null : (x > 0 && x < 3 && y > 0 && y < 3 ? 0x3a0e0c : 0x7a2a22)],
    frown: [8, 3, (x, y) => (y === 2 && x > 1 && x < 6) || (y === 1 && (x === 1 || x === 6)) || (y === 0 && (x === 0 || x === 7)) ? 0x7a2a22 : null],
    flat: [6, 1, () => 0x7a2a22],
    wavy: [8, 3, (x, y) => (y === (x % 4 < 2 ? 1 : 2)) ? 0x7a2a22 : (y === 0 && x > 2 && x < 5 ? 0x7fc04a : null)],
    laugh: [8, 5, (x, y) => { if ((x === 0 || x === 7) && y < 2) return null; if (y === 4) return x > 0 && x < 7 ? 0xfbf6ee : null; if (y < 2 && x > 2 && x < 5) return 0xd9574f; return 0x4a1410; }],
  };
  for (const [k, [w, h, f]] of Object.entries(defs)) {
    const m = mesh(vox(1, h, w, s, (x, y, z) => f(z, y), [0, h / 2, w / 2]));
    m.position.set(1.62, -0.98, 0); m.scale.setScalar(1.35); m.visible = k === 'smile';
    giant.head.add(m); giant.mouths[k] = m;
  }
  giant.head.rotation.z = 0.95;
  giant.head.position.set(HEAD.x, HEAD.y, 0);
  const body = mesh(vox(18, 16, 48, s, (x, y, z) => {
    if (x > 13 && Math.abs(z - 24) < 9 && y > 5) return (x + y + z) % 17 === 0 ? 0xe7e1d6 : 0xfbf8f1; // napkin tucked in
    return (Math.floor(z / 3) % 2) ? 0x3f6f6a : 0x4c837c;
  }, [18, 16, 24]));
  body.position.set(HEAD.x + 1.0, 0.6, 0);
  giant.g.add(body);
  for (const sz of [-1, 1]) {
    const arm = mesh(vox(14, 6, 7, s, (x) => (Math.floor(x / 3) % 2) ? 0x3f6f6a : 0x4c837c, [14, 3, 3.5]));
    arm.position.set(HAND_X - 0.4, 0.25, sz * HAND_Z); giant.g.add(arm);
    const h = handGeo(); h.g.position.set(HAND_X, 0, sz * HAND_Z);
    const thumb = mesh(vox(4, 3, 2, 0.15, () => GSKIN, [0, 0, 1])); thumb.position.set(0.45, 0, -sz * 0.62); h.g.add(thumb);
    giant.g.add(h.g); giant.fingers.push(h.fingers);
    fixedBox(1.2, 0.4, 0.75, HAND_X + 0.7, 0.38, sz * HAND_Z);
  }
  giant.g.add(giant.head);
  scene.add(giant.g);
  // the rescue hand, hidden until somebody falls
  rescueHand.g.visible = false;
  rescueHand.g.scale.setScalar(1.3);
  scene.add(rescueHand.g);
  wire();
}

function wire() {
  on('team:carry', () => { if (giant.mood === 'idle') giant.react('eager'); });
  on('prop:break', () => giant.react('oops'));
  on('prop:lost', () => giant.react('oops'));
  on('cook:flung', () => setTimeout(() => giant.react('laugh'), 400));
  on('cook:tumble', () => { if (Math.random() < 0.5 && giant.mood === 'idle') giant.react('giggle'); });
  on('cook:land', ({ cook }: { cook: Cook }) => {
    const p = cook.pos;
    if (Math.abs(p.x - (HAND_X + 0.7)) < 1.4 && Math.abs(Math.abs(p.z) - HAND_Z) < 1 && cook.groundY > 0.6) giant.react('giggle');
  });
}

// ---------------------------------------------------------------- rescue: a big gentle hand returns fallen cooks
const rescueHand = handGeo();
const rescues: { cook: Cook; t: number; from: THREE.Vector3; to: THREE.Vector3 }[] = [];
export function rescue(c: Cook) {
  if (c.rescuing) return;
  c.letGo();
  c.rescuing = true;
  c.body.setEnabled(false);
  const p = c.body.translation(), T = CFG.table;
  const from = new THREE.Vector3(clamp(p.x, T.x0 - 1, T.x1 + 1), -1.5, clamp(p.z, T.z0 - 1, T.z1 + 1));
  const to = new THREE.Vector3(c.spawnAt.x, 0.15, c.spawnAt.z);
  rescues.push({ cook: c, t: 0, from, to });
  giant.react('careful');
}
const tmp = new THREE.Vector3();
function updateRescues(dt: number) {
  rescueHand.g.visible = rescues.length > 0;
  for (let i = rescues.length - 1; i >= 0; i--) {
    const r = rescues[i]; r.t += dt;
    const D = 2.4, k = Math.min(1, r.t / D);
    // swoop: rise from where they fell, arc over the table, lower gently onto their side
    const up = 6.5;
    if (k < 0.25) tmp.copy(r.from).setY(r.from.y + (up - r.from.y) * ease(k / 0.25));
    else if (k < 0.75) { tmp.lerpVectors(r.from, r.to, ease((k - 0.25) / 0.5)); tmp.y = up; }
    else tmp.copy(r.to).setY(up + (r.to.y - up) * ease((k - 0.75) / 0.25));
    rescueHand.g.position.set(tmp.x - 1.1, tmp.y - 0.25, tmp.z);
    rescueHand.g.rotation.set(0, 0, k > 0.85 ? -(k - 0.85) * 2 : 0);
    r.cook.parts.root.position.set(tmp.x, tmp.y + CH, tmp.z);
    r.cook.parts.tilt.rotation.x = Math.sin(r.t * 6) * 0.15;
    if (k >= 1) {
      rescues.splice(i, 1);
      const c = r.cook;
      c.body.setTranslation({ x: r.to.x, y: CH + 0.3, z: r.to.z }, true);
      c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      c.body.setEnabled(true);
      c.rescuing = false; c.prev = null; c.celebrate = 1;
      sfx.pop(); sfx.yay(c.pitch);
      puff(r.to.x, 0.3, r.to.z, { n: 8, color: 0xfff2a8, size: 0.12, up: 2 });
    }
  }
}

// ---------------------------------------------------------------- per frame
const pupilTarget = new THREE.Vector3(), inv = new THREE.Matrix4();
let timeAcc = 0;
export function updateGiant(dt: number, look: THREE.Vector3) {
  timeAcc += dt;
  updateRescues(dt);
  const d = MOOD[giant.mood];
  giant.moodT += dt;
  giant.lock = Math.max(0, giant.lock - dt);
  if (d.t && giant.moodT > d.t) giant.react(d.next || 'idle');
  const md = MOOD[giant.mood];
  let mouth = md.mouth;
  if (giant.chomp > 0) { giant.chomp -= dt; mouth = Math.sin(giant.chomp * 22) > 0 ? 'o' : 'flat'; }
  for (const k in giant.mouths) giant.mouths[k].visible = k === mouth;
  const target = rescues.length ? rescueHand.g.position : (giant.lookAt ?? look);
  giant.head.updateMatrixWorld();
  inv.copy(giant.head.matrixWorld).invert();
  pupilTarget.copy(target).applyMatrix4(inv);
  for (const e of giant.eyes) {
    const ly = pupilTarget.y - e.g.position.y, lz = pupilTarget.z - e.g.position.z, lx = Math.max(1, pupilTarget.x - e.g.position.x);
    e.pupil.position.y += (clamp(ly / lx * 0.35, -0.2, 0.2) - e.pupil.position.y) * damp(8, dt);
    e.pupil.position.z += (clamp(lz / lx * 0.35, -0.2, 0.2) - e.pupil.position.z) * damp(8, dt);
    const tilt = md.browTilt ? (e.sz > 0 ? 0.25 : -0.1) : 0;
    e.brow.position.y += (0.62 + md.browY + tilt - e.brow.position.y) * damp(10, dt);
    e.brow.rotation.x += (e.sz * md.brow - e.brow.rotation.x) * damp(10, dt);
  }
  giant.blinkT -= dt;
  let lid = md.closed ? 0.8 : 0.05;
  if (giant.blinkT < 0) { lid = 1; if (giant.blinkT < -0.12) giant.blinkT = 2 + Math.random() * 3; }
  for (const e of giant.eyes) e.lid.scale.y += (lid - e.lid.scale.y) * damp(25, dt);
  const bob = (md.bob || 0) * Math.sin(giant.moodT * 14) * 0.12;
  const shake = (md.shake || 0) * Math.sin(giant.moodT * 30) * 0.05 * Math.max(0, 1 - giant.moodT / (md.t || 1));
  giant.head.position.set(HEAD.x + bob * 0.5, HEAD.y + bob, shake * 6);
  giant.head.rotation.set(shake, 0, 0.95 + Math.sin(timeAcc * 0.8) * 0.03);
  giant.tint += ((md.tint || 0) - giant.tint) * damp(3, dt);
  giant.headMat.color.setRGB(1 - giant.tint * 0.3, 1, 1 - giant.tint * 0.35);
  const drum = md.drum || 0;
  giant.fingers.forEach((fs, h) => fs.forEach((f, i) => { f.rotation.z = drum ? Math.max(0, Math.sin(timeAcc * 16 - i * 0.9 - h)) * 0.5 * drum : 0; }));
  if (drum && Math.floor(giant.moodT * 8) !== Math.floor((giant.moodT - dt) * 8)) sfx.tap();
  if (md.cough && Math.random() < dt * 6) {
    const mp = giant.mouths.o.getWorldPosition(new THREE.Vector3());
    puff(mp.x + 0.4, mp.y + 0.5, mp.z, { n: 3, color: 0x3c3530, size: 0.35, spread: 1, up: 2, life: 1.2, grav: 1, drag: 1 });
  }
}
export const mouthWorld = (out: THREE.Vector3) => giant.mouths.o.getWorldPosition(out);
