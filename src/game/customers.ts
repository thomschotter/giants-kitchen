import * as THREE from 'three';
import { scene } from '../render/renderer';
import { addSlot, Item, Slot, SLOT_Y, type Kind } from './items';
import { FRONT, SERVE_Z, QUEUE_X, WINDOW, LANE_X, DINING, ROOM } from './layout';
import { buildFolk, buildCart, RACES, type Race } from './folk';
import { drawIcon } from './icons';
import { puff } from '../fx/particles';
import { sfx } from '../audio/sfx';
import { emit } from '../core/events';
import { damp } from '../core/math';

// Walk-in customers queue at the front counter (three spots); carts roll up to the drive-thru window one at a time.
// Each shows a picture bubble of what they want and a patience ring. Cozy rush (Tom's choice): patience only decides
// the tip. Nobody ever walks out, and the shift can't be lost.

export const PRICE: Record<string, number> = { burger: 5, fries: 3, potion: 4 };
export type Where = 'counter' | 'drive';

export class Customer {
  race: Race; where: Where; spot: number; order: Kind[]; got: Kind[] = []; quality: number[] = [];
  obj: THREE.Group; cart: THREE.Group | null = null;
  state: 'arriving' | 'waiting' | 'leaving' | 'gone' = 'arriving';
  patience: number; wait = 0; path: THREE.Vector3[] = []; walkT = 0;
  bubble: THREE.Sprite; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; redrawT = 0;
  slot: Slot; happyT = 0; id: number; coins = 0; mood: 'happy' | 'ok' | 'grumpy' = 'happy';
  constructor(id: number, race: Race, where: Where, spot: number, order: Kind[]) {
    this.id = id; this.race = race; this.where = where; this.spot = spot; this.order = order;
    this.patience = 50 + order.length * 20 + (where === 'drive' ? 10 : 0);
    this.obj = buildFolk(race); scene.add(this.obj);
    this.canvas = document.createElement('canvas'); this.canvas.width = 104 + order.length * 56; this.canvas.height = 112;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true }));
    this.bubble.scale.set(1.93 * this.canvas.width / 112, 1.93, 1); this.bubble.renderOrder = 10; this.bubble.visible = false;
    scene.add(this.bubble);
    this.slot = where === 'counter' ? counterSlots[spot] : windowSlot;
    if (where === 'counter') {
      const z = SERVE_Z[spot];
      this.obj.position.set(DINING.x0 + 0.8, 0, ROOM.z1 - 1.4);
      this.path = [new THREE.Vector3(-14.4, 0, ROOM.z1 - 1.6), new THREE.Vector3(-13.9, 0, z + 0.9), new THREE.Vector3(QUEUE_X, 0, z)];
    } else {
      this.cart = buildCart(); scene.add(this.cart);
      this.cart.position.set(LANE_X, 0, 12);
      this.cart.add(this.obj); this.obj.position.set(0, 0.35, 0.3); this.obj.rotation.y = -Math.PI / 2;
      this.path = [new THREE.Vector3(LANE_X, 0, WINDOW.z + 0.4)];
    }
    this.draw();
  }
  get need(): Kind[] { const left = [...this.order]; for (const g of this.got) left.splice(left.indexOf(g), 1); return left; }
  wants(k: Kind) { return this.state === 'waiting' && this.need.includes(k); }

  receive(it: Item) {
    this.got.push(it.kind); this.quality.push(it.q);
    sfx.chomp();
    puff(it.obj.position.x, it.obj.position.y + 0.4, it.obj.position.z, { n: 8, color: 0xffe27a, size: 0.1, up: 2 });
    it.remove();
    this.happyT = 0.6;
    emit('customer:got', { c: this, kind: it.kind });
    if (!this.need.length) this.done();
    this.draw();
  }
  done() {
    const k = this.wait / this.patience;
    this.mood = k < 0.5 ? 'happy' : k < 0.85 ? 'ok' : 'grumpy';
    const q = this.quality.reduce((a, b) => a + b, 0) / this.quality.length;
    const tip = (this.mood === 'happy' ? 3 : this.mood === 'ok' ? 1 : 0) + Math.round(q * 2);
    const price = this.order.reduce((a, o) => a + PRICE[o], 0);
    this.coins = price + tip;
    shift.coins += price; shift.tips += tip; shift.served++; shift.moods[this.mood]++;
    if (this.mood === 'happy' && (!shift.best || this.wait < shift.best.wait)) shift.best = { race: this.race, wait: this.wait, where: this.where };
    sfx.fanfare();
    coinBurst(this.obj.getWorldPosition(new THREE.Vector3()), this.coins);
    this.state = 'leaving'; this.walkT = 0;
    if (this.where === 'counter') {
      const z = SERVE_Z[this.spot];
      this.path = [new THREE.Vector3(-13.9, 0, z + 1.1), new THREE.Vector3(-14.4, 0, ROOM.z1 - 1.6), new THREE.Vector3(DINING.x0 - 1.5, 0, ROOM.z1 - 1.4)];
    } else this.path = [new THREE.Vector3(LANE_X, 0, -12)];
    emit('customer:served', { c: this, coins: this.coins, tip, mood: this.mood });
    this.draw();
  }

  update(dt: number, time: number) {
    const mover = this.cart ?? this.obj, ud = this.obj.userData as { legs: THREE.Mesh[]; arms: THREE.Mesh[]; tilt: THREE.Group; height: number };
    let moving = false;
    if (this.path.length) {
      const t = this.path[0], p = mover.position, dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      const sp = this.cart ? 4.2 : 2.6;
      if (d < 0.08) { this.path.shift(); }
      else {
        moving = true;
        const s = Math.min(d, sp * dt); p.x += dx / d * s; p.z += dz / d * s;
        if (!this.cart) this.obj.rotation.y += (Math.atan2(dx, dz) - this.obj.rotation.y) * damp(10, dt);
      }
      if (!this.path.length) {
        if (this.state === 'arriving') { this.state = 'waiting'; if (!this.cart) this.obj.rotation.y = Math.PI / 2; sfx.ding(); emit('customer:arrived', { c: this }); }
        else if (this.state === 'leaving') { this.state = 'gone'; }
      }
    }
    this.walkT += dt * (moving ? 9 : 0);
    const sw = moving && !this.cart ? Math.sin(this.walkT) : 0;
    ud.legs[0].rotation.x = sw * 0.6; ud.legs[1].rotation.x = -sw * 0.6;
    this.happyT = Math.max(0, this.happyT - dt);
    const cheer = this.happyT > 0 || this.state === 'leaving';
    const fidget = this.state === 'waiting' ? Math.sin(time * 2 + this.id) : 0;
    ud.arms[0].rotation.x = cheer ? -2.6 + Math.sin(time * 16) * 0.3 : sw * 0.5;
    ud.arms[1].rotation.x = cheer ? -2.6 - Math.sin(time * 16) * 0.3 : -sw * 0.5 + (this.mood === 'grumpy' ? -0.6 : 0);
    ud.tilt.position.y = Math.abs(sw) * 0.05 + (cheer ? Math.abs(Math.sin(time * 10)) * 0.15 : 0);
    ud.tilt.rotation.z = fidget * 0.03;
    if (this.cart) {
      const u = this.cart.userData as { wheels: THREE.Mesh[]; liz: THREE.Object3D };
      for (const w of u.wheels) w.rotation.x -= (moving ? 4.2 : 0) * dt / 0.35;
      u.liz.position.y = moving ? Math.abs(Math.sin(time * 10)) * 0.06 : 0;
    }
    if (this.state === 'waiting') {
      this.wait += dt;
      const k = this.wait / this.patience, m = k < 0.5 ? 'happy' : k < 0.85 ? 'ok' : 'grumpy';
      if (m !== this.mood) { this.mood = m; this.redrawT = 0; if (m === 'grumpy') emit('customer:grumpy', { c: this }); }
    }
    const wp = this.obj.getWorldPosition(new THREE.Vector3());
    this.bubble.position.set(wp.x + (this.where === 'counter' ? 0.6 : -0.8), wp.y + ud.height + 1.0, wp.z);
    this.bubble.visible = this.state === 'waiting';
    this.redrawT -= dt;
    if (this.redrawT <= 0 && this.state === 'waiting') { this.redrawT = 0.5; this.draw(); }
  }

  draw() {
    const g = this.canvas.getContext('2d')!, W = this.canvas.width, H = this.canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fffaf0'; g.strokeStyle = '#3b2416'; g.lineWidth = 4;
    round(g, 4, 4, W - 8, H - 24, 22); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(W / 2 - 14, H - 22); g.lineTo(W / 2, H - 4); g.lineTo(W / 2 + 14, H - 22); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(W / 2 - 14, H - 21); g.lineTo(W / 2, H - 4); g.lineTo(W / 2 + 14, H - 21); g.stroke();
    // patience: a ring that empties, with a face
    const k = Math.min(1, this.wait / this.patience), cx = 46, cy = 46;
    const col = this.mood === 'happy' ? '#5cbf5a' : this.mood === 'ok' ? '#f0b43a' : '#e2553f';
    g.lineWidth = 8; g.strokeStyle = '#eadfca'; g.beginPath(); g.arc(cx, cy, 28, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); g.stroke();
    g.fillStyle = col; g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3b2416'; g.beginPath(); g.arc(cx - 6, cy - 4, 2.6, 0, 7); g.arc(cx + 6, cy - 4, 2.6, 0, 7); g.fill();
    g.strokeStyle = '#3b2416'; g.lineWidth = 2.6; g.beginPath();
    if (this.mood === 'happy') g.arc(cx, cy + 2, 7, 0.2, Math.PI - 0.2);
    else if (this.mood === 'ok') { g.moveTo(cx - 6, cy + 7); g.lineTo(cx + 6, cy + 7); }
    else g.arc(cx, cy + 12, 7, Math.PI + 0.3, -0.3);
    g.stroke();
    // what they want; delivered items get a tick
    const got = [...this.got];
    this.order.forEach((o, i) => {
      const x = 88 + i * 56, y = 18, done = got.includes(o);
      if (done) got.splice(got.indexOf(o), 1);
      g.globalAlpha = done ? 0.35 : 1; drawIcon(g, o, x, y, 52); g.globalAlpha = 1;
      if (done) { g.strokeStyle = '#3a9a46'; g.lineWidth = 7; g.beginPath(); g.moveTo(x + 10, y + 28); g.lineTo(x + 22, y + 40); g.lineTo(x + 44, y + 12); g.stroke(); }
    });
    this.tex.needsUpdate = true;
  }
  remove() { scene.remove(this.bubble); (this.cart ? scene.remove(this.cart) : scene.remove(this.obj)); this.tex.dispose(); }
}
function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ---------------------------------------------------------------- serving spots
export const customers: Customer[] = [];
const who = (s: Slot) => customers.find(c => c.slot === s && c.state === 'waiting');
const serveSlot = (id: string, x: number, z: number) => addSlot({ id, x, y: SLOT_Y, z, cap: 3,
  accepts: it => !!who(this_(id))?.wants(it.kind),
  onPlace: it => { const c = who(this_(id)); if (c) setTimeout(() => c.receive(it), 250); } });
