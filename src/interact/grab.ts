import * as THREE from 'three';
import { ALL, GR } from '../physics/world';
import { CFG } from '../config';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';
import { cooks, Cook, hopMagnet } from '../characters/cook';
import { props, Prop } from './props';

// Grabbing: a cook's hands pull a point on an object toward them with a limited-strength spring.
// One cook can lift light things; heavy things need both cooks' strength added together.
const q = new THREE.Quaternion(), tmp = new THREE.Vector3(), hand = new THREE.Vector3(), aw = new THREE.Vector3();

function worldPoint(p: Prop, local: THREE.Vector3, out: THREE.Vector3) {
  const r = p.body.rotation(), t = p.body.translation();
  q.set(r.x, r.y, r.z, r.w);
  return out.copy(local).applyQuaternion(q).add(t as any);
}

/** the grabbable object under/near a cook's finger, if any */
export function targetedProp(c: Cook): Prop | null {
  let best: Prop | null = null, bd = CFG.grabReach;
  for (const p of props) {
    if (!p.alive || p.def.grabbable === false || p.noGrab > 0) continue;
    for (const col of p.cols) {
      const pr = col.projectPoint({ x: c.target.x, y: c.target.y, z: c.target.z }, true);
      if (!pr) continue;
      let d = pr.isInside ? 0 : Math.hypot(pr.point.x - c.target.x, pr.point.z - c.target.z);
      // with a slice and the loaf both under the finger, the slice wins (the loaf only slides on its rail anyway)
      if (p.def.data?.slice) d -= 0.3; else if (p.def.rail) d += 0.3;
      // a sugar cube that has ended up on something (the butter, a slice) doesn't steal the grab from it (QA 0.3)
      else if (p.def.name === 'sugar' && p.body.translation().y > 0.6) d += 0.35;
      // ties (finger inside two things at once) go to the one whose middle is nearer the finger
      const ct = p.body.translation(); d += 0.08 * Math.hypot(ct.x - c.target.x, ct.z - c.target.z);
      if (d < bd) { bd = d; best = p; }
    }
  }
  return best;
}

export function tryGrab(c: Cook, dt: number) {
  // how fast the finger is moving: a finger sweeping past something on the way somewhere should not pick it up
  // measured from the finger's own motion on the glass, so a still finger counts as still while the camera glides
  const sp = c.fingerMove / dt; c.fingerMove = 0; c.lastAim.copy(c.target);
  c.aimSpeed += (Math.min(sp, 30) - c.aimSpeed) * Math.min(1, dt * 12);
  if (c.grab || !c.ctrl || c.tumble > 0 || !c.grounded || c.hopCD > 0 || c.rescuing) { c.aimT = 0; if (c.grab || !c.ctrl) c.aimProp = null; return; }
  // a finger on a lever or pad means "hop on it": never pick up the strawberry lying next to it instead
  if (hopMagnet(c.target.x, c.target.z, c.groundY)) { c.aimT = 0; c.aimProp = null; return; }
  const p = targetedProp(c);
  if (p !== c.aimProp) { c.aimProp = p; c.aimT = 0; }
  if (!p) return;
  c.aimT += dt;
  // grab once the finger has settled on the object (slow, or resting there a moment)
  if (c.aimT < 0.2 || !(c.aimSpeed < CFG.grabAimSpeed || (c.aimT > CFG.grabDwell && c.aimSpeed < CFG.grabAimSpeed * 1.3))) return;
  const v = p.body.linvel();
  if (Math.hypot(v.x, v.y, v.z) > 5) return;
  let touching = false;
  for (const col of p.cols) if (c.collider.contactCollider(col, 0.45)) { touching = true; break; }
  if (!touching) return;
  attach(c, p);
}

