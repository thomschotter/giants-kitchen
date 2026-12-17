import * as THREE from 'three';
import { CFG } from './config';
import { initPhysics, world, RAPIER } from './physics/world';
import { renderer, scene, trackFrame, quality, setResizeHook } from './render/renderer';
import { camera, frameCamera, resizeCamera, setFingersDown, shakeCamera, shakeLog } from './render/camera';
import { buildKitchen } from './world/kitchen';
import { buildGiant, updateGiant, rescue, giant, HEAD } from './world/giant';
import { buildBreakfast, stepBreakfast, postStepBreakfast, frameBreakfast, focusPoints, debugBreakfast, egg } from './world/breakfast';
import { Cook, cooks } from './characters/cook';
import { props } from './interact/props';
import { tryGrab, grabForces } from './interact/grab';
import { stepToss, tossLog } from './interact/toss';
import { buildLift, stepLift, liftState } from './stations/lift';
import { initMess, stepMess, messState } from './world/mess';
import { initReactions, reactionLog } from './world/reactions';
import { audioState } from './audio/sfx';
import { initHints, updateHints, hintState } from './ui/hints';
import { initInput, updateTargets, onFirstTouch, fingerCount } from './input/touch';
import { updateParticles, puff } from './fx/particles';
import { updateDebris, kickDebris, debris } from './fx/debris';
import { sfx } from './audio/sfx';
import { on } from './core/events';
import { initOverlay } from './ui/overlay';
import { save, persist } from './save/storage';
import { initPads, stepPads } from './stations/pad';
import { buildChopping, stepChopping, chopDebug } from './stations/chopping';
import { buildToaster, stepToaster, toasterDebug } from './stations/toaster';
import { buildPlate, PLATE, initPlateAssist } from './stations/plate';
import { freshSlices, slices, stepSpreading, coverage, spread, TOAST, makeSlice, setToast } from './stations/slices';
import { initRecipe, stepRecipe, showOrder, recipeDebug } from './recipes/recipe';

await initPhysics();

// ---------------------------------------------------------------- build the world
document.body.prepend(renderer.domElement);
initPads();
buildKitchen();
buildGiant();
buildPlate(); initPlateAssist(); initMess();
buildBreakfast();
buildChopping();
buildToaster();
buildLift();
initRecipe();
cooks.push(new Cook(0, { body: 0xd8483a, hat: 0xe8604c, mark: 'dot' }, 0xff6a4d, 1.0, { x: 2.2, z: 4.4 }));
cooks.push(new Cook(1, { body: 0x3d6fd6, hat: 0x5487ea, mark: 'stripe' }, 0x4d9bff, 1.22, { x: 2.2, z: -4.4 }));
const [RED, BLUE] = cooks;

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  resizeCamera(innerWidth, innerHeight);
}
addEventListener('resize', resize);
setResizeHook(resize);
resize();
initInput(renderer.domElement);
initHints();
initReactions();
setFingersDown(() => fingerCount() > 0);
onFirstTouch(() => setTimeout(() => giant.react('eager'), 300));

// ---------------------------------------------------------------- world events
on('table:thump', () => {
  shakeCamera(0.35);
  for (const c of cooks) if (c.grounded) c.body.applyImpulse({ x: 0, y: 4.5, z: 0 }, true);
  for (const p of props) if (p.alive) p.body.applyImpulse({ x: 0, y: Math.min(p.mass, 8) * 3, z: 0 }, true);
  kickDebris(0.04);
});
on('confetti', () => {
  const cols = [0xff6a4d, 0x4d9bff, 0xffd23a, 0x7cd36a, 0xff9ad5];
  for (let i = 0; i < 40; i++) puff(HEAD.x + 4.5, 3.5, (Math.random() - 0.5) * 8, { n: 1, color: cols[i % 5], size: 0.16, spread: 3, up: 5, life: 1.8, grav: -6, drag: 0.8 });
});
on('prop:break', ({ prop }) => { shakeCamera(0.18); if (prop === egg) { save.progress.eggsCracked++; persist(); } });
// small jolts for big moments only, so the camera never feels busy
on('cook:land', ({ fall }) => { if (fall > 12) shakeCamera(Math.min(0.25, fall * 0.012)); });
on('prop:impact', ({ prop, dv }) => { if (prop.mass >= 4 && dv > 7) shakeCamera(Math.min(0.2, prop.mass * dv * 0.003)); });

