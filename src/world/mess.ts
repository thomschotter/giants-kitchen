import * as THREE from 'three';
import { scene } from '../render/renderer';
import { cooks } from '../characters/cook';
import { props, type Prop } from '../interact/props';
import { on, emit } from '../core/events';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';

// The mess system (brief section 15): everything that goes splat is remembered. Some of it does something funny:
// egg on the table gives cooks yolky feet that leave footprints, butter smeared on the table is slippery.
// Cleaning is optional: push or carry the sponge over a mess and it fades. The end-of-meal summary gives a
// humorous mess rating; it never costs anything.
export type MessKind = 'egg' | 'butter' | 'crumbs' | 'fruit' | 'salt' | 'burnt' | 'dropped' | 'footprints';
interface Mess { id: number; kind: MessKind; x: number; z: number; r: number; amount: number; mesh?: THREE.Mesh; t: number; }
const live: Mess[] = [];
let nextId = 1;
/** totals for this meal (cleaned messes still count: the rating is about how lively the cooking was) */
export const messStats = { made: {} as Record<string, number>, cleaned: 0, slips: 0, footprints: 0 };
const WEIGHT: Record<MessKind, number> = { egg: 3, butter: 2, crumbs: 1, fruit: 2, salt: 1, burnt: 2, dropped: 1, footprints: 0 };