const this_ = (id: string) => [...counterSlots, windowSlot].find(s => s.id === id)!;
export const counterSlots: Slot[] = [];
SERVE_Z.forEach((z, i) => counterSlots.push(serveSlot('counter' + i, FRONT.x, z)));
export const windowSlot = serveSlot('window', WINDOW.x, WINDOW.z);

// ---------------------------------------------------------------- the shift
export const SHIFT_LEN = 300;
export const shift = {
  t: 0, open: false, closed: false, done: false, coins: 0, tips: 0, served: 0, spawned: 0,
  moods: { happy: 0, ok: 0, grumpy: 0 }, best: null as null | { race: Race; wait: number; where: Where },
  nextCounter: 2, nextDrive: 30,
};
let nid = 1;
function makeOrder(): Kind[] {
  const n = shift.spawned < 2 ? 1 : shift.spawned < 5 ? 1 + (Math.random() < 0.5 ? 1 : 0) : 1 + Math.floor(Math.random() * 3);
  const pool: Kind[] = ['burger', 'fries', 'potion'];
  const o: Kind[] = [];
  for (let i = 0; i < n; i++) o.push(pool[Math.floor(Math.random() * pool.length)]);
  if (shift.spawned === 0) return ['fries'];
  if (shift.spawned === 1) return ['burger'];
  return o.sort();
}
export function spawn(where: Where, order?: Kind[], race?: Race) {
  const spot = where === 'counter' ? [0, 1, 2].find(i => !customers.some(c => c.where === 'counter' && c.spot === i && c.state !== 'gone')) : 0;
  if (spot === undefined) return null;
  if (where === 'drive' && customers.some(c => c.where === 'drive' && c.state !== 'gone')) return null;
  const c = new Customer(nid++, race ?? RACES[Math.floor(Math.random() * 3)], where, spot, order ?? makeOrder());
  customers.push(c); shift.spawned++;
  return c;
}
export function startShift() { shift.open = true; shift.t = 0; }
export function updateCustomers(dt: number, time: number) {
  if (shift.open && !shift.done) {
    shift.t += dt;
    if (shift.t < SHIFT_LEN) {
      shift.nextCounter -= dt; shift.nextDrive -= dt;
      const waiting = customers.filter(c => c.state !== 'gone').length;
      if (shift.nextCounter <= 0) { if (spawn('counter')) shift.nextCounter = 16 + Math.random() * 10 + waiting * 3; else shift.nextCounter = 3; }
      if (shift.nextDrive <= 0) { if (spawn('drive')) shift.nextDrive = 28 + Math.random() * 14; else shift.nextDrive = 4; }
    } else if (!shift.closed) { shift.closed = true; emit('shift:closing'); }
    // the shift ends once the doors are closed and everyone has been served
    if (shift.closed && !customers.some(c => c.state === 'arriving' || c.state === 'waiting')) { shift.done = true; emit('shift:done'); }
  }
  for (let i = customers.length - 1; i >= 0; i--) {
    const c = customers[i]; c.update(dt, time);
    if (c.state === 'gone') { c.remove(); customers.splice(i, 1); }
  }
  updateCoins(dt);
}

// ---------------------------------------------------------------- coins that hop out of a happy customer
const coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12), coinMat = new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.6, roughness: 0.3, emissive: 0x553300 });
const coins: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
function coinBurst(p: THREE.Vector3, n: number) {
  for (let i = 0; i < Math.min(12, n); i++) {
    const m = new THREE.Mesh(coinGeo, coinMat); m.position.set(p.x, p.y + 2, p.z); scene.add(m);
    const a = Math.random() * Math.PI * 2;
    coins.push({ m, v: new THREE.Vector3(Math.cos(a) * 1.5, 5 + Math.random() * 2, Math.sin(a) * 1.5), t: 0 });
    setTimeout(() => sfx.clink(), i * 60);
  }
}
function updateCoins(dt: number) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i]; c.t += dt; c.v.y -= 14 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += dt * 10;
    if (c.t > 0.9) { scene.remove(c.m); coins.splice(i, 1); }
  }
}
