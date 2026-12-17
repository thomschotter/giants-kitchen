import { cooks, Cook } from '../characters/cook';
import { launchTo, ALL, GR } from '../physics/world';
import { Prop } from './props';
import { attach } from './grab';
import { emit } from '../core/events';
import { sfx } from '../audio/sfx';
import { CFG } from '../config';

// Passing ingredients: flick your finger off the glass while holding something light and your cook throws it.
// Flick roughly toward your partner and it arcs to their hands; if their finger is down, they catch it.
export const tossLog: { t: number; by: number; prop: string; to: number | null; caught: boolean; dist: number }[] = [];
const flying: { p: Prop; to: Cook | null; t: number; entry: (typeof tossLog)[number] }[] = [];
const AIM = Math.cos(45 * Math.PI / 180);

export function tryToss(c: Cook, vx: number, vz: number) {
  const g = c.grab; if (!g) return false;
  const p = g.prop, speed = Math.hypot(vx, vz);
  if (speed < CFG.tossSpeed || p.grabbers.size > 1 || p.mass > CFG.tossMaxMass) return false;
  c.letGo();
  const dx = vx / speed, dz = vz / speed, t = p.body.translation();
  const partner = cooks.find(k => k !== c && !k.rescuing) ?? null;
  let to: Cook | null = null, tx: number, ty: number, tz: number, T: number;
  if (partner) {
    const px = partner.pos.x - t.x, pz = partner.pos.z - t.z, pd = Math.hypot(px, pz);
    if (pd > 1.5 && pd < 15 && (px * dx + pz * dz) / pd > AIM) to = partner;
  }
  if (to) {
    // into the partner's arms (just in front of them, at hand height)
    const px = to.pos.x - t.x, pz = to.pos.z - t.z, pd = Math.hypot(px, pz);
    tx = to.pos.x - px / pd * 0.7; tz = to.pos.z - pz / pd * 0.7; ty = to.pos.y + 0.9; T = 0.45 + pd * 0.035;
  } else {
    const dist = Math.max(2, Math.min(8, speed * 0.7));
    tx = t.x + dx * dist; tz = t.z + dz * dist; ty = 0.6; T = 0.4 + dist * 0.04;
  }
  launchTo(p.body, tx, ty, tz, T);
  p.body.setAngvel({ x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: (Math.random() - 0.5) * 3 }, true);
  p.noGrab = 0.25; p.safe = Math.max(p.safe, T + 0.5);
  // clear of the thrower's own hands for a moment
  p.setGroups(ALL & ~GR.COOK);
  setTimeout(() => { if (p.alive && !p.grabbers.size) p.setGroups(ALL); }, 250);
  const entry = { t: performance.now(), by: cooks.indexOf(c), prop: p.def.name, to: to ? cooks.indexOf(to) : null, caught: false, dist: Math.hypot(tx - t.x, tz - t.z) };
  tossLog.push(entry); if (tossLog.length > 40) tossLog.shift();
  flying.push({ p, to, t: T + 0.8, entry });
  c.throwT = 0.45;
  sfx.whoosh();
  sfx.toss();
  emit('toss', { by: c, prop: p, to });
  return true;
}

/** catching: a tossed thing reaching a partner whose finger is down lands in their hands */
export function stepToss(dt: number) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i]; f.t -= dt;
    const k = f.to;
    if (!f.p.alive || f.t <= 0 || f.p.grabbers.size) { flying.splice(i, 1); continue; }
    if (!k || !k.ctrl || k.grab || k.rescuing || k.tumble > 0) continue;
    const t = f.p.body.translation(), c = k.pos;
    if (Math.hypot(t.x - c.x, t.z - c.z) < 1.7 && t.y < c.y + 2.2 && f.p.noGrab <= 0) {
      // into the catcher's hands: caught up to 1.7 away, it used to be grabbed out there and could be yanked straight
      // back out of their grip by the spring (QA 0.3: "caught: true", yet the catcher ended up holding nothing)
      const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz) || 1;
      f.p.body.setTranslation({ x: c.x + dx / d * 0.6, y: c.y + 0.73 * CFG.cookScale, z: c.z + dz / d * 0.6 }, true);
      f.p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); f.p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      attach(k, f.p);
      if ((k.grab as { prop: unknown } | null)?.prop !== f.p) continue;   // (attach can find no hold: then it isn't a catch)
      f.entry.caught = true;
      flying.splice(i, 1);
      k.catchT = 0.5;
      sfx.hup(k.pitch);
      emit('catch', { by: k, prop: f.p });
    }
  }
}
