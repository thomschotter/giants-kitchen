// Settings and progress live in this browser only (no accounts).
const KEY = 'giants-kitchen:v1';
export interface Save {
  settings: { volume: number; music: number; reducedMotion: boolean; highContrast: boolean; zoomOut: number };
  progress: { mealsServed: number; eggsCracked: number };
}
const DEFAULTS: Save = { settings: { volume: 0.8, music: 0.5, reducedMotion: false, highContrast: false, zoomOut: 1 }, progress: { mealsServed: 0, eggsCracked: 0 } };
export const save: Save = load();
function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const s = JSON.parse(raw);
    return { settings: { ...DEFAULTS.settings, ...s.settings }, progress: { ...DEFAULTS.progress, ...s.progress } };
  } catch { return structuredClone(DEFAULTS); }
}
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: fine */ } }