// ---------------------------------------------------------------- simulation
let bumpCD = 0;
function step(dt: number) {
  for (const c of cooks) { const t = c.body.translation(); c.prev = { p: new THREE.Vector3(t.x, t.y, t.z) }; }
  for (const p of props) if (p.alive) { const t = p.body.translation(), r = p.body.rotation(); p.prev = { p: new THREE.Vector3(t.x, t.y, t.z), q: new THREE.Quaternion(r.x, r.y, r.z, r.w) }; }
  stepBreakfast(dt);
  stepPads(dt);
  stepChopping(dt);
  stepToaster(dt);
  for (const c of cooks) {
    if (!c.rescuing && c.pos.y < CFG.fallY) rescue(c);
    c.step(dt);
  }
  for (const c of cooks) tryGrab(c, dt);
  grabForces(dt);
  stepToss(dt);
  stepLift(dt);
  stepMess(dt);
  sanitizeBodies();
  world.step();
  postStepBreakfast();
  stepSpreading(dt);
  for (const p of props) p.check(dt);
  // cooks running into each other bounce apart with a boing
  bumpCD -= dt;
  if (!RED.rescuing && !BLUE.rescuing && bumpCD <= 0) {
    const a = RED.pos, b = BLUE.pos, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < 0.66 * CFG.cookScale * 1.08 && Math.abs(a.y - b.y) < 1) {
      const va = RED.body.linvel(), vb = BLUE.body.linvel();
      if (((va.x - vb.x) * dx + (va.z - vb.z) * dz) / (d || 1) > 3.2) {
        bumpCD = 0.5;
        for (const [c, sg] of [[RED, -1], [BLUE, 1]] as [Cook, number][]) { if (c.grab) continue; c.body.applyImpulse({ x: sg * dx / d * 3.2, y: 4, z: sg * dz / d * 3.2 }, true); c.tumble = 0.45; }
        sfx.boing();
        puff((a.x + b.x) / 2, a.y + 0.6, (a.z + b.z) / 2, { n: 6, color: 0xfff2a8, size: 0.1, up: 1.5 });
      }
    }
  }
}

/** a NaN velocity or position poisons the physics engine for good; catch it first and put the body somewhere sane */
const fin = (v: { x: number; y: number; z: number }) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
function sanitizeBodies() {
  world.bodies.forEach(b => {
    if (!b.isDynamic()) return;
    const t = b.translation(), v = b.linvel(), w = b.angvel();
    if (fin(t) && fin(v) && fin(w)) return;
    console.warn('[gk] non-finite body state reset', (b.userData as any)?.prop?.def?.name ?? ((b.userData as any)?.cook ? 'cook' : 'debris'));
    b.setLinvel({ x: 0, y: 0, z: 0 }, false); b.setAngvel({ x: 0, y: 0, z: 0 }, false);
    if (!fin(t)) b.setTranslation({ x: 2, y: 3, z: 0 }, true);
  });
}
// last resort: if the physics engine ever stops answering, tidy up by reloading (progress and settings are kept)
let crashed = false;
function physicsCrashed(e: unknown) {
  if (crashed) return; crashed = true;
  console.error('[gk] physics crashed, reloading', e);
  const d = document.getElementById('load');
  if (d) { d.textContent = 'Tidying up the kitchen…'; d.style.display = ''; }
  setTimeout(() => location.reload(), 600);
}

