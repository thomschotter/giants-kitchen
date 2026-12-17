import * as THREE from 'three';
import { CFG } from './config';
import { initPhysics, world } from './physics/world';
import { renderer, trackFrame, quality, setResizeHook } from './render/renderer';
import { updateParticles, puff } from './fx/particles';
import { updateDebris } from './fx/debris';
import { sfx, audioState } from './audio/sfx';
import { on } from './core/events';
import { initOverlay } from './ui/overlay';
import { save, persist } from './save/storage';
import { buildRestaurant } from './game/build';
import { Chef, chefs } from './game/chef';
import { items, updateItems, slots, spawnItem } from './game/items';
import { updateStations, fryState, grillStation, fountainStation, workables } from './game/stations';
import { customers, updateCustomers, startShift, shift, spawn, SHIFT_LEN, PRICE } from './game/customers';
import { initView, renderAll, kitchenCam, split, shake, shakeLog, regions } from './game/view';
import { updateGames, games, gameLog, openGame } from './game/minigames';
import { initInput, updateFingers, onFirstTouch, toScreen, actionLog, fingerState, hintFor, lastRelease } from './game/input';
import { iconURL } from './game/icons';
import { ROOM } from './game/layout';

await initPhysics();

// ---------------------------------------------------------------- build
document.body.prepend(renderer.domElement);
buildRestaurant();
chefs.push(new Chef(0, { body: 0xd8483a, hat: 0xe8604c, mark: 'dot' }, 0xff6a4d, 1.0, -2, 4.2));
chefs.push(new Chef(1, { body: 0x3d6fd6, hat: 0x5487ea, mark: 'stripe' }, 0x4d9bff, 1.22, 2, -4.2));
const [RED, BLUE] = chefs;

function resize() { renderer.setSize(innerWidth, innerHeight); }
addEventListener('resize', resize);
setResizeHook(resize);
resize();
initView();
initInput(renderer.domElement);

// ---------------------------------------------------------------- events
on('customer:served', ({ mood }) => { for (const c of chefs) if (!c.busy) c.celebrate = mood === 'grumpy' ? 0 : 0.8; });
on('burger:made', () => shake(0.08));
on('catch', ({ by }) => { by.celebrate = 0.5; });
on('shift:done', () => showSummary());
on('shift:closing', () => { sfx.ding(); });

// ---------------------------------------------------------------- simulation
function step(dt: number) {
  for (const c of chefs) c.step(dt);
  world.step();
  // cooks bumping into each other bounce apart a little
  const a = RED.pos, b = BLUE.pos, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d < 0.95 && RED.bumpT <= 0) {
    RED.bumpT = 0.6; sfx.boing();
    puff((a.x + b.x) / 2, 1.2, (a.z + b.z) / 2, { n: 6, color: 0xfff2a8, size: 0.1, up: 1.5 });
  }
  RED.bumpT = Math.max(0, RED.bumpT - dt);
}

// ---------------------------------------------------------------- frame loop
let acc = 0, last = performance.now(), time = 0, started = false, skip = false, hudT = 0;
const fpsEl = /fps/.test(location.search + location.hash) ? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'fps' }) : null;
const hud = document.getElementById('hud')!, hudCoins = document.getElementById('hud-coins')!, hudSun = document.getElementById('hud-sun')!;
function frame(now: number) {
  requestAnimationFrame(frame);
  const rawMs = now - last;
  if (quality.cap30) { skip = !skip; if (skip) return; }
  const dt = Math.max(0, Math.min(0.1, rawMs / 1000)); last = now;
  trackFrame(rawMs, now);
  time += dt; acc += dt;
  updateFingers();
  let n = 0;
  while (acc >= CFG.dt && n < 4) { step(CFG.dt); acc -= CFG.dt; n++; }
  if (n === 4) acc = 0;
  const a = acc / CFG.dt;
  for (const c of chefs) { c.render(dt, a, time); c.showHint(hintFor(c), time); }
  updateItems(dt);
  updateStations(dt, time);
  if (started) updateCustomers(dt, time);
  updateGames(dt, time);
  updateDebris(dt);
  updateParticles(dt);
  const R = renderAll(dt);
  // the HUD sits on the dining-hall edge of the restaurant view
  hud.style.top = `${R.kitchen.y + R.kitchen.h / 2}px`;
  hud.style.opacity = R.kitchen.h > 120 ? '1' : '0';
  if ((hudT += dt) > 0.25) {
    hudT = 0;
    hudCoins.textContent = String(shift.coins + shift.tips);
    const k = Math.min(1, shift.t / SHIFT_LEN);
    hudSun.style.setProperty('--k', String(k));
    hudSun.title = shift.closed ? 'Closing time' : `${Math.ceil((SHIFT_LEN - shift.t) / 60)} min left`;
  }
  if (fpsEl) fpsEl.textContent = `${quality.fps.toFixed(0)} fps · ${quality.ratio.toFixed(2)}x${quality.cap30 ? ' · 30 cap' : ''}`;
}
requestAnimationFrame(frame);
initOverlay(() => { started = true; startShift(); });

