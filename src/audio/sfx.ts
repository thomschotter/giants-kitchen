// A tiny synthesiser: every sound is generated, so there are no audio files to license.
let AC: AudioContext | null = null, master: GainNode | null = null, noiseBuf: AudioBuffer | null = null;
let volume = 0.8;

export function unlockAudio() {
  try {
    if (!AC) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      AC = new Ctx(); master = AC.createGain(); master.gain.value = volume * 0.7; master.connect(AC.destination);
    }
    if (AC.state === 'suspended') AC.resume();
  } catch { AC = null; }
}
/** the shared audio context (music and ambience use it too) */
export const audioCtx = () => AC;
export function setVolume(v: number) { volume = v; if (master) master.gain.value = v * 0.7; }
export function suspendAudio() { AC?.suspend().catch(() => {}); }

interface ToneOpts { f?: number; f2?: number | null; t?: number; type?: OscillatorType; v?: number; delay?: number; attack?: number; }
export function tone({ f = 440, f2 = null, t = 0.15, type = 'sine', v = 0.2, delay = 0, attack = 0.005 }: ToneOpts) {
  if (!AC || !master) return;
  const o = AC.createOscillator(), g = AC.createGain(), now = AC.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f, now);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + t);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(v, now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + t);
  o.connect(g).connect(master); o.start(now); o.stop(now + t + 0.05);
}
interface NoiseOpts { t?: number; v?: number; f?: number; f2?: number | null; q?: number; type?: BiquadFilterType; delay?: number; }
export function noise({ t = 0.2, v = 0.2, f = 1200, f2 = null, q = 1, type = 'bandpass', delay = 0 }: NoiseOpts) {
  if (!AC || !master) return;
  if (!noiseBuf) {
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(), now = AC.currentTime + delay;
  s.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, now);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + t);
  g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(0.0001, now + t);
  s.connect(fl).connect(g).connect(master); s.start(now, Math.random() * 0.5); s.stop(now + t + 0.05);
}

export type Material = 'wood' | 'ceramic' | 'metal' | 'food' | 'soft' | 'shell';
let lastImpact = 0;
/** material-specific collision sound, strength 0..1 */
export function impact(m: Material, k: number) {
  if (!AC) return;
  const now = AC.currentTime;
  if (now - lastImpact < 0.03) return; // keep piles of collisions from machine-gunning
  lastImpact = now;
  soundLog.push({ t: +(performance.now() / 1000).toFixed(2), name: 'impact:' + m });
  k = Math.min(1, Math.max(0.05, k));
  switch (m) {
    case 'wood': tone({ f: 180 + Math.random() * 40, f2: 90, t: 0.12, type: 'triangle', v: 0.22 * k }); noise({ t: 0.05, v: 0.1 * k, f: 1400, q: 2 }); break;
    case 'ceramic': tone({ f: 1900 + Math.random() * 300, t: 0.25, type: 'sine', v: 0.1 * k }); tone({ f: 2900, t: 0.15, v: 0.05 * k }); break;
    case 'metal': tone({ f: 620 + Math.random() * 80, t: 0.5, type: 'sine', v: 0.12 * k }); tone({ f: 1580, t: 0.35, v: 0.06 * k }); break;
    case 'food': tone({ f: 140, f2: 70, t: 0.14, v: 0.24 * k }); noise({ t: 0.08, v: 0.08 * k, f: 500 }); break;
    case 'soft': noise({ t: 0.12, v: 0.1 * k, f: 400, q: 0.6, type: 'lowpass' }); break;
    case 'shell': tone({ f: 120, f2: 50, t: 0.18, v: 0.25 * k }); noise({ t: 0.08, v: 0.08 * k, f: 500 }); break;
  }
}