const smearMat = new THREE.MeshStandardMaterial({ color: 0xffe9a0, roughness: 0.15, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
const saltMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
const printMat = new THREE.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.4, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
const blob = new THREE.CircleGeometry(1, 14); blob.rotateX(-Math.PI / 2);
const foot = new THREE.CircleGeometry(0.14, 8); foot.rotateX(-Math.PI / 2); foot.scale(1, 1, 1.6);
const TABLE_Y = 0.01;

export function addMess(kind: MessKind, x: number, z: number, opts: { r?: number; mesh?: THREE.Mesh; color?: number } = {}) {
  messStats.made[kind] = (messStats.made[kind] ?? 0) + 1;
  if (kind === 'dropped' || kind === 'burnt') { emit('mess', { kind }); return null; }
  let mesh = opts.mesh;
  const r = opts.r ?? (kind === 'butter' ? 0.55 : kind === 'salt' ? 0.9 : 1.2);
  if (!mesh && (kind === 'butter' || kind === 'salt')) {
    mesh = new THREE.Mesh(blob, (kind === 'butter' ? smearMat : saltMat).clone());
    if (opts.color !== undefined) (mesh.material as THREE.MeshStandardMaterial).color.setHex(opts.color);
    mesh.scale.set(r, 1, r * (0.7 + Math.random() * 0.5)); mesh.rotation.y = Math.random() * 6;
    mesh.position.set(x, TABLE_Y + 0.01, z); mesh.renderOrder = 1; scene.add(mesh);
  }
  const m: Mess = { id: nextId++, kind, x, z, r, amount: 1, mesh, t: 0 };
  live.push(m);
  // keep the table readable: the oldest of a kind quietly goes once there are too many
  const same = live.filter(o => o.kind === kind);
  if (same.length > (kind === 'footprints' ? 40 : 8)) removeMess(same[0]);
  emit('mess', { kind });
  return m;
}
function removeMess(m: Mess) {
  const i = live.indexOf(m); if (i >= 0) live.splice(i, 1);
  if (m.mesh) { scene.remove(m.mesh); (m.mesh.material as THREE.Material).dispose(); }
}

/** a humorous rating for the summary card: never a penalty */
export function messRating() {
  let score = 0;
  for (const [k, n] of Object.entries(messStats.made)) score += (WEIGHT[k as MessKind] ?? 1) * n;
  const label = score <= 2 ? 'Suspiciously Spotless' : score <= 6 ? 'Lived-in' : score <= 12 ? 'Artistic' : score <= 20 ? 'Gloriously Messy' : 'A Kitchen Legend';
  return { score, label, cleaned: messStats.cleaned };
}
export function resetMessStats() { messStats.made = {}; messStats.cleaned = 0; messStats.slips = 0; messStats.footprints = 0; }

const q = new THREE.Quaternion(), up = new THREE.Vector3();
const lastPrint = cooks.map(() => new THREE.Vector3(1e9, 0, 0));
let sponge: (typeof props)[number] | null = null;
/** start a shaker toppling toward (dx, dz) */
function tip(p: Prop, dx: number, dz: number) {
  const w = p.body.angvel();
  if (Math.hypot(w.x, w.z) > 1) return;
  p.body.setAngvel({ x: dz * 2.6, y: 0, z: -dx * 2.6 }, true);
  sfx.tap?.();
  emit('shaker:tipped', { prop: p });
}
export function stepMess(dt: number) {
  for (const m of live) m.t += dt;
  // cooks walking through messes
  cooks.forEach((c, i) => {
    if (!c.grounded || c.groundY > 0.4 || c.rescuing) return;
    const p = c.pos;
    for (const m of live) {
      if (Math.hypot(p.x - m.x, p.z - m.z) > m.r * 0.9) continue;
      if (m.kind === 'egg') c.yolkT = 5;
      // only a cook on the move skates (one standing still, say waiting to catch a pass, keeps its footing)
      if (m.kind === 'butter') { const v = c.body.linvel(); if (Math.hypot(v.x, v.z) < 0.8) continue; if (c.slipT <= 0) { messStats.slips++; sfx.squeak(c.pitch); emit('cook:slip', c); } c.slipT = 0.7; }
    }
    // yolky feet leave footprints for a while
    if (c.yolkT > 0) {
      if (!lastPrint[i]) lastPrint[i] = new THREE.Vector3(1e9, 0, 0);
      if (lastPrint[i].distanceTo(p) > 0.6) {
        const v = c.body.linvel(), a = Math.atan2(v.x, v.z), side = (Math.floor(messStats.footprints) % 2 ? 1 : -1) * 0.13;
        const fm = new THREE.Mesh(foot, printMat.clone());
        fm.position.set(p.x + Math.cos(a) * side, TABLE_Y + 0.012, p.z - Math.sin(a) * side); fm.rotation.y = a; scene.add(fm);
        (fm.material as THREE.MeshStandardMaterial).opacity = 0.8 * Math.min(1, c.yolkT / 2);
        addMess('footprints', fm.position.x, fm.position.z, { r: 0.2, mesh: fm });
        messStats.footprints++;
        lastPrint[i].copy(p);
      }
    }
  });
  // footprints dry up and fade by themselves; the rest stays until the sponge comes by
  for (let i = live.length - 1; i >= 0; i--) {
    const m = live[i];
    if (m.kind === 'footprints' && m.t > 14) { m.amount -= dt / 3; fade(m); if (m.amount <= 0) removeMess(m); }
  }
  // a toppled shaker spills a little heap every so often
  for (const p of props) {
    if (!p.alive || !p.def.data?.shaker) continue;
    const r = p.body.rotation(); q.set(r.x, r.y, r.z, r.w); up.set(0, 1, 0).applyQuaternion(q);
    const d = p.def.data;
    if (up.y > 0.7) {   // (leaning against something counts as tipped too)
      d.spillT = 0.6; d.spills = 0; d.lyingT = 0;
      // it is tall and top-heavy for a tiny cook: bump into it at a run, or drag it, and over it goes
      {
        const t = p.body.translation();
        for (const c of cooks) {
          if (c.rescuing) continue;
          const v = c.body.linvel(), dx = t.x - c.pos.x, dz = t.z - c.pos.z, dd = Math.hypot(dx, dz) || 1;
          const toward = (v.x * dx + v.z * dz) / dd;
          const held = c.grab?.prop === p;
          if (held && d.grabFrom === undefined) d.grabFrom = { x: t.x, z: t.z };
          const dragged = held && Math.hypot(t.x - d.grabFrom.x, t.z - d.grabFrom.z) > 0.6;
          if (dragged) tip(p, -dx / dd, -dz / dd);                    // pulled over toward the cook
          else if (!held && dd < 2.0 && toward > 1.2) tip(p, dx / dd, dz / dd);   // knocked over by a running cook
        }
        if (!p.grabbers.size) d.grabFrom = undefined;
      }
      continue;
    }
    // lying down: a few little heaps, then the giant stands it back up
    d.lyingT = (d.lyingT ?? 0) + dt;
    if (d.lyingT > 12 && !p.grabbers.size) {
      // stood back up where it lives: the same body is moved (no remove-and-recreate, which QA suspected of a Rapier panic)
      const sp = p.def.spawn;
      p.body.setTranslation({ x: sp.x, y: sp.y + 0.05, z: sp.z }, true);
      p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      p.prev = null; d.lyingT = 0;
      puff(sp.x, 1, sp.z, { n: 8, color: 0xffffff, size: 0.15, spread: 1, up: 1, life: 0.6 });
      continue;
    }
    if ((d.spills ?? 0) >= 3) continue;
    d.spillT = (d.spillT ?? 0.6) - dt;
    if (d.spillT > 0) continue;
    d.spillT = 1.6; d.spills = (d.spills ?? 0) + 1;
    const t = p.body.translation(), sx = t.x + up.x * (d.top + 0.4), sz = t.z + up.z * (d.top + 0.4);
    if (live.some(m => m.kind === 'salt' && Math.hypot(m.x - sx, m.z - sz) < 0.6)) continue;
    addMess('salt', sx, sz, { r: 0.6 + Math.random() * 0.3, color: d.spill });
    sfx.spill();
    puff(sx, 0.4, sz, { n: 5, color: d.spill, size: 0.1, spread: 0.6, up: 0.8, life: 0.6 });
  }
  sponge ??= props.find(p => p.def.name === 'sponge') ?? null;
  if (sponge?.alive) {
    const v = sponge.body.linvel(), sp = Math.hypot(v.x, v.z), t = sponge.body.translation();
    if (sp > 0.4 && t.y < 1.2) {
      for (let i = live.length - 1; i >= 0; i--) {
        const m = live[i];
        if (Math.hypot(t.x - m.x, t.z - m.z) > m.r + 0.6) continue;
        m.amount -= dt * 1.6; fade(m);
        if (Math.random() < dt * 8) puff(t.x, 0.3, t.z, { n: 1, color: 0xdff6ff, size: 0.12, spread: 0.5, up: 0.6, life: 0.5 });
        if (m.amount <= 0) {
          removeMess(m);
          if (m.kind !== 'footprints') { messStats.cleaned++; sfx.squish(); emit('mess:cleaned', { kind: m.kind }); }
        }
      }
    }
  }
}
function fade(m: Mess) {
  if (!m.mesh) return;
  const mat = m.mesh.material as THREE.MeshStandardMaterial;
  mat.opacity = Math.max(0, Math.min(mat.opacity, 0.9 * m.amount));
}

export function initMess() {
  on('prop:break', ({ prop, where }: any) => {
    if (!where) return;
    if (prop?.def?.name === 'tomato' || prop?.def?.name === 'strawberry') addMess('fruit', where.x, where.z);
  });
  on('prop:lost', () => addMess('dropped', 0, 0));
  on('bread:sliced', () => addMess('crumbs', 9.5, -6.6, { r: 0.1 }));
  on('food:chopped', () => addMess('crumbs', 10.6, -6.6, { r: 0.1 }));
  on('toast:popped', ({ stage }: any) => { if (stage === 'burnt') addMess('burnt', 0, 0); });
  on('egg:flipped', ({ stage }: any) => { if (stage === 'burnt') addMess('burnt', 0, 0); });
}

/** for QA: what is on the table right now */
export function messState() {
  const count: Record<string, number> = {};
  for (const m of live) count[m.kind] = (count[m.kind] ?? 0) + 1;
  return { live: count, made: { ...messStats.made }, cleaned: messStats.cleaned, slips: messStats.slips, footprints: messStats.footprints, rating: messRating(),
    spots: live.filter(m => m.kind !== 'footprints').map(m => ({ kind: m.kind, x: +m.x.toFixed(2), z: +m.z.toFixed(2), amount: +m.amount.toFixed(2) })) };
}
