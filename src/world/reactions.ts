import { on, emit } from '../core/events';
import { giant } from './giant';
import type { Prop } from '../interact/props';

// The giant's first reactions (brief sections 12 and 15): the giant is watching the whole time, and answers what the
// cooks do with a face, a sound and now and then a short line. Never a scolding: mishaps get a laugh, teamwork gets
// delight. Lines are rate-limited so the giant comments, it doesn't chatter.

export interface Reaction { t: number; event: string; mood: string; line: string | null }
export const reactionLog: Reaction[] = [];
let speak: (lines: string[], ms?: number) => void = () => {};
let busy: () => boolean = () => false;
let lastLine = -1e9;
const said = new Set<string>();         // lines already used this meal (so it doesn't repeat itself)
const firsts = new Set<string>();       // events already remarked on this meal

/** recipe.ts hands over its speech bubble (it owns the DOM) and says when the giant is busy eating */
export function connectReactions(s: typeof speak, isBusy: () => boolean) { speak = s; busy = isBusy; }
export function resetReactions() { said.clear(); firsts.clear(); }

const now = () => performance.now() / 1000;
function react(event: string, mood: string, lines: string[], o: { once?: boolean; chance?: number; gap?: number } = {}) {
  const t = now();
  let line: string | null = null;
  const gap = o.gap ?? 6;
  const fresh = lines.filter(l => !said.has(l));
  if (!busy() && t - lastLine > gap && fresh.length && (!o.once || !firsts.has(event)) && Math.random() < (o.chance ?? 1)) {
    line = fresh[Math.floor(Math.random() * fresh.length)];
    said.add(line); firsts.add(event); lastLine = t;
    speak([line], 2300);
  }
  // (giant.ts already pulls a face for some of these: don't play the same one twice)
  if (!busy() && !(giant.mood === mood && giant.moodT < 0.3)) giant.react(mood);
  reactionLog.push({ t: +t.toFixed(2), event, mood, line });
  if (reactionLog.length > 200) reactionLog.shift();
  emit('giant:reaction', { event, mood, line });
}

export function initReactions() {
  on('catch', () => react('catch', 'ooh', ['Nice catch!', 'What a pass!', 'Ooh, teamwork!']));
  on('cook:slip', () => react('slip', 'giggle', ['Whoops! Slippery butter.', 'Wheee, butter skates!'], { gap: 8 }));
  on('mess:cleaned', () => react('cleaned', 'yay', ['Oh, how tidy of you.', 'A cook who cleans up! Marvellous.'], { gap: 8 }));
  on('lift:held', () => react('lift:held', 'eager', []));   // a face only: the line comes when they reach the top
  on('lift:top', () => react('lift:top', 'ooh', ['Up you go! The garnish lives up there.', 'Look at you up there!'], { once: true }));
  on('team:carry', () => react('team:carry', 'eager', ['Teamwork!', 'Heave-ho!'], { chance: 0.6 }));
  on('cook:flung', () => react('flung', 'laugh', ['Wheee!', 'Ha! Flying chef!'], { chance: 0.7 }));
  on('prop:break', ({ prop }: { prop: Prop }) => {
    if (prop.def.name === 'egg') react('egg:splat', 'oops', ['Oops! Plenty more eggs.', 'Egg-cellent splat.'], { once: true });
  });
  on('mess', ({ kind }: { kind: string }) => { if (kind === 'salt') react('salt', 'puzzled', ['A little seasoning on the table?'], { once: true, gap: 10 }); });
  on('egg:inpan', () => react('egg:inpan', 'eager', ['Sizzle sizzle!'], { once: true }));
  on('toast:popped', () => react('toast', 'ooh', ['Toast!'], { once: true }));
}

/** called at serving time so the verdict joins the same history */
export function logVerdict(mood: string, lines: string[]) {
  reactionLog.push({ t: +now().toFixed(2), event: 'verdict', mood, line: lines.join(' ') });
}