export const sfx = {
  grab: (p: number) => tone({ f: 520 * p, f2: 780 * p, t: 0.09, type: 'triangle', v: 0.18 }),
  let: (p: number) => tone({ f: 600 * p, f2: 380 * p, t: 0.1, type: 'triangle', v: 0.12 }),
  hup: (p: number) => { tone({ f: 300 * p, f2: 420 * p, t: 0.12, type: 'square', v: 0.05 }); tone({ f: 600 * p, f2: 840 * p, t: 0.1, v: 0.08 }); },
  strain: (p: number) => tone({ f: 220 * p, f2: 190 * p, t: 0.25, type: 'sawtooth', v: 0.035 }),
  oof: (p: number) => tone({ f: 380 * p, f2: 160 * p, t: 0.22, type: 'triangle', v: 0.16 }),
  step: (p: number) => noise({ t: 0.03, v: 0.03, f: 1800 * p, q: 2 }),
  boing: () => { tone({ f: 220, f2: 520, t: 0.25, v: 0.2 }); tone({ f: 330, f2: 700, t: 0.2, type: 'triangle', v: 0.08, delay: 0.03 }); },
  hop: (p: number) => tone({ f: 380 * p, f2: 760 * p, t: 0.14, type: 'triangle', v: 0.12 }),
  land: (p: number) => noise({ t: 0.05, v: 0.06, f: 700 * p, q: 1.5 }),
  wee: (p: number) => tone({ f: 500 * p, f2: 1300 * p, t: 0.5, type: 'triangle', v: 0.14 }),
  yay: (p: number) => { tone({ f: 600 * p, f2: 900 * p, t: 0.12, type: 'triangle', v: 0.12 }); tone({ f: 900 * p, f2: 1200 * p, t: 0.15, type: 'triangle', v: 0.1, delay: 0.12 }); },
  ow: (p: number) => { for (let i = 0; i < 3; i++) tone({ f: 900 * p, f2: 600 * p, t: 0.1, type: 'triangle', v: 0.13, delay: i * 0.13 }); },
  spoon: () => { tone({ f: 160, f2: 900, t: 0.3, type: 'triangle', v: 0.22 }); noise({ t: 0.35, v: 0.12, f: 600, f2: 3000, q: 0.8 }); },
  clink: () => { tone({ f: 1800, t: 0.12, v: 0.06 }); tone({ f: 2600, t: 0.08, v: 0.04 }); },
  ding: () => { for (const [f, v] of [[1320, 0.22], [2640, 0.07], [3960, 0.04]]) tone({ f, t: 1.4, v }); },
  crack: () => { for (let i = 0; i < 4; i++) noise({ t: 0.05, v: 0.3, f: 2500 + i * 700, q: 3, delay: i * 0.025 }); },
  squish: () => { noise({ t: 0.25, v: 0.22, f: 700, f2: 180, q: 1.2, type: 'lowpass' }); tone({ f: 260, f2: 90, t: 0.2, v: 0.12 }); },
  splat: (v = 1) => { noise({ t: 0.35, v: 0.25 * v, f: 900, f2: 200, q: 0.8, type: 'lowpass' }); tone({ f: 200, f2: 70, t: 0.25, v: 0.18 * v }); },
  sizzle: (k = 1) => noise({ t: 0.09, v: 0.025 * k, f: 5000, q: 0.6, type: 'highpass' }),
  whoosh: () => noise({ t: 0.6, v: 0.12, f: 400, f2: 2400, q: 1.2 }),
  chomp: () => { for (let i = 0; i < 4; i++) { tone({ f: 140, f2: 80, t: 0.1, type: 'square', v: 0.07, delay: i * 0.28 }); noise({ t: 0.07, v: 0.1, f: 1500, delay: i * 0.28 }); } },
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f, t: 0.35, type: 'triangle', v: 0.12, delay: i * 0.11 })),
  tap: () => tone({ f: 90, f2: 60, t: 0.07, v: 0.18 }),
  pop: () => tone({ f: 700, f2: 1400, t: 0.08, type: 'triangle', v: 0.12 }),
  toss: () => noise({ t: 0.22, v: 0.09, f: 700, f2: 2600, q: 1.4 }),
  squeak: (p: number) => { tone({ f: 1100 * p, f2: 1700 * p, t: 0.09, type: 'triangle', v: 0.07 }); tone({ f: 1500 * p, f2: 900 * p, t: 0.12, type: 'triangle', v: 0.06, delay: 0.1 }); },
  spill: () => { for (let i = 0; i < 6; i++) tone({ f: 3200 + Math.random() * 2400, t: 0.025, v: 0.025, delay: i * 0.03 + Math.random() * 0.02 }); },
  whirr: (k = 1) => tone({ f: 70 + k * 30, t: 0.28, type: 'sawtooth', v: 0.018, attack: 0.08 }),
  roll: (k: number) => noise({ t: 0.08, v: 0.03 * k, f: 300, q: 0.7, type: 'lowpass' }),
  giant: (w: string) => {
    if (!AC || !master) return;
    const plans: Record<string, [number, number, string, number?][]> = {
      mmm: [[95, 0.7, 'm']], ooh: [[120, 0.6, 'o']], oh: [[130, 0.35, 'o']],
      hoho: [[110, 0.2, 'a'], [100, 0.2, 'a', 0.28], [90, 0.3, 'a', 0.56]],
      hmph: [[80, 0.35, 'm']], yum: [[100, 0.3, 'm'], [130, 0.5, 'a', 0.32]], meh: [[90, 0.5, 'e']],
      hmm: [[85, 0.5, 'm'], [95, 0.3, 'm', 0.5]], hehe: [[150, 0.14, 'e'], [140, 0.16, 'e', 0.2]],
      whistle: [],
    };
    const F: Record<string, number[]> = { m: [300, 900], o: [450, 800], a: [750, 1200], e: [500, 1800] };
    for (const [f0, t, vw, delay = 0] of plans[w] || []) {
      const now = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 1.1, now); o.frequency.exponentialRampToValueAtTime(f0 * 0.85, now + t);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.22, now + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, now + t);
      for (const ff of F[vw]) { const b = AC.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = 5; o.connect(b); b.connect(g); }
      g.connect(master); o.start(now); o.stop(now + t + 0.05);
    }
  },
};

// ---------------------------------------------------------------- QA hook: which sounds played
export const soundLog: { t: number; name: string }[] = [];
for (const k of Object.keys(sfx) as (keyof typeof sfx)[]) {
  const f = sfx[k] as (...a: any[]) => any;
  (sfx as any)[k] = (...a: any[]) => { soundLog.push({ t: +(performance.now() / 1000).toFixed(2), name: k }); if (soundLog.length > 300) soundLog.shift(); return f(...a); };
}
let musicInfo: () => unknown = () => null;
export const setMusicInfo = (f: () => unknown) => { musicInfo = f; };
export function audioState() {
  const counts: Record<string, number> = {};
  for (const s of soundLog) counts[s.name] = (counts[s.name] ?? 0) + 1;
  return { context: AC ? AC.state : 'none', volume, played: counts, recent: soundLog.slice(-20), music: musicInfo() };
}
