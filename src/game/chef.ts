import * as THREE from 'three';
import { world, RAPIER, GR, ALL, grp } from '../physics/world';
import { scene } from '../render/renderer';
import { CFG, CH } from '../config';
import { buildCook, CookParts, CookLook } from '../characters/cookModel';
import { sfx } from '../audio/sfx';
import { damp, wrapAngle, clamp } from '../core/math';
import type { Item } from './items';

// A cook: a rotation-locked capsule that walks toward its player's finger, carries one item, and can be busy at a
// station (then its player is playing a minigame and the cook stands there working).

const R = 0.3 * CFG.cookScale, HALF = 0.28 * CFG.cookScale;

export class Chef {
  i: number; side: number; pitch: number; ringColor: number;
  parts: CookParts; ring: THREE.Mesh; hint: THREE.Mesh; body: RAPIER.RigidBody;
  ctrl = false; target = new THREE.Vector3();
  held: Item | null = null;
  busy: string | null = null;          // the station whose minigame this cook's player is playing
  // animation
  yaw = 0; walk = 0; liftAnim = 0; blinkT = 2; celebrate = 0; throwT = 0; catchT = 0; workT = 0;
  idleT = 0; fidget = 0; fidgetKind = 0; hatV = 0; hatA = 0; lastSp = 0; bumpT = 0;
  anim = ''; animLog: { t: number; state: string }[] = [];
  prev = new THREE.Vector3();

