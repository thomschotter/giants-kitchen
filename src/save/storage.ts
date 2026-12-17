// Settings and progress live in this browser only (no accounts).
const KEY = 'dragons-drive-thru:v1';
export interface Save {
  settings: { volume: number; music: number; reducedMotion: boolean; highContrast: boolean };
  progress: { shifts: number; served: number; coins: number; bestShift: number };
}
const DEFAULTS: Save = { settings: { volume: 0.8, music: 0.5, reducedMotion: false, highContrast: false }, progress: { shifts: 0, served: 0, coins: 0, bestShift: 0 } };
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