// ---------------------------------------------------------------- end of shift
function showSummary() {
  const el = document.getElementById('summary')!;
  const total = shift.coins + shift.tips;
  save.progress.shifts++; save.progress.served += shift.served; save.progress.coins += total;
  const best = total > save.progress.bestShift; if (best) save.progress.bestShift = total;
  persist();
  const race = shift.best ? { elf: 'an elf', dwarf: 'a dwarf', orc: 'an orc' }[shift.best.race] : null;
  el.querySelector('.sum-body')!.innerHTML = `
    <h2>Closing time!</h2>
    <p class="sub">${shift.served} customer${shift.served === 1 ? '' : 's'} fed tonight</p>
    <div class="stats">
      <div class="stat"><b>${shift.coins}</b>for food</div>
      <div class="stat"><b>${shift.tips}</b>in tips</div>
      <div class="stat"><b>${shift.moods.happy}</b>beaming</div>
      <div class="stat"><b>${shift.moods.ok + shift.moods.grumpy}</b>a bit hungry</div>
    </div>
    ${race ? `<p class="mess">Happiest moment: ${race} at the ${shift.best!.where === 'drive' ? 'drive-thru' : 'counter'}, served in ${Math.round(shift.best!.wait)} seconds.</p>` : ''}
    ${best ? '<p class="mess"><b>Your best night yet!</b></p>' : ''}
    <button class="done" id="again">Open up again</button>`;
  el.classList.remove('gone');
  sfx.fanfare();
  document.getElementById('again')!.addEventListener('click', () => location.reload());
}

// ---------------------------------------------------------------- test hook (automated browser tests)
const info = (it: (typeof items)[number]) => ({ id: it.id, kind: it.kind, state: it.state, slot: it.slot?.id ?? null, holder: it.holder?.i ?? null, q: +it.q.toFixed(2), x: +it.obj.position.x.toFixed(2), z: +it.obj.position.z.toFixed(2) });
(window as any).__gk = {
  chefs, items, slots, customers, shift, games, world, quality, kitchenCam, split, PRICE,
  started: () => started,
  toScreen,
  regions,
  /** where everything is */
  state: () => ({
    t: +shift.t.toFixed(1), coins: shift.coins, tips: shift.tips, served: shift.served, done: shift.done,
    cooks: chefs.map(c => ({ i: c.i, x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2), held: c.held?.kind ?? null, busy: c.busy, ctrl: c.ctrl })),
    items: items.map(info),
    customers: customers.map(c => ({ id: c.id, race: c.race, where: c.where, spot: c.spot, state: c.state, order: c.order, need: c.need, wait: +c.wait.toFixed(1), mood: c.mood })),
    split: { red: +split.red.toFixed(2), blue: +split.blue.toFixed(2) },
    games: { red: games.red ? games.red.station.game : null, blue: games.blue ? games.blue.station.game : null },
    grill: grillStation.slot.items.map(i => i.kind), fountain: fountainStation.slot.items.map(i => i.kind), fryer: fryState(),
  }),
  fingers: fingerState,
  release: () => lastRelease,
  hints: () => chefs.map(c => c.hint.visible ? { x: +c.hint.position.x.toFixed(2), z: +c.hint.position.z.toFixed(2) } : null),
  actions: () => actionLog.slice(),
  gameLog: () => gameLog.slice(),
  /** test setup helpers */
  spawn, spawnItem, openGame: (i: number, id: string) => openGame(chefs[i], workables.find(w => w.id === id)!),
  setShiftTime: (t: number) => { shift.t = t; },
  perf: () => ({ fps: +quality.fps.toFixed(1), pixelRatio: quality.ratio, shadowSize: quality.shadowSize, cap30: quality.cap30,
    tier: quality.cap30 ? 'low (30 fps cap)' : quality.shadowSize < 2048 ? 'medium (smaller shadows)' : quality.ratio < quality.maxRatio ? 'high (reduced resolution)' : 'full' }),
  audio: audioState,
  shakes: () => shakeLog.slice(),
  anims: () => chefs.map(c => ({ now: c.anim, log: c.animLog.slice() })),
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, bodies: world.bodies.len() }),
  icon: iconURL, ROOM, THREE,
};
