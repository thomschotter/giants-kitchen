import * as THREE from 'three';
import { on, emit } from '../core/events';
import { ease } from '../core/math';
import { sfx } from '../audio/sfx';
import { camera } from '../render/camera';
import { retireProp, Prop } from '../interact/props';
import { cooks } from '../characters/cook';
import { giant, mouthWorld, rescue } from '../world/giant';
import { egg, stackPlate, setBellHint } from '../world/breakfast';
import { slices, coverage, dropSlice, TOAST, SliceData } from '../stations/slices';
import { plate, plateContents } from '../stations/plate';
import { messRating, resetMessStats } from '../world/mess';
import { save, persist } from '../save/storage';
import { connectReactions, resetReactions, logVerdict } from '../world/reactions';
import { ICON } from './icons';

// The Giant Breakfast recipe: the giant's order, the picture card that ticks itself off,
// serving with the bell, the giant's verdict (always a happy one) and a playful summary.

export const STEPS = [
  { id: 'crack', icon: 'egg' },      // egg cracked into the pan
  { id: 'slice', icon: 'slice' },    // a slice cut from the loaf
  { id: 'toast', icon: 'toast' },    // a slice toasted
  { id: 'butter', icon: 'butter' },  // toast buttered
  { id: 'plate', icon: 'plate' },    // fried egg and toast both on the plate
  { id: 'serve', icon: 'bell' },     // bell rung, giant eats
] as const;
type StepId = typeof STEPS[number]['id'];

const fresh = () => ({ crack: false, slice: false, toast: false, butter: false, plate: false, serve: false } as Record<StepId, boolean>);
export const recipe = {
  name: 'Giant Breakfast',
  steps: fresh(),
  meal: 1,
  serving: false,
  startedAt: 0,
  stats: { eggsCracked: 0, eggsDropped: 0, dropped: 0, slices: 0, toasts: 0, teamCarries: 0, launches: 0, tumbles: 0, chops: 0, walked: 0, tosses: 0, catches: 0 },
  last: null as null | { title: string; lines: string[]; contents: string[] },
};
const freshStats = () => ({ eggsCracked: 0, eggsDropped: 0, dropped: 0, slices: 0, toasts: 0, teamCarries: 0, launches: 0, tumbles: 0, chops: 0, walked: 0, tosses: 0, catches: 0 });

// ---------------------------------------------------------------- the card (left edge, readable from both sides)
let strip: HTMLElement, tiles: HTMLElement[] = [], say: HTMLElement, summary: HTMLElement;
function buildUI() {
  strip = document.createElement('div'); strip.id = 'recipe'; strip.setAttribute('aria-label', 'Recipe: Giant Breakfast');
  for (const s of STEPS) {
    const t = document.createElement('div'); t.className = 'step'; t.dataset.step = s.id;
    t.innerHTML = `<div class="pic">${ICON[s.icon]}</div><div class="tick">${ICON.check}</div>`;
    strip.appendChild(t); tiles.push(t);
  }
  document.body.appendChild(strip);
  say = document.createElement('div'); say.id = 'say'; say.className = 'gone'; document.body.appendChild(say);
  connectReactions(speak, () => recipe.serving);
  summary = document.createElement('div'); summary.id = 'summary'; summary.className = 'screen gone'; summary.setAttribute('role', 'dialog');
  document.body.appendChild(summary);
  summary.addEventListener('pointerdown', e => e.stopPropagation());
}
function renderCard() {
  const cur = STEPS.findIndex(s => !recipe.steps[s.id]);
  STEPS.forEach((s, i) => { tiles[i].classList.toggle('done', recipe.steps[s.id]); tiles[i].classList.toggle('now', i === cur); });
}
/** the giant's order: the card pops up big in the middle, then tucks itself into the side */
export function showOrder() {
  strip.classList.add('big'); strip.classList.remove('hidden');
  giant.react('eager');
  setTimeout(() => strip.classList.remove('big'), 3800);
}

