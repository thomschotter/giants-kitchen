import { save, persist } from '../save/storage';
import { setVolume, unlockAudio } from '../audio/sfx';
import { startMusic, setMusicVolume } from '../audio/music';
import { setReducedMotion } from '../fx/particles';
import { setZoomScale, setCameraCalm } from '../render/camera';
import { releaseAll } from '../input/touch';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function applySettings() {
  const s = save.settings;
  setVolume(s.volume);
  setMusicVolume(s.music);
  const calm = s.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  setReducedMotion(calm); setCameraCalm(calm);
  document.documentElement.dataset.calm = calm ? '1' : '';
  setZoomScale(s.zoomOut);
  document.documentElement.dataset.contrast = s.highContrast ? '1' : '';
}

export function initOverlay(onStart: () => void) {
  $('load').classList.add('gone');
  const title = $('title');
  title.classList.remove('gone');
  const start = () => { unlockAudio(); startMusic(); title.classList.add('gone'); $('gear').hidden = false; onStart(); };
  $('start').addEventListener('click', start);
  // settings
  const vol = $<HTMLInputElement>('s-vol'), mus = $<HTMLInputElement>('s-music'), zoom = $<HTMLInputElement>('s-zoom'), mot = $<HTMLInputElement>('s-motion'), con = $<HTMLInputElement>('s-contrast');
  vol.value = String(save.settings.volume); mus.value = String(save.settings.music); zoom.value = String(save.settings.zoomOut);
  mot.checked = save.settings.reducedMotion; con.checked = save.settings.highContrast;
  const sync = () => {
    save.settings.volume = +vol.value; save.settings.music = +mus.value; save.settings.zoomOut = +zoom.value;
    save.settings.reducedMotion = mot.checked; save.settings.highContrast = con.checked;
    persist(); applySettings();
  };
  for (const el of [vol, mus, zoom, mot, con]) el.addEventListener('input', sync);
  const panel = $('settings');
  $('gear').addEventListener('click', () => { releaseAll(); panel.classList.remove('gone'); });
  $('s-done').addEventListener('click', () => panel.classList.add('gone'));
  // the overlay's own touches must not be swallowed by the game canvas
  for (const el of [title, panel, $('gear')]) el.addEventListener('pointerdown', e => e.stopPropagation());
  applySettings();
}