// ---------------------------------------------------------------- frame loop
let acc = 0, last = performance.now(), time = 0, chantT = 0, chantI = 0, started = false, skip = false;
const focus: THREE.Vector3[] = [];
const fpsEl = /fps/.test(location.search + location.hash) ? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'fps' }) : null;
let fpsT = 0;
function frame(now: number) {
  if (crashed) return;
  requestAnimationFrame(frame);
  const rawMs = now - last;
  // steady 30 fps fallback: draw every other frame
  if (quality.cap30) { skip = !skip; if (skip) return; }
  const dt = Math.max(0, Math.min(0.1, rawMs / 1000)); last = now;
  trackFrame(rawMs, now);
  time += dt;
  acc += dt;
  let n = 0;
  updateTargets();
  try { while (acc >= CFG.dt && n < 4) { step(CFG.dt); acc -= CFG.dt; n++; } } catch (e) { physicsCrashed(e); return; }
  if (n === 4) acc = 0;
  const a = acc / CFG.dt;
  for (const p of props) {
    if (!p.alive) continue;
    const t = p.body.translation(), r = p.body.rotation();
    if (p.prev) { p.object.position.set(p.prev.p.x + (t.x - p.prev.p.x) * a, p.prev.p.y + (t.y - p.prev.p.y) * a, p.prev.p.z + (t.z - p.prev.p.z) * a); p.object.quaternion.copy(p.prev.q).slerp(new THREE.Quaternion(r.x, r.y, r.z, r.w), a); }
    else { p.object.position.set(t.x, t.y, t.z); p.object.quaternion.set(r.x, r.y, r.z, r.w); }
  }
  for (const c of cooks) c.render(dt, a, time);
  // marching chant while carrying something together
  chantT -= dt;
  for (const p of props) if (p.alive && p.grabbers.size === 2) {
    const v = p.body.linvel();
    if (Math.hypot(v.x, v.z) > 1 && chantT <= 0) { chantT = 0.32; chantI ^= 1; sfx.hup(cooks[chantI].pitch); }
  }
  frameBreakfast(dt);
  stepRecipe(dt);
  const look = cooks[Math.floor(time / 3) % 2].parts.root.position;
  updateGiant(dt, look);
  updateDebris(dt);
  updateParticles(dt);
  updateHints(dt, time);
  // camera: frame both cooks, anything they carry, and whatever is cooking
  focus.length = 0;
  if (started) {
    for (const c of cooks) focus.push(c.parts.root.position.clone());
    for (const p of props) if (p.alive && p.grabbers.size) focus.push(p.object.position.clone());
    focusPoints(focus);
    for (const s of freshSlices()) { const t = s.body.translation(); focus.push(new THREE.Vector3(t.x, 0, t.z)); }   // new slices and popped toast stay in view
  }
  frameCamera(focus, dt);
  renderer.render(scene, camera);
  if (fpsEl && (fpsT += dt) > 0.5) { fpsT = 0; fpsEl.textContent = `${quality.fps.toFixed(0)} fps · ${quality.ratio.toFixed(2)}x${quality.cap30 ? ' · 30 cap' : ''}`; }
}
frameCamera([], 0, true);
requestAnimationFrame(frame);
initOverlay(() => { started = true; showOrder(); });

// test hook (used by the automated browser tests)
(window as any).__gk = {
  cooks, props, egg: () => egg, giant, world, quality, debris, ...debugBreakfast, camera,
  started: () => { started = true; },
  toScreen(x: number, y: number, z: number) { const v = new THREE.Vector3(x, y, z).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; },
  recipe: recipeDebug, RAPIER, on,
  /** station states for the QA checks */
  stations: () => ({
    recipe: { ...recipeDebug.recipe.steps },
    chopping: { state: chopDebug.chop.state, slicesCut: chopDebug.chop.slices, loafLength: +chopDebug.chop.loafLength.toFixed(2), loafX: chopDebug.loaf?.alive ? +chopDebug.loaf.body.translation().x.toFixed(2) : null, bladeX: chopDebug.KX },
    toaster: { state: toasterDebug.toaster.state, t: +toasterDebug.toaster.t.toFixed(2), rounds: toasterDebug.toaster.rounds },
    slices: slices.filter(s => s.alive).map(s => { const t = s.body.translation(); return { toast: TOAST[(s.def.data as any).toast], butter: +coverage(s).toFixed(2), x: +t.x.toFixed(2), y: +t.y.toFixed(2), z: +t.z.toFixed(2), held: s.grabbers.size }; }),
    butterLeft: spread.butterLeft,
    pan: { on: debugBreakfast.fry.on, t: +debugBreakfast.fry.t.toFixed(1), stage: debugBreakfast.fry.on ? debugBreakfast.fryStage() : null },
    plate: recipeDebug.plateContents(),
    serving: recipeDebug.recipe.serving,
  }),
  chop: chopDebug, toasterDebug, PLATE, makeSlice, setToast, slices,
  mess: messState, tosses: () => tossLog.slice(), lift: liftState, hints: hintState, giantLog: () => reactionLog.slice(),
  perf: () => ({ fps: +quality.fps.toFixed(1), pixelRatio: quality.ratio, shadowSize: quality.shadowSize, cap30: quality.cap30,
    tier: quality.cap30 ? 'low (30 fps cap)' : quality.shadowSize < 2048 ? 'medium (smaller shadows)' : quality.ratio < quality.maxRatio ? 'high (reduced resolution)' : 'full' }),
  audio: audioState,
  shakes: () => shakeLog.slice(),
  anims: () => cooks.map(c => ({ now: c.anim, log: c.animLog.slice() })),
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, bodies: world.bodies.len() }),
};
// keep the live getters (a spread copies their value once)
Object.defineProperties((window as any).__gk, Object.getOwnPropertyDescriptors(debugBreakfast));