// ---------------------------------------------------------------- tracking
let latched = 0;
const lastPos: THREE.Vector3[] = [];
function mark(id: StepId) {
  if (recipe.steps[id]) return;
  recipe.steps[id] = true; latched++;
  sfx.yay(1.1);
  renderCard();
  emit('recipe:step', id);
}
export function initRecipe() {
  buildUI(); renderCard(); strip.classList.add('hidden');
  on('egg:inpan', () => { recipe.stats.eggsCracked++; mark('crack'); });
  on('bread:sliced', () => { recipe.stats.slices++; mark('slice'); });
  on('toast:popped', () => { recipe.stats.toasts++; mark('toast'); });
  on('team:carry', () => recipe.stats.teamCarries++);
  on('toss', () => recipe.stats.tosses++);
  on('catch', () => recipe.stats.catches++);
  on('cook:flung', () => recipe.stats.launches++);
  on('cook:tumble', () => recipe.stats.tumbles++);
  on('food:chopped', () => recipe.stats.chops++);
  on('prop:lost', () => recipe.stats.dropped++);
  on('prop:break', ({ prop }: { prop: Prop }) => { recipe.stats.dropped++; if (prop === egg) recipe.stats.eggsDropped++; });
  on('bell:rung', () => serve());
  recipe.startedAt = performance.now();
}
export function stepRecipe(dt: number) {
  if (!strip) return;
  // butter counts once any toast is at least a third covered
  if (!recipe.steps.butter && slices.some(s => s.alive && (s.def.data as SliceData).toast > 0 && coverage(s) >= 0.33)) mark('butter');
  const { items } = plateContents();
  const hasEgg = items.some(p => p.def.name === 'fried egg'), hasToast = items.some(p => p.def.data?.slice);
  if (hasEgg && hasToast) mark('plate');
  setBellHint(items.length > 0 && !recipe.serving && (hasEgg || hasToast));
  cooks.forEach((c, i) => { const p = c.parts.root.position; if (!lastPos[i]) lastPos[i] = p.clone(); if (c.grounded) recipe.stats.walked += Math.min(1, p.distanceTo(lastPos[i])); lastPos[i].copy(p); });
  updateFly(dt);
}

// ---------------------------------------------------------------- serving
interface Fly { o: THREE.Object3D; from: THREE.Vector3; t: number; delay: number }
const flying: Fly[] = [];
let flyDone: (() => void) | null = null;
const mouth = new THREE.Vector3();
function serve() {
  if (recipe.serving) return;
  const { items, riders } = plateContents();
  if (riders.length) {
    // the giant gently lifts the cooks off his plate first
    giant.react('giggle');
    for (const c of riders) rescue(c);
    if (!items.length) return;
  }
  if (!items.length) { giant.react('hmph'); emit('table:thump'); return; }
  recipe.serving = true;
  const contents = describe(items);
  giant.react('open'); giant.lock = 1.4;
  sfx.whoosh();
  // everything on the plate, and the plate itself, floats up to the giant
  const all = [plate, ...items];
  all.forEach((p, i) => {
    const t = p.body.translation();
    p.remove(); p.object.visible = true;
    flying.push({ o: p.object, from: new THREE.Vector3(t.x, t.y, t.z), t: 0, delay: i * 0.05 });
  });
  flyDone = () => afterEat(items, contents);
}
function updateFly(dt: number) {
  if (!flying.length) return;
  mouthWorld(mouth);
  let done = true;
  for (const f of flying) {
    f.t += dt;
    const k = Math.min(1, Math.max(0, (f.t - f.delay) / 1.0));
    f.o.position.lerpVectors(f.from, mouth, ease(k)); f.o.position.y += Math.sin(k * Math.PI) * 3;
    f.o.scale.setScalar(1 - 0.55 * k);
    if (k < 1) done = false;
  }
  if (done) {
    for (const f of flying) { f.o.visible = false; f.o.scale.setScalar(1); }
    flying.length = 0;
    giant.chomp = 1.1; sfx.chomp();
    const cb = flyDone; flyDone = null;
    setTimeout(() => cb?.(), 1100);
  }
}

