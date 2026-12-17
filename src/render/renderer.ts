import * as THREE from 'three';

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141a2a);   // night outside

// shared materials: everything voxel uses vertex colours, so a handful of materials cover the world
export const MAT = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }),
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55 }),
};

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material = MAT.matte, cast = true, recv = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

// ---------------------------------------------------------------- cozy evening light
// a warm key light from above (as if from the big chandelier) casts the shadows; a cool fill is the night through
// the windows; lanterns and the hearth add warm point lights in the game code.
export const hemi = new THREE.HemisphereLight(0xffe2bd, 0x2a2238, 0.75);
export const sun = new THREE.DirectionalLight(0xffd3a0, 1.9);
sun.position.set(-6, 30, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 14, bottom: -14, near: 5, far: 70 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
const fill = new THREE.DirectionalLight(0x8aa6ff, 0.35);
fill.position.set(12, 16, -14);
scene.add(hemi, sun, sun.target, fill);

// ---------------------------------------------------------------- quality + dynamic resolution
// Keeps 60 fps where it can, steps resolution and shadows down when it can't,
// and settles on a steady 30 fps as the last resort.
export const quality = {
  maxRatio: Math.min(window.devicePixelRatio || 1, 2),
  ratio: Math.min(window.devicePixelRatio || 1, 2),
  minRatio: 0.75,
  shadowSize: 2048,
  cap30: false,
  fps: 60,
};
renderer.setPixelRatio(quality.ratio);

let samples: number[] = [], lastAdjust = 0;
export function trackFrame(dtMs: number, now: number) {
  samples.push(dtMs);
  if (samples.length < 90) return;
  samples.sort((a, b) => a - b);
  const med = samples[samples.length >> 1];
  samples = [];
  quality.fps = 1000 / med;
  if (now - lastAdjust < 1500) return;
  const target = quality.cap30 ? 34 : 17.5;
  if (med > target) {
    lastAdjust = now;
    if (quality.ratio > quality.minRatio + 0.01) { quality.ratio = Math.max(quality.minRatio, quality.ratio - 0.25); renderer.setPixelRatio(quality.ratio); resizeHook(); }
    else if (quality.shadowSize > 1024) { quality.shadowSize = 1024; sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null as any; }
    else if (!quality.cap30) quality.cap30 = true;
  } else if (med < 14 && quality.ratio < quality.maxRatio - 0.01 && !quality.cap30) {
    lastAdjust = now;
    quality.ratio = Math.min(quality.maxRatio, quality.ratio + 0.25); renderer.setPixelRatio(quality.ratio); resizeHook();
  }
}
let resizeHook = () => {};
export const setResizeHook = (f: () => void) => { resizeHook = f; };
