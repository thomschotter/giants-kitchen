import * as THREE from 'three';
import { world, RAPIER, GR, ALL, grp, castDown, launchTo } from '../physics/world';
import { scene } from '../render/renderer';
import { CFG, CH } from '../config';
import { buildCook, CookParts, CookLook } from './cookModel';
import { sfx } from '../audio/sfx';
import { puff } from '../fx/particles';
import { emit } from '../core/events';
import { damp, wrapAngle, clamp } from '../core/math';
import { propOf, type Prop } from '../interact/props';

const GROUND_OFF = [[0, 0], [0.28, 0], [-0.28, 0], [0, 0.28], [0, -0.28]].map(([x, z]) => [x * CFG.cookScale, z * CFG.cookScale]);
const R = 0.317 * CFG.cookScale, HALF = 0.3 * CFG.cookScale;

export interface Grip { prop: Prop; local: THREE.Vector3; reach: number; }

export class Cook {
  i: number; side: number; pitch: number; look: CookLook; ringColor: number;
  parts: CookParts; ring: THREE.Mesh;
  body!: RAPIER.RigidBody; collider!: RAPIER.Collider;
  spawnAt: { x: number; z: number };
  // control
  ctrl = false; sticky = false; lastAim = new THREE.Vector3(); aimSpeed = 0; fingerMove = 0; slipT = 0; yolkT = 0; aimProp: Prop | null = null; aimT = 0; target = new THREE.Vector3(); screen: { x: number; y: number } | null = null;
  // state
  grab: Grip | null = null; grounded = false; groundY = 0; tumble = 0; flung = false; spin = 0;
  hop: { tx: number; tz: number; top: number } | null = null; hopCD = 0; airT = 0; minVy = 0;
  anim = ''; animLog: { t: number; state: string }[] = [];
  stretch = 0; hangT = 0; anchor = new THREE.Vector3(); rescuing = false; stuckT = 0; celebrate = 0;
  // animation
  yaw = 0; walk = 0; liftAnim = 0; squash = 0; strainT = 0; blinkT = 2; mouthT = 0;
  throwT = 0; catchT = 0; idleT = 0; fidget = 0; fidgetKind = 0; hatV = 0; hatA = 0; lastSp = 0; flail = 0;
  prev: { p: THREE.Vector3 } | null = null;