interface Contents { egg?: string; toast?: string; butter: number; extras: string[]; utensils: string[]; eggOnToast: boolean }
function describe(items: Prop[]): Contents {
  const c: Contents = { butter: 0, extras: [], utensils: [], eggOnToast: false };
  for (const p of items) {
    if (p.def.name === 'fried egg') c.egg ??= p.def.data?.stage;
    else if (p.def.data?.slice) { const d = p.def.data as SliceData; if (!c.toast || d.toast > TOAST.indexOf(c.toast as any)) c.toast = TOAST[d.toast]; c.butter = Math.max(c.butter, coverage(p)); }
    else if (p.def.kind === 'utensil') c.utensils.push(p.def.name);
    else c.extras.push(p.def.name);
  }
  // egg on toast, or egg and toast side by side?
  const fe = items.find(p => p.def.name === 'fried egg');
  if (fe) {
    const e = fe.body.translation();
    c.eggOnToast = items.some(p => { if (!p.def.data?.slice) return false; const t = p.body.translation(); return Math.hypot(e.x - t.x, e.z - t.z) < 1.5 && e.y > t.y + 0.1; });
  }
  return c;
}

/** what the giant says: built from what is actually on the plate, never a complaint */
function verdict(c: Contents) {
  const lines: string[] = [];
  const eggLine: Record<string, string> = {
    perfect: 'Delicious! A perfect egg.', raw: 'A little wobbly... I love it anyway.', brown: 'Crispy edges, just how I like them.', burnt: 'Ah, breakfast with a smoky twist.',
  };
  const toastLine: Record<string, string> = {
    bread: 'Soft, untoasted bread. How gentle.', golden: 'And golden toast!', dark: 'Toast with character.', burnt: 'A little crunchy. Was that supposed to be the toast?',
  };
  if (c.egg) lines.push(eggLine[c.egg]); else lines.push('Breakfast without the egg? Bold.');
  if (c.toast) lines.push(toastLine[c.toast] + (c.butter >= 0.7 ? ' Buttered right to the edges!' : c.butter >= 0.33 ? ' With a lick of butter.' : ''));
  if (c.egg && c.toast) lines.push(c.eggOnToast ? 'Egg on toast! A classic.' : 'Egg and toast side by side. Very orderly.');
  const garnish = c.extras.filter(e => e === 'parsley' || e === 'cherry tomato');
  if (garnish.length === 2) lines.push('Parsley AND a cherry tomato? Now that is presentation!');
  else if (garnish.length) lines.push(garnish[0] === 'parsley' ? 'A sprig of parsley on top. So elegant!' : 'A cherry tomato garnish! How fancy.');
  if (garnish.length) { /* the garnish line already praised the extras */ }
  else if (c.extras.includes('strawberry')) lines.push('A strawberry on the side! Fancy.');
  else if (c.extras.includes('sugar')) lines.push('Is that... a sugar cube? Delightful.');
  else if (c.extras.includes('butter')) lines.push('A whole pat of butter. Generous!');
  if (c.utensils.length) lines.push(`Was the ${c.utensils[0]} supposed to be part of it? I'll give it back.`);
  const mood = c.egg === 'perfect' && c.toast === 'golden' ? 'yum' : c.egg === 'burnt' || c.toast === 'burnt' ? 'cough' : c.egg === 'raw' ? 'meh' : 'yum';
  return { lines: lines.slice(0, 4), mood: garnish.length ? 'yum' : mood };
}
function title(c: Contents) {
  const s = recipe.stats;
  if (c.egg === 'perfect' && c.toast === 'golden' && c.butter >= 0.6) return 'Michelin Star-ish';
  if (s.eggsDropped >= 2) return 'Eggsecutive Chefs';
  if (s.launches >= 2) return 'Professional Improvisers';
  if (s.dropped >= 5) return 'A Recipe for Disaster';
  if (c.egg === 'burnt' || c.toast === 'burnt') return 'Surprisingly Edible';
  if (c.extras.includes('parsley') || c.extras.includes('cherry tomato')) return 'Garnish Royalty';
  if (c.utensils.length || c.extras.length >= 2) return 'Culinary Architects';
  if (s.teamCarries >= 2) return 'Batter Together';
  return 'Certified Tiny Chefs';
}

