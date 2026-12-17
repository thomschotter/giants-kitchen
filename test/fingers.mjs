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
    active.delete(i + 1);
    await t.touch(active.size ? 'touchMove' : 'touchEnd', pts());
    if (active.size) { /* tell the page this finger ended */ }
  }
  async function liftAll() { active.clear(); await t.touch('touchEnd', []); }
  /** wait (up to ms) until cook i is within tol of its finger */
  async function arrive(i, tol = 1.0, ms = 8000) {
    const t0 = Date.now(), [x, z] = last.get(i + 1);
    while (Date.now() - t0 < ms) { const [cx, cz] = await cookPos(i); if (Math.hypot(cx - x, cz - z) < tol) return true; await t.wait(200); }
    return false;
  }
  return { path, lift, liftAll, cookPos, arrive };
}
