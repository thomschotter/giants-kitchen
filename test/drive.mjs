// Finger helpers for the restaurant: drag a cook to a world point, rest the finger, lift it.
export function hands(t) {
  const pos = new Map();
  const send = (type) => t.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pos.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 })) });
  const scr = (x, z) => t.page.evaluate((x, z) => __gk.toScreen(x, 0.6 * 0.617 * 1.9, z), x, z);
  const cook = (i) => t.page.evaluate(i => { const c = __gk.chefs[i].pos; return { x: c.x, z: c.z }; }, i);
  return {
    async down(id, x, z) { const s = await scr(x, z); pos.set(id, s); await send('touchStart'); },
    async downScreen(id, x, y) { pos.set(id, { x, y }); await send('touchStart'); },
    async moveScreen(id, x, y) { pos.set(id, { x, y }); await send('touchMove'); },
    async moveTo(id, x, z, ms = 600) {
      const a = pos.get(id), b = await scr(x, z), n = Math.max(2, Math.round(ms / 40));
      for (let k = 1; k <= n; k++) { pos.set(id, { x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }); await send('touchMove'); await t.wait(40); }
    },
    async up(id) { const p = pos.get(id); pos.delete(id); await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 }] }); },
    /** put a finger on the cook, drag it to (x,z), keep holding until the cook arrives */
    async walk(id, i, x, z, { hold = true, timeout = 8000 } = {}) {
      const c = await cook(i);
      if (!pos.has(id)) await this.down(id, c.x, c.z);
      await this.moveTo(id, x, z, 500);
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) { const p = await cook(i); if (Math.hypot(p.x - x, p.z - z) < 1.9) break; await t.wait(100); }
      if (!hold) await this.up(id);
    },
    cook, pos,
    /** a flick: quick moves with synthetic timestamps 16 ms apart (headless Chrome can't move a finger that fast live) */
    async flick(id, tx, ty, steps = 4) {
      const a = pos.get(id), t0 = Date.now() / 1000;
      for (let k = 1; k <= steps; k++) {
        const p = { x: a.x + (tx - a.x) * k / steps, y: a.y + (ty - a.y) * k / steps }; pos.set(id, p);
        await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', timestamp: t0 + k * 0.016, touchPoints: [...pos.entries()].map(([i, q]) => ({ x: q.x, y: q.y, id: i, radiusX: 8, radiusY: 8, force: 1 })) });
      }
      const p = pos.get(id); pos.delete(id);
      await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t0 + (steps + 1) * 0.016, touchPoints: [{ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 }] });
    },
    async tapScreen(id, x, y) { pos.set(id, { x, y }); await send('touchStart'); await t.wait(60); await this.up(id); },
  };
}
export const st = (t) => t.page.evaluate(() => __gk.state());