function afterEat(items: Prop[], c: Contents) {
  const v = verdict(c);
  giant.react(v.mood); giant.lock = 3;
  logVerdict(v.mood, v.lines);
  if (v.mood === 'yum') { emit('confetti'); sfx.fanfare(); }
  for (const k of cooks) k.celebrate = 1.6;
  stackPlate();
  speak(v.lines);
  // clear up: eaten food is gone; fruit, butter and utensils come back to where they live
  for (const p of items) {
    if (p.def.name === 'fried egg') retireProp(p);
    else if (p.def.data?.slice) { dropSlice(p); retireProp(p); }
    else setTimeout(() => p.spawn(true), 2500 + Math.random() * 1500);
  }
  setTimeout(() => plate.spawn(true), 1800);
  if (!egg.alive) setTimeout(() => egg.spawn(true), 2600);
  const t = title(c), mins = Math.max(1, Math.round((performance.now() - recipe.startedAt) / 60000));
  recipe.last = { title: t, lines: v.lines, contents: [c.egg ? `${c.egg} egg` : 'no egg', c.toast ? `${c.toast} toast` : 'no toast', ...c.extras, ...c.utensils] };
  save.progress.mealsServed++;
  save.progress.eggsCracked += recipe.stats.eggsCracked;
  (save.progress as any).cookbook = [...((save.progress as any).cookbook ?? []), { recipe: recipe.name, title: t, date: new Date().toISOString().slice(0, 10) }].slice(-50);
  persist();
  mark('serve');
  emit('meal:served', recipe.last);
  setTimeout(() => showSummary(t, mins), 3600);
}

let sayTimer = 0;
function speak(lines: string[], ms = 3400) {
  say.innerHTML = lines.map(l => `<p>${l}</p>`).join('');
  say.classList.remove('gone');
  clearTimeout(sayTimer);
  sayTimer = window.setTimeout(() => say.classList.add('gone'), ms);
}

function showSummary(t: string, mins: number) {
  const s = recipe.stats;
  const mr = messRating();
  const stat = (n: number, one: string, many: string) => `<div class="stat"><b>${n}</b><span>${n === 1 ? one : many}</span></div>`;
  summary.innerHTML = `<div class="panel sum">
    <div class="sum-top">${ICON.plate}</div>
    <h2>${t}</h2>
    <p class="sub">Giant Breakfast, served in about ${mins} minute${mins > 1 ? 's' : ''}.</p>
    <div class="stats">
      ${stat(s.eggsCracked, 'egg in the pan', 'eggs in the pan')}${stat(s.eggsDropped, 'egg splatted', 'eggs splatted')}
      ${stat(s.slices, 'slice cut', 'slices cut')}${stat(s.toasts, 'toast popped', 'toasts popped')}
      ${stat(s.teamCarries, 'team lift', 'team lifts')}${stat(s.launches + s.tumbles, 'tumble or flight', 'tumbles and flights')}
      ${stat(s.catches, 'pass caught', 'passes caught')}${stat(Math.round(s.walked), 'step-ish walked', 'steps-ish walked')}
    </div>
    <p class="mess">Mess rating: <b>${mr.label}</b>${mr.cleaned ? ` (and ${mr.cleaned} mess${mr.cleaned > 1 ? 'es' : ''} tidied up, how thoughtful)` : ''}</p>
    <button class="done" id="again">Cook another breakfast</button></div>`;
  summary.classList.remove('gone');
  (summary.querySelector('#again') as HTMLElement).addEventListener('click', () => { summary.classList.add('gone'); nextMeal(); });
}
function nextMeal() {
  recipe.steps = fresh(); recipe.stats = freshStats(); resetMessStats(); resetReactions(); recipe.serving = false; recipe.meal++; recipe.startedAt = performance.now();
  renderCard(); showOrder();
}
/** for automated tests */
export const recipeDebug = { recipe, serve: () => serve(), plateContents: () => { const c = plateContents(); return { items: c.items.map(p => p.def.name), riders: c.riders.length }; }, nextMeal };