  constructor(i: number, look: CookLook, ringColor: number, pitch: number, spawnAt: { x: number; z: number }) {
    this.i = i; this.look = look; this.ringColor = ringColor; this.pitch = pitch; this.spawnAt = spawnAt;
    this.side = spawnAt.z > 0 ? 1 : -1;
    this.yaw = this.side > 0 ? Math.PI : 0;
    this.parts = buildCook(look);
    scene.add(this.parts.root);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.46 * CFG.cookScale, 0.56 * CFG.cookScale, 32),
      new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.6, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    scene.add(this.ring);
    this.spawn(spawnAt.x, CH + 0.05, spawnAt.z);
  }

  spawn(x: number, y: number, z: number) {
    if (this.body) world.removeRigidBody(this.body);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).lockRotations().setCcdEnabled(true).setLinearDamping(0.1).setCanSleep(false));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, R).setMass(CFG.cookMass).setFriction(0.2).setCollisionGroups(grp(GR.COOK, ALL)), this.body);
    this.body.userData = { cook: this };
    this.grab = null; this.prev = null; this.tumble = 0; this.flung = false; this.hop = null; this.hopCD = 0;
  }

  get pos() { return this.body.translation(); }
  get feet() { return this.groundY; }

  groundCheck() {
    const t = this.body.translation();
      // the ray counts as the cook (COOK group): whatever the cook is holding is not ground to stand on
    let best = -99;
    for (const [ox, oz] of GROUND_OFF) {
      const h = world.castRay(new RAPIER.Ray({ x: t.x + ox, y: t.y, z: t.z + oz }, { x: 0, y: -1, z: 0 }), CH + 0.2, true, undefined, grp(GR.COOK, ALL & ~GR.DEBRIS), undefined, this.body);
      if (h) best = Math.max(best, t.y - h.timeOfImpact);
    }
    this.groundY = best;
    this.grounded = best > -50;
  }

  letGo(tumble = false) {
    if (!this.grab) return;
    const p = this.grab.prop;
    p.grabbers.delete(this);
    if (!p.grabbers.size && p.alive) p.setGroups(ALL);
    this.grab = null;
    sfx.let(this.pitch);
    emit('cook:release', { cook: this, prop: p });
    if (tumble) this.knock(p.body.translation(), 3, 3.5);
  }

  /** a playful tumble away from a point */
  knock(from: { x: number; z: number }, side: number, up: number) {
    const t = this.pos, dx = t.x - from.x, dz = t.z - from.z, d = Math.hypot(dx, dz) || 1;
    this.body.applyImpulse({ x: dx / d * side, y: up, z: dz / d * side }, true);
    this.tumble = Math.max(this.tumble, 0.9);
    sfx.oof(this.pitch);
    puff(t.x, t.y + 0.7, t.z, { n: 5, color: 0xfff2a8, size: 0.1, up: 1.2 });
    emit('cook:tumble', this);
  }

  fling(tx: number, ty: number, tz: number, T: number) {
    this.letGo();
    launchTo(this.body, tx, ty, tz, T);
    this.tumble = T + 0.3; this.flung = true;
    sfx.wee(this.pitch);
    emit('cook:flung', this);
  }

  /** forgiving hop onto whatever is under (or near) the finger, if it's a ledge worth hopping */
  tryHop(): boolean {
    if (!this.ctrl || !this.grounded || this.grab || this.tumble > 0 || this.hopCD > 0) return false;
    const p = this.pos, feet = this.groundY;
    let tx = this.target.x, tz = this.target.z, top = -99, hit: RAPIER.Collider | null = null;
    for (const [ox, oz] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) {
      const h = castDown(this.target.x + ox, this.target.z + oz, 12, grp(ALL, GR.STATIC | GR.PROP | GR.HANDLE), this.body);
      if (!h) continue;
      // a finger on something you can pick up means "grab it", not "climb it"
      const hp = propOf(h.col); if (hp && hp.def.grabbable !== false) continue;
      if (h.y - feet >= CFG.hopMin && h.y - feet <= CFG.hopMax && h.y > top) { top = h.y; tx = this.target.x + ox; tz = this.target.z + oz; hit = h.col; }
    }
    // magnets: a finger near a lever or pad means "hop on it", even if it slipped a little off
    if (top < -50 || !snapsHit(hit)) { const m = hopMagnet(this.target.x, this.target.z, feet); if (m) { tx = m.x; tz = m.z; top = m.top; hit = null; } }
    if (top < -50) return false;
    const snapped = hopSnap?.(hit, tx, tz);
    if (snapped) { tx = snapped.x; tz = snapped.z; const h = castDown(tx, tz, 12, grp(ALL, GR.STATIC | GR.PROP | GR.HANDLE), this.body); if (h) top = h.y; }
    const dist = Math.hypot(tx - p.x, tz - p.z);
    if (dist > CFG.hopReach || dist < 0.05) return false;
    this.doHop(tx, tz, top);
    return true;
  }
  doHop(tx: number, tz: number, top: number, extra = 0.9) {
    const p = this.pos, feet = this.groundY > -50 ? this.groundY : p.y - CH;
    const apex = top + extra - feet, vy = Math.sqrt(2 * CFG.g * Math.max(0.3, apex)), t1 = vy / CFG.g, t2 = Math.sqrt(2 * extra / CFG.g);
    const tt = t1 + t2;
    // straight up first, then over once the feet clear the top, so nobody scrapes up the side
    this.body.setLinvel({ x: (tx - p.x) / tt * 0.15, y: vy, z: (tz - p.z) / tt * 0.15 }, true);
    this.hop = { tx, tz, top };
    this.hopCD = tt + 0.25;
    sfx.hop(this.pitch);
  }

  step(dt: number) {
    if (this.rescuing) return;
    const p = this.pos, v = this.body.linvel();
    this.groundCheck();
    // perched on an edge where the ground rays miss (a corner, a rim): after a moment, count it as standing
    if (!this.grounded && Math.hypot(v.x, v.y, v.z) < 0.35) { this.hangT += dt; if (this.hangT > 0.45) { this.grounded = true; this.groundY = p.y - CH; } }
    else this.hangT = 0;
    this.hopCD = Math.max(0, this.hopCD - dt);
    if (!this.grounded || this.hopCD > 0.1) { this.airT += dt; this.minVy = Math.min(this.minVy, v.y); }
    else { if (this.airT > 0.12) this.land(-this.minVy); this.airT = 0; this.minVy = 0; }
    if (this.tumble > 0) { this.tumble -= dt; return; }
    if (this.hopCD > 0) {
      if (this.hop) {
        const feet = p.y - CH, h = this.hop;
        if (feet > h.top + 0.02) {
          const tl = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * CFG.g * (feet - h.top)))) / CFG.g;
          const k = 1 / Math.max(0.1, tl);
          this.body.setLinvel({ x: (h.tx - p.x) * k, y: v.y, z: (h.tz - p.z) * k }, true);
        }
        if (this.grounded && this.hopCD < 0.2) this.hop = null;
      }
      return;
    }
    if (this.tryHop()) return;

    let dx = 0, dz = 0;
    const load = this.grab ? this.grab.prop.weight / (CFG.strength * this.grab.prop.grabbers.size) : 0;
    const maxS = CFG.walk * (this.grab ? clamp(1.12 - load * 0.75, 0.17, 0.95) : 1);
    let dist = 0;
    if (this.ctrl) {
      const tx = this.target.x - p.x, tz = this.target.z - p.z; dist = Math.hypot(tx, tz);
      if (dist > 0.08) { const s = Math.min(maxS, dist * 7); dx = tx / dist * s; dz = tz / dist * s; }
    }
    if (this.grab) {
      // the load holds the cook back the further their hands get from it
      const ax = p.x - this.anchor.x, az = p.z - this.anchor.z, ad = Math.hypot(ax, az) || 1;
      const nx = ax / ad, nz = az / ad, away = dx * nx + dz * nz, over = this.stretch - CFG.leash;
      if (over > 0 && away > 0) { const k = Math.max(0, 1 - over / (CFG.leashHard - CFG.leash)); dx -= nx * away * (1 - k); dz -= nz * away * (1 - k); }
      if (this.stretch > CFG.leashHard) { dx -= nx * (this.stretch - CFG.leashHard) * 6; dz -= nz * (this.stretch - CFG.leashHard) * 6; }
      if (this.stretch > CFG.slip * (this.grab.prop.grabbers.size > 1 ? 1.6 : 1)) { this.letGo(true); return; }   // a team carry wobbles a lot before anyone loses their grip
    }
    // stuck against something low while trying to go somewhere: hop it automatically
    const sp = Math.hypot(v.x, v.z);
    // (a cook carrying something small on their own, like the butter, can still step up onto a slice of toast)
    const light = !this.grab || (this.grab.prop.grabbers.size === 1 && this.grab.prop.mass <= 2.5);
    // (but not onto the thing the finger is resting on to pick up: a cook used to climb onto the butter instead of grabbing it)
    const reaching = !this.grab && !!this.aimProp;
    if (this.ctrl && light && !reaching && dist > (this.grab ? 0.7 : 1.2) && sp < 0.4 && this.grounded) {
      this.stuckT += dt;
      if (this.stuckT > (this.grab ? 0.5 : 0.9)) {
        this.stuckT = 0;
        const fx = p.x + dx / (Math.hypot(dx, dz) || 1) * 0.9, fz = p.z + dz / (Math.hypot(dx, dz) || 1) * 0.9;
        const h = castDown(fx, fz, 12, grp(GR.COOK, GR.STATIC | GR.PROP | GR.HANDLE), this.body);
        if (h && h.y - this.groundY > 0.12 && h.y - this.groundY <= CFG.hopMax) { this.doHop(fx, fz, h.y, 0.7); return; }
      }
    } else this.stuckT = 0;
    this.slipT = Math.max(0, this.slipT - dt); this.yolkT = Math.max(0, this.yolkT - dt);
    // on spilled butter the feet barely grip: the cook skates
    const acc = (this.grounded ? CFG.accel * (this.slipT > 0 ? 0.18 : 1) : CFG.airAccel) * dt;
    let ex = dx - v.x, ez = dz - v.z; const el = Math.hypot(ex, ez);
    if (el > acc) { ex *= acc / el; ez *= acc / el; }
    this.body.applyImpulse({ x: ex * CFG.cookMass, y: 0, z: ez * CFG.cookMass }, true);
  }

  land(fall: number) {
    const p = this.pos;
    this.squash = Math.min(0.35, 0.1 + fall * 0.025);
    const wasFlung = this.flung;
    this.flung = false;
    if (fall > 10) { this.tumble = Math.max(this.tumble, 0.6); sfx.oof(this.pitch); puff(p.x, this.groundY + 0.1, p.z, { n: 6, color: 0xe9d3b0, size: 0.14, spread: 2, up: 1 }); }
    else sfx.land(this.pitch);
    emit('cook:land', { cook: this, fall, flung: wasFlung });
  }

  // ---------------------------------------------------------------- per-frame look
  render(dt: number, alpha: number, time: number) {
    const P = this.parts, cur = this.body.translation();
    if (!this.rescuing) {
      if (this.prev) P.root.position.set(
        this.prev.p.x + (cur.x - this.prev.p.x) * alpha, this.prev.p.y + (cur.y - this.prev.p.y) * alpha, this.prev.p.z + (cur.z - this.prev.p.z) * alpha);
      else P.root.position.set(cur.x, cur.y, cur.z);
    }
    const v = this.body.linvel(), sp = this.rescuing ? 0 : Math.hypot(v.x, v.z);
    let want = this.yaw;
    if (this.grab) { const e = this.grab.prop.body.translation(); want = Math.atan2(e.x - cur.x, e.z - cur.z); }
    else if (sp > 0.4) want = Math.atan2(v.x, v.z);
    this.yaw += wrapAngle(want - this.yaw) * damp(12, dt);
    P.root.rotation.y = this.yaw;
    const prevWalk = this.walk;
    this.walk += dt * sp * (this.grab ? 6 : 4.2);
    if (Math.floor(prevWalk / Math.PI) !== Math.floor(this.walk / Math.PI) && this.grounded && sp > 0.5) sfx.step(this.pitch);
    const sw = Math.sin(this.walk) * Math.min(1, sp / 2);
    P.legs[0].rotation.x = sw * 0.7; P.legs[1].rotation.x = -sw * 0.7;
    this.liftAnim += ((this.grab ? 1 : 0) - this.liftAnim) * damp(10, dt);
    const strain = this.grab ? clamp((this.stretch - 0.15) / 0.5, 0, 1) : 0;
    const shake = strain * Math.sin(time * 60) * 0.06;
    this.celebrate = Math.max(0, this.celebrate - dt);
    const cheer = this.celebrate > 0 ? 1 : 0;
    // short one-off poses: a throw (overarm swing), a catch (arms out, then hugged in), a slip (windmilling arms)
    this.throwT = Math.max(0, this.throwT - dt); this.catchT = Math.max(0, this.catchT - dt);
    const thr = this.throwT > 0 ? Math.sin((1 - this.throwT / 0.45) * Math.PI) : 0;
    const swingA = this.throwT > 0 ? (this.throwT > 0.3 ? -3.0 * (1 - (this.throwT - 0.3) / 0.15) : -3.0 + (0.3 - this.throwT) / 0.3 * 3.6) : 0;
    const cat = this.catchT > 0 ? Math.min(1, this.catchT / 0.15) : 0;
    this.flail += ((this.slipT > 0 && !this.grab ? 1 : 0) - this.flail) * damp(10, dt);
    const fl = this.flail, wm = time * 16;
    // idle fidgets: after standing still a while, look around, rock on the heels or adjust the hat
    const still = !this.grab && sp < 0.3 && this.grounded && this.tumble <= 0 && !cheer && this.slipT <= 0;
    this.idleT = still ? this.idleT + dt : 0;
    if (this.fidget > 0) this.fidget = Math.max(0, this.fidget - dt);
    else if (this.idleT > 2.5 && Math.random() < dt * 0.35) { this.fidget = 1.4; this.fidgetKind = (Math.random() * 3) | 0; }
    if (!still) this.fidget = 0;
    const fg = this.fidget > 0 ? Math.sin((1 - this.fidget / 1.4) * Math.PI) : 0;
    const breathe = still ? Math.sin(time * 2.2 + this.i * 2) * 0.012 : 0;
    const a0 = -this.liftAnim * 2.5 + sw * 0.5 * (1 - this.liftAnim) + shake - cheer * (2.8 + Math.sin(time * 18) * 0.3);
    const a1 = -this.liftAnim * 2.5 - sw * 0.5 * (1 - this.liftAnim) - shake - cheer * (2.8 - Math.sin(time * 18) * 0.3);
    const hatFix = this.fidgetKind === 2 ? fg : 0;
    P.arms[0].rotation.x = a0 * (1 - fl) + Math.sin(wm) * 2.6 * fl - cat * 1.6 - hatFix * 2.9;
    P.arms[1].rotation.x = (a1 + swingA * (this.grab ? 0 : 1)) * (1 - fl) + Math.sin(wm + Math.PI) * 2.6 * fl - cat * 1.6;
    P.arms[0].rotation.z = -this.liftAnim * 0.25 - cheer * 0.4 - fl * 0.9 - cat * 0.7 + cat * cat * 0.5;
    P.arms[1].rotation.z = this.liftAnim * 0.25 + cheer * 0.4 + fl * 0.9 + cat * 0.7 - cat * cat * 0.5;
    const bob = Math.abs(Math.sin(this.walk)) * 0.06 * Math.min(1, sp / 2) + cheer * Math.abs(Math.sin(time * 9)) * 0.25 + breathe;
    P.tilt.position.y = -CH + bob;
    const tum = this.tumble > 0 && !this.flung ? Math.sin(Math.min(1, (0.9 - this.tumble) / 0.25) * Math.PI / 2) * (this.tumble < 0.2 ? this.tumble / 0.2 : 1) : 0;
    // lean into a run, back on the heels when rocking, forward into a throw
    const lean = Math.min(1, sp / CFG.walk) * 0.12 * (this.grab ? 0 : 1);
    P.tilt.rotation.x = -tum * 1.4 - strain * 0.25 + lean + thr * 0.35 - (this.fidgetKind === 1 ? fg * 0.18 : 0) + Math.sin(wm * 0.5) * 0.25 * fl;
    P.tilt.rotation.z = Math.sin(wm * 0.7) * 0.3 * fl + (this.fidgetKind === 0 ? Math.sin(time * 5) * 0.06 * fg : 0);
    // the head (whole upper body) glances left and right while looking around
    P.root.rotation.y = this.yaw + (this.fidgetKind === 0 ? Math.sin((1 - this.fidget / 1.4) * Math.PI * 2) * 0.7 * fg : 0);
    if (this.flung) { this.spin += dt * 14; P.tilt.rotation.x = this.spin; } else this.spin = 0;
    // the tall hat lags behind changes in speed, on a little spring
    const acc = (sp - this.lastSp) / Math.max(dt, 1e-3); this.lastSp = sp;
    this.hatV += (-this.hatA * 120 - this.hatV * 9 - clamp(acc, -40, 40) * 0.25) * dt; this.hatA += this.hatV * dt;
    this.hatA = clamp(this.hatA, -0.35, 0.35);
    P.hat.rotation.x = this.hatA + (this.fidgetKind === 2 ? fg * 0.25 : 0);
    this.squash = Math.max(0, this.squash - dt * 2);
    const sq = strain * 0.08 + this.squash * (this.airT > 0 ? -0.5 : 1);
    P.tilt.scale.set(1 + sq, 1 - sq, 1 + sq);
    // face: blink, gasp when straining or flying, grin when celebrating
    this.blinkT -= dt;
    const blink = this.blinkT < 0;
    if (this.blinkT < -0.12) this.blinkT = 2 + Math.random() * 3;
    for (const e of P.eyes) e.scale.y = blink || this.tumble > 0.3 ? 0.3 : 1;
    const open = strain > 0.5 || this.flung || this.airT > 0.2 || cheer > 0;
    P.mouthOpen.visible = open; P.mouthClosed.visible = !open;
    // sweat when hauling something too heavy alone
    this.strainT -= dt;
    if (this.grab && strain > 0.4 && this.grab.prop.grabbers.size === 1 && this.strainT <= 0) {
      this.strainT = 0.35;
      puff(cur.x, cur.y + 0.9, cur.z, { n: 2, color: 0x9fd7ff, size: 0.07, spread: 0.8, up: 2.2, life: 0.5, grav: -10 });
      if (Math.random() < 0.35) sfx.strain(this.pitch);
    }
    this.ring.visible = !this.rescuing;
    this.ring.position.set(P.root.position.x, (this.groundY > -50 ? this.groundY : 0) + 0.03, P.root.position.z);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = this.ctrl ? 0.95 : 0.45;
    this.ring.scale.setScalar(this.ctrl ? 1.1 + Math.sin(time * 8) * 0.04 : 1);
    // which animation the cook is showing (for the QA hook: a log of changes)
    const st = this.rescuing ? 'rescued' : this.flung ? 'flung' : this.tumble > 0 ? 'tumble' : (this.hop || this.airT > 0.15) ? 'hop'
      : this.slipT > 0 ? 'slip' : cheer ? 'celebrate' : this.catchT > 0 ? 'catch' : this.grab ? (this.grab.prop.grabbers.size > 1 ? 'team-carry' : strain > 0.4 ? 'strain' : 'carry')
      : this.throwT > 0 ? 'throw' : sp > 0.5 ? 'walk' : this.fidget > 0 ? 'fidget' : 'idle';
    if (st !== this.anim) { this.anim = st; this.animLog.push({ t: +(time).toFixed(2), state: st }); if (this.animLog.length > 200) this.animLog.shift(); }
  }
}

/** world can register a function to centre hops on narrow things (spoon handle, bell) */
type Snap = (col: RAPIER.Collider | null, x: number, z: number) => { x: number; z: number } | null;
const snaps: Snap[] = [];
type Magnet = (x: number, z: number, feet: number) => { x: number; z: number; top: number } | null;
const magnets: Magnet[] = [];
export const addHopMagnet = (f: Magnet) => { magnets.push(f); };
export const hopMagnet = (x: number, z: number, feet: number) => { for (const f of magnets) { const r = f(x, z, feet); if (r) return r; } return null; };
const snapsHit = (col: RAPIER.Collider | null) => !!col && snaps.some(f => f(col, 0, 0));
/** stations register where a hop onto them should land (the middle of a handle, the top of a lever) */
export const setHopSnap = (f: Snap) => { snaps.push(f); };
const hopSnap = (col: RAPIER.Collider | null, x: number, z: number) => { for (const f of snaps) { const r = f(col, x, z); if (r) return r; } return null; };
export const cooks: Cook[] = [];
