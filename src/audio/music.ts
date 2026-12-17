import { audioCtx, setMusicInfo } from './sfx';

// Gentle acoustic background music and a cozy kitchen ambience, all generated in the browser (brief section 22):
// - a plucked-string "guitar" (Karplus-Strong synthesis) fingerpicking a slow, warm chord loop, with a soft bass,
//   through a small synthetic room reverb;
// - room tone (very quiet filtered noise) and the odd bird outside the window.
// No audio files, nothing to license. Music and ambience have their own volume (Settings → Music).

const BPM = 76, EIGHTH = 60 / BPM / 2;
// C major: C, Am, F, G, then C, Em, F, G (two 4-bar phrases); MIDI notes
const CHORDS: { bass: number; arp: number[] }[] = [
  { bass: 48, arp: [60, 64, 67, 72] }, { bass: 45, arp: [57, 64, 69, 72] }, { bass: 41, arp: [57, 60, 65, 69] }, { bass: 43, arp: [59, 62, 67, 71] },
  { bass: 48, arp: [60, 64, 67, 76] }, { bass: 40, arp: [59, 64, 67, 71] }, { bass: 41, arp: [60, 65, 69, 72] }, { bass: 43, arp: [55, 62, 67, 71] },
];
const PATTERN = [0, 2, 1, 3, 2, 1, 3, 2];          // which arpeggio note on each eighth
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

let out: GainNode | null = null, musicBus: GainNode | null = null, ambBus: GainNode | null = null;
let started = false, nextT = 0, step = 0, timer = 0, birdT = 0, level = 0.5;
const plucks = new Map<number, AudioBuffer>();
export const musicState = { playing: false, notes: 0, birds: 0 };
setMusicInfo(() => ({ ...musicState, volume: level }));

function pluck(ac: AudioContext, midi: number): AudioBuffer {
  let b = plucks.get(midi);
  if (b) return b;
  // Karplus-Strong: a burst of noise circulating in a delay line one period long, gently low-passed each pass
  const sr = ac.sampleRate, f = hz(midi), N = Math.max(2, Math.round(sr / f)), len = Math.floor(sr * 2.4);
  b = ac.createBuffer(1, len, sr);
  const d = b.getChannelData(0), line = new Float32Array(N);
  for (let i = 0; i < N; i++) line[i] = (Math.random() * 2 - 1) * 0.5 + (i < N / 2 ? 0.2 : -0.2);   // a slightly "fingered" attack
  const decay = 0.996 - Math.min(0.006, f / 200000);
  for (let i = 0, j = 0; i < len; i++) {
    const nx = (j + 1) % N;
    const y = (line[j] + line[nx]) * 0.5 * decay;
    d[i] = line[j]; line[j] = y; j = nx;
  }
  plucks.set(midi, b);
  return b;
}

function room(ac: AudioContext) {
  // a short, soft synthetic room: decaying stereo noise as the impulse response
  const sr = ac.sampleRate, len = Math.floor(sr * 1.6), ir = ac.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const cv = ac.createConvolver(); cv.buffer = ir; return cv;
}

function play(ac: AudioContext, midi: number, t: number, v: number, pan = 0) {
  if (!musicBus) return;
  const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner();
  s.buffer = pluck(ac, midi); g.gain.value = v; p.pan.value = pan;
  s.playbackRate.value = 1 + (Math.random() - 0.5) * 0.002;   // the tiniest bit of human tuning
  s.connect(g).connect(p).connect(musicBus); s.start(t); s.stop(t + 2.4);
  musicState.notes++;
}

function schedule() {
  const ac = audioCtx(); if (!ac || !out) return;
  if (ac.state !== 'running') return;
  while (nextT < ac.currentTime + 0.4) {
    const bar = Math.floor(step / 8) % CHORDS.length, e = step % 8, ch = CHORDS[bar];
    const swing = e % 2 ? EIGHTH * 0.08 : 0, jitter = (Math.random() - 0.5) * 0.012;
    const t = nextT + swing + jitter;
    if (e === 0) play(ac, ch.bass, t, 0.5, -0.15);
    if (e === 4 && Math.random() < 0.6) play(ac, ch.bass + 7, t, 0.28, -0.15);
    // fingerpicking, now and then leaving a note out so it breathes
    if (!(e === 7 && Math.random() < 0.4)) play(ac, ch.arp[PATTERN[e]], t, e === 0 ? 0.3 : 0.22, 0.2);
    // a little melody note on top every other bar
    if (bar % 2 === 1 && e === 2 && Math.random() < 0.7) play(ac, ch.arp[3] + 12, t, 0.12, 0.35);
    nextT += EIGHTH; step++;
  }
  // ambience: a bird outside the window every 12-30 s
  birdT -= 0.1;
  if (birdT <= 0) { birdT = 12 + Math.random() * 18; bird(ac); }
}

function bird(ac: AudioContext) {
  if (!ambBus) return;
  const n = 2 + Math.floor(Math.random() * 3), base = 2600 + Math.random() * 900;
  for (let i = 0; i < n; i++) {
    const t = ac.currentTime + 0.05 + i * (0.11 + Math.random() * 0.05), o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(ambBus); o.start(t); o.stop(t + 0.12);
  }
  musicState.birds++;
}

/** start the music and ambience (after the first touch has unlocked audio) */
export function startMusic() {
  const ac = audioCtx(); if (!ac || started) return;
  started = true;
  out = ac.createGain(); out.gain.value = level; out.connect(ac.destination);
  // music: warm low-pass, a bit of room
  const warm = ac.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 3200;
  musicBus = ac.createGain(); musicBus.gain.value = 0.32;
  const dry = ac.createGain(), wet = ac.createGain(), rv = room(ac);
  dry.gain.value = 0.8; wet.gain.value = 0.25;
  musicBus.connect(warm); warm.connect(dry).connect(out); warm.connect(rv).connect(wet).connect(out);
  // ambience: room tone (brownish noise, very quiet)
  ambBus = ac.createGain(); ambBus.gain.value = 1; ambBus.connect(out);
  const len = ac.sampleRate * 4, nb = ac.createBuffer(1, len, ac.sampleRate), d = nb.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { last = (last + (Math.random() * 2 - 1) * 0.02) * 0.995; d[i] = last * 3; }
  const tone = ac.createBufferSource(); tone.buffer = nb; tone.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  const tg = ac.createGain(); tg.gain.value = 0.05;
  tone.connect(lp).connect(tg).connect(ambBus); tone.start();
  nextT = ac.currentTime + 0.3; birdT = 6;
  // pre-build the plucks off the first beat
  for (const c of CHORDS) { pluck(ac, c.bass); pluck(ac, c.bass + 7); for (const m of c.arp) { pluck(ac, m); pluck(ac, m + 12); } }
  timer = window.setInterval(schedule, 100);
  musicState.playing = true;
}
export function setMusicVolume(v: number) {
  level = v;
  if (out) out.gain.value = v;
}
export function stopMusic() { clearInterval(timer); started = false; musicState.playing = false; }