/** take hold of p: at one of its grab points (handles) if it has them, otherwise the point nearest the cook's hands */
export function attach(c: Cook, p: Prop) {
  const ct = c.pos, et = p.body.translation();
  let best: { x: number; y: number; z: number } | null = null, bd = 1e9;
  const r = p.body.rotation(); q.set(r.x, r.y, r.z, r.w);
  if (p.def.grabPoints?.length) {
    const taken = [...p.grabbers].map(g => g.grab?.local);
    for (const gp of p.def.grabPoints) {
      if (taken.some(t => t && t.distanceToSquared(tmpV.set(gp[0], gp[1], gp[2])) < 0.01)) continue;
      const w = tmpW.set(gp[0], gp[1], gp[2]).applyQuaternion(q).add(et as any);
      const d = Math.hypot(w.x - ct.x, w.z - ct.z);
      if (d < bd && d < 2.0) { bd = d; best = { x: w.x, y: w.y, z: w.z }; }
    }
  }
  if (!best) {
    // anchor: the point of the object nearest the cook's hands
    const handY = Math.min(ct.y + 0.25, et.y + 0.6);
    for (const col of p.cols) {
      const pr = col.projectPoint({ x: ct.x, y: Math.max(handY, et.y), z: ct.z }, false);
      if (!pr) continue;
      const d = Math.hypot(pr.point.x - ct.x, pr.point.z - ct.z);
      if (d < bd) { bd = d; best = pr.point; }
    }
  }
  // nothing found (a collider not yet moved to a body that was just teleported, e.g. a caught pass): hold it by its middle
  if (!best) best = { x: et.x, y: et.y, z: et.z };
  q.set(-r.x, -r.y, -r.z, r.w);
  const local = new THREE.Vector3(best.x - et.x, best.y - et.y, best.z - et.z).applyQuaternion(q);
  c.grab = { prop: p, local, reach: Math.min(0.95, Math.max(0.5, Math.hypot(best.x - ct.x, best.z - ct.z))) };
  p.grabbers.add(c);
  p.setGroups(ALL & ~GR.COOK);
  sfx.grab(c.pitch);
  emit('cook:grab', { cook: c, prop: p });
  if (p.grabbers.size === 2) { setTimeout(() => cooks.forEach(k => sfx.hup(k.pitch)), 60); emit('team:carry', p); }
}
const tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3();

export function grabForces(dt: number) {
  for (const p of props) {
    if (!p.alive) continue;
    const n = p.grabbers.size;
    if (!n) { p.body.setAngularDamping(p.def.angularDamping ?? 0.5); continue; }
    const ep = p.body.translation(), ev = p.body.linvel(), ew = p.body.angvel();
    p.body.setAngularDamping(n === 2 ? 3.2 : 1.4);
    for (const c of p.grabbers) {
      const g = c.grab!;
      const ct = c.pos, cvl = c.body.linvel();
      worldPoint(p, g.local, aw);
      let dx = aw.x - ct.x, dz = aw.z - ct.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      hand.set(ct.x + dx * g.reach, ct.y + 0.73 * CFG.cookScale, ct.z + dz * g.reach);
      // butter rides up over a slice of toast so dragging it across spreads it instead of shoving the toast away
      if (p.def.name === 'butter') for (const s of props) {
        if (!s.alive || !s.def.data?.slice || s.grabbers.size) continue;
        const st = s.body.translation();
        if (Math.hypot(st.x - hand.x, st.z - hand.z) < 3.4) hand.y = Math.max(hand.y, st.y + 0.95);
      }
      const rx = aw.x - ep.x, ry = aw.y - ep.y, rz = aw.z - ep.z;
      const vax = ev.x + (ew.y * rz - ew.z * ry) - cvl.x, vay = ev.y + (ew.z * rx - ew.x * rz), vaz = ev.z + (ew.x * ry - ew.y * rx) - cvl.z;
      // spring sized to the object, capped by the cook's strength
      const m = Math.min(p.mass, 10);
      let fx = m * (CFG.springK * (hand.x - aw.x) - CFG.springC * vax);
      let fy = m * (CFG.springK * (hand.y - aw.y) - CFG.springC * vay);
      let fz = m * (CFG.springK * (hand.z - aw.z) - CFG.springC * vaz);
      const fv = CFG.strength, fh = CFG.strength * CFG.sideStrength, hl = Math.hypot(fx, fz);
      fy = Math.max(-fv, Math.min(fv, fy));
      if (hl > fh) { fx *= fh / hl; fz *= fh / hl; }
      p.body.applyImpulseAtPoint({ x: fx * dt, y: fy * dt, z: fz * dt }, { x: aw.x, y: aw.y, z: aw.z }, true);
      c.stretch = hand.distanceTo(aw);
      c.anchor.copy(aw);
    }
  }
}
export { worldPoint };
void tmp;