  constructor(i: number, look: CookLook, ringColor: number, pitch: number, x: number, z: number) {
    this.i = i; this.ringColor = ringColor; this.pitch = pitch;
    this.side = z > 0 ? 1 : -1;
    this.yaw = this.side > 0 ? Math.PI : 0;
    this.parts = buildCook(look);
    scene.add(this.parts.root);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42 * CFG.cookScale, 0.52 * CFG.cookScale, 32),
      new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.6, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    scene.add(this.ring);
    // the hint: a ring in the player's colour around whatever a rest or a lift of the finger would act on
    this.hint = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
    this.hint.rotation.x = -Math.PI / 2; this.hint.renderOrder = 5; this.hint.visible = false;
    scene.add(this.hint);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, CH + 0.02, z).lockRotations().setLinearDamping(0.1).setCanSleep(false));
    world.createCollider(RAPIER.ColliderDesc.capsule(HALF, R).setMass(CFG.cookMass).setFriction(0.1).setCollisionGroups(grp(GR.COOK, ALL & ~GR.PROP)), this.body);
    this.body.userData = { cook: this };
    this.target.set(x, 0, z);
    this.prev.set(x, CH, z);
  }
  get pos() { return this.body.translation(); }

  /** fixed-step movement toward the finger */
  step(dt: number) {
    this.prev.copy(this.body.translation() as THREE.Vector3);
    const p = this.pos, v = this.body.linvel();
    let dx = 0, dz = 0;
    if (this.ctrl && !this.busy) {
      const tx = this.target.x - p.x, tz = this.target.z - p.z, d = Math.hypot(tx, tz);
      if (d > 0.1) { const s = Math.min(CFG.walk * (this.held ? 0.92 : 1), d * 7); dx = tx / d * s; dz = tz / d * s; }
    }
    const acc = CFG.accel * dt;
    let ex = dx - v.x, ez = dz - v.z; const el = Math.hypot(ex, ez);
    if (el > acc) { ex *= acc / el; ez *= acc / el; }
    this.body.applyImpulse({ x: ex * CFG.cookMass, y: 0, z: ez * CFG.cookMass }, true);
    // never sink through or float above the floor
    if (p.y < CH - 0.2 || p.y > CH + 0.5) { this.body.setTranslation({ x: p.x, y: CH + 0.02, z: p.z }, true); this.body.setLinvel({ x: v.x, y: 0, z: v.z }, true); }
  }

  face(x: number, z: number) { const p = this.pos; this.yaw = Math.atan2(x - p.x, z - p.z); }

  showHint(h: { x: number; y: number; z: number; r: number } | null, time: number) {
    this.hint.visible = !!h;
    if (h) { this.hint.position.set(h.x, h.y + 0.04, h.z); this.hint.scale.setScalar(h.r * (1 + Math.sin(time * 7) * 0.06)); }
  }
  render(dt: number, alpha: number, time: number) {
    const P = this.parts, cur = this.body.translation();
    P.root.position.set(this.prev.x + (cur.x - this.prev.x) * alpha, this.prev.y + (cur.y - this.prev.y) * alpha - CH + CH, this.prev.z + (cur.z - this.prev.z) * alpha);
    const v = this.body.linvel(), sp = Math.hypot(v.x, v.z);
    if (sp > 0.4 && !this.busy) this.yaw += wrapAngle(Math.atan2(v.x, v.z) - this.yaw) * damp(12, dt);
    P.root.rotation.y = this.yaw;
    const prevWalk = this.walk;
    this.walk += dt * sp * 4.2;
    if (Math.floor(prevWalk / Math.PI) !== Math.floor(this.walk / Math.PI) && sp > 0.5) sfx.step(this.pitch);
    const sw = Math.sin(this.walk) * Math.min(1, sp / 2);
    P.legs[0].rotation.x = sw * 0.7; P.legs[1].rotation.x = -sw * 0.7;
    this.liftAnim += ((this.held ? 1 : 0) - this.liftAnim) * damp(10, dt);
    this.celebrate = Math.max(0, this.celebrate - dt);
    const cheer = this.celebrate > 0 ? 1 : 0;
    this.throwT = Math.max(0, this.throwT - dt); this.catchT = Math.max(0, this.catchT - dt);
    const thr = this.throwT > 0 ? Math.sin((1 - this.throwT / 0.45) * Math.PI) : 0;
    const swingA = this.throwT > 0 ? (this.throwT > 0.3 ? -3.0 * (1 - (this.throwT - 0.3) / 0.15) : -3.0 + (0.3 - this.throwT) / 0.3 * 3.6) : 0;
    const cat = this.catchT > 0 ? Math.min(1, this.catchT / 0.15) : 0;
    // working a station: busy hands
    const work = this.busy ? 1 : 0;
    this.workT += dt;
    const still = !this.held && sp < 0.3 && !cheer && !this.busy;
    this.idleT = still ? this.idleT + dt : 0;
    if (this.fidget > 0) this.fidget = Math.max(0, this.fidget - dt);
    else if (this.idleT > 2.5 && Math.random() < dt * 0.35) { this.fidget = 1.4; this.fidgetKind = (Math.random() * 3) | 0; }
    if (!still) this.fidget = 0;
    const fg = this.fidget > 0 ? Math.sin((1 - this.fidget / 1.4) * Math.PI) : 0;
    const breathe = still ? Math.sin(time * 2.2 + this.i * 2) * 0.012 : 0;
    const carry = this.liftAnim * 1.4;           // food carried in front, at chest height
    const wk = Math.sin(this.workT * 14) * 0.4 * work;
    const a0 = -carry + sw * 0.5 * (1 - this.liftAnim) - cheer * (2.8 + Math.sin(time * 18) * 0.3) - work * 1.2 + wk;
    const a1 = -carry - sw * 0.5 * (1 - this.liftAnim) - cheer * (2.8 - Math.sin(time * 18) * 0.3) - work * 1.2 - wk;
    const hatFix = this.fidgetKind === 2 ? fg : 0;
    P.arms[0].rotation.x = a0 - cat * 1.6 - hatFix * 2.9;
    P.arms[1].rotation.x = a1 + swingA - cat * 1.6;
    P.arms[0].rotation.z = -cheer * 0.4 - cat * 0.7 + cat * cat * 0.5 - this.liftAnim * 0.15;
    P.arms[1].rotation.z = cheer * 0.4 + cat * 0.7 - cat * cat * 0.5 + this.liftAnim * 0.15;
    const bob = Math.abs(Math.sin(this.walk)) * 0.06 * Math.min(1, sp / 2) + cheer * Math.abs(Math.sin(time * 9)) * 0.25 + breathe;
    P.tilt.position.y = -CH + bob;
    const lean = Math.min(1, sp / CFG.walk) * 0.12;
    P.tilt.rotation.x = lean + thr * 0.35 - (this.fidgetKind === 1 ? fg * 0.18 : 0) + work * 0.12;
    P.tilt.rotation.z = this.fidgetKind === 0 ? Math.sin(time * 5) * 0.06 * fg : 0;
    P.root.rotation.y = this.yaw + (this.fidgetKind === 0 ? Math.sin((1 - this.fidget / 1.4) * Math.PI * 2) * 0.7 * fg : 0);
    const acc = (sp - this.lastSp) / Math.max(dt, 1e-3); this.lastSp = sp;
    this.hatV += (-this.hatA * 120 - this.hatV * 9 - clamp(acc, -40, 40) * 0.25) * dt; this.hatA += this.hatV * dt;
    this.hatA = clamp(this.hatA, -0.35, 0.35);
    P.hat.rotation.x = this.hatA + (this.fidgetKind === 2 ? fg * 0.25 : 0);
    this.blinkT -= dt;
    const blink = this.blinkT < 0;
    if (this.blinkT < -0.12) this.blinkT = 2 + Math.random() * 3;
    for (const e of P.eyes) e.scale.y = blink ? 0.3 : 1;
    const open = cheer > 0 || cat > 0 || thr > 0.5;
    P.mouthOpen.visible = open; P.mouthClosed.visible = !open;
    this.ring.position.set(P.root.position.x, 0.03, P.root.position.z);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = this.ctrl || this.busy ? 0.95 : 0.45;
    this.ring.scale.setScalar(this.ctrl ? 1.1 + Math.sin(time * 8) * 0.04 : 1);
    const st = this.busy ? 'work' : cheer ? 'celebrate' : this.catchT > 0 ? 'catch' : this.throwT > 0 ? 'throw' : this.held ? 'carry'
      : sp > 0.5 ? 'walk' : this.fidget > 0 ? 'fidget' : 'idle';
    if (st !== this.anim) { this.anim = st; this.animLog.push({ t: +time.toFixed(2), state: st }); if (this.animLog.length > 200) this.animLog.shift(); }
  }
}
export const chefs: Chef[] = [];
