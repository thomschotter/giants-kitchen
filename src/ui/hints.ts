import * as THREE from 'three';
import { scene } from '../render/renderer';
import { cooks, hopMagnet, type Cook } from '../characters/cook';
import { targetedProp } from '../interact/grab';
import type { Prop } from '../interact/props';
import { CFG } from '../config';

// Targeting hints (brief: contextual interaction targeting). While a finger is down, each cook shows, in its own colour,
// what letting the finger rest there will do:
//  - a ring around the thing it will pick up, which closes into a full circle as the finger settles (hold still = grab)
//  - a bobbing arrow over a pad or lever it will hop onto
// Nothing is shown when no finger is down, so the table stays clean for watching.

const SEG = 40;
interface Hint { ring: THREE.Mesh; fill: THREE.Mesh; arrow: THREE.Mesh; mode: 'grab' | 'hop' | null; prop: Prop | null; k: number }
const hints: Hint[] = [];
const box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();

function make(c: Cook): Hint {
  const mat = (o: number) => new THREE.MeshBasicMaterial({ color: c.ringColor, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, SEG), mat(0.35));
  const fill = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.16, SEG, 1, Math.PI / 2, -Math.PI * 2), mat(0.95));
  for (const m of [ring, fill]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.visible = false; scene.add(m); }
  // a chunky arrow pointing down: a cone with its tip at the bottom
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 4).rotateX(Math.PI), mat(0.9));
  arrow.visible = false; arrow.renderOrder = 5; scene.add(arrow);
  return { ring, fill, arrow, mode: null, prop: null, k: 0 };
}

export function initHints() { for (const c of cooks) hints.push(make(c)); }

export function updateHints(dt: number, time: number) {
  cooks.forEach((c, i) => {
    const h = hints[i]; if (!h) return;
    let mode: Hint['mode'] = null, prop: Prop | null = null;
    let mag: { x: number; z: number; top: number } | null = null;
    if (c.ctrl && !c.rescuing && !c.grab) {
      mag = hopMagnet(c.target.x, c.target.z, c.groundY);
      if (mag) mode = 'hop';
      else { prop = targetedProp(c); if (prop) mode = 'grab'; }
    }
    if (prop !== h.prop) h.k = 0;
    h.mode = mode; h.prop = prop;
    // grab: ring around the object's footprint; the outer arc fills as the finger settles
    const showGrab = mode === 'grab' && !!prop;
    h.ring.visible = h.fill.visible = showGrab;
    if (showGrab) {
      box.setFromObject(prop!.object); box.getSize(size); box.getCenter(mid);
      const r = Math.max(0.55, Math.min(3.2, Math.max(size.x, size.z) / 2 + 0.25));
      // the same rule the grab uses (grab.ts): the finger has slowed on it for 0.2 s
      const settling = c.aimProp === prop && c.aimSpeed < CFG.grabAimSpeed * 1.3;
      h.k = settling ? Math.max(h.k, Math.min(1, c.aimT / 0.2)) : Math.max(0, h.k - dt * 3);
      const pulse = 1 + 0.04 * Math.sin(time * 7);
      for (const m of [h.ring, h.fill]) { m.position.set(mid.x, box.min.y + 0.04, mid.z); m.scale.setScalar(r * pulse); }
      const n = Math.max(0, Math.round(h.k * SEG)) * 6;
      h.fill.geometry.setDrawRange(0, n);
      (h.ring.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.3 * h.k;
    }
    // hop: an arrow bobbing above where the cook will land
    h.arrow.visible = mode === 'hop' && !!mag;
    if (h.arrow.visible) {
      h.arrow.position.set(mag!.x, mag!.top + 1.3 + Math.abs(Math.sin(time * 5)) * 0.35, mag!.z);
      h.arrow.rotation.y = time * 1.5;
    }
  });
}

/** for the QA checks: what each cook's finger would do right now */
export function hintState() { return hints.map(h => ({ mode: h.mode, prop: h.prop?.def.name ?? null, settle: +h.k.toFixed(2) })); }
