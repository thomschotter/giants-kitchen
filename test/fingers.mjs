// A small multi-finger driver: each cook gets its own finger (touch id = cook index + 1).
export function fingers(t) {
  const active = new Map();          // id -> {x, y} in screen pixels
  const last = new Map();            // id -> [x, z] world target
  const pts = () => [...active.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id }));
  const cookPos = i => t.page.evaluate(i => { const p = __gk.cooks[i].pos; return [p.x, p.z]; }, i);
  async function path(i, wps, ms = 2000, y = 0.9) {
    const id = i + 1;
    const start = active.has(id) ? last.get(id) : await cookPos(i);
    const all = [start, ...wps];
    // paced by the real clock (each step's page round trip can take longer than the 60 ms wait)
    const t0 = Date.now();
    for (let done = false; !done;) {
      const k = Math.min(1, (Date.now() - t0) / ms); done = k >= 1;
      const f = k * (all.length - 1), a = Math.min(all.length - 2, Math.floor(f)), u = f - a;
      const x = all[a][0] + (all[a + 1][0] - all[a][0]) * u, z = all[a][1] + (all[a + 1][1] - all[a][1]) * u;
      const s = await t.scr(x, y, z);
      const fresh = !active.has(id);
      active.set(id, s); last.set(id, [x, z]);
      await t.touch(fresh ? 'touchStart' : 'touchMove', pts());
      await t.wait(60);
    }
  }
  async function lift(i) {
    // CDP: touchPoints lists the points still on the glass after the event; any point missing from it is released
    // (QA 0.3: the old version named the lifted point, which kept it down whenever another finger was down)
    const id = i + 1, p = active.get(id);
    if (!p) return;
    active.delete(id);
    await t.touch('touchEnd', [{ ...p, id }]);
  }
  async function liftAll() { if (!active.size) return; active.clear(); await t.touch('touchEnd', []); }
  /** wait (up to ms) until cook i is within tol of its finger */
  async function arrive(i, tol = 1.0, ms = 8000) {
    const t0 = Date.now(), [x, z] = last.get(i + 1);
    while (Date.now() - t0 < ms) { const [cx, cz] = await cookPos(i); if (Math.hypot(cx - x, cz - z) < tol) return true; await t.wait(200); }
    return false;
  }
  /** a quick flick: the finger slides (dx, dz) table units in about 80 ms and leaves the glass */
  async function flick(i, dx, dz) {
    const id = i + 1, [x0, z0] = last.get(id);
    // screen points first, then the events with timestamps 16 ms apart (headless Chrome is too slow to do it live)
    const sp = []; for (let k = 1; k <= 5; k++) sp.push(await t.scr(x0 + dx * k / 5, 0.9, z0 + dz * k / 5));
    const T0 = Date.now() / 1000;
    for (let k = 0; k < 5; k++) {
      active.set(id, sp[k]); last.set(id, [x0 + dx * (k + 1) / 5, z0 + dz * (k + 1) / 5]);
      await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', timestamp: T0 + k * 0.016, touchPoints: pts().map(p => ({ x: p.x, y: p.y, id: p.id, radiusX: 8, radiusY: 8, force: 1 })) });
    }
    const p = active.get(id); active.delete(id);
    await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: T0 + 5 * 0.016, touchPoints: [{ x: p.x, y: p.y, id }] });
  }
  return { path, lift, liftAll, cookPos, arrive, flick };
}
