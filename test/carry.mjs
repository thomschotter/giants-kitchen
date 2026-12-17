import { open, multiDrag } from './lib.mjs';
const t = await open({ w: 900, h: 620 });
await t.wait(1500);
const st = () => t.page.evaluate(() => {
  const e = __gk.egg(), p = e.body.translation();
  return { egg: [p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2)], alive: e.alive, grabbers: e.grabbers.size,
    cooks: __gk.cooks.map(c => { const q = c.pos; return [q.x.toFixed(1), q.y.toFixed(2), q.z.toFixed(1), c.grab ? c.grab.prop.def.name : '-', c.tumble > 0 ? 'T' : '']; }) };
});
console.log('start', JSON.stringify(await st()));
// walk to the egg and press onto it
await multiDrag(t, [[[2.2, 4.4], [3.6, 2.4]], [[2.2, -4.4], [3.6, -2.4]]], 4000, true);
await t.wait(2000);
const e0 = await t.page.evaluate(() => { const p = __gk.egg().body.translation(); return [p.x, p.z]; });
console.log('near', JSON.stringify(await st()));
await multiDrag(t, [[[3.6, 2.4], [e0[0], e0[1] + 0.4]], [[3.6, -2.4], [e0[0], e0[1] - 0.4]]], 2500, true);
await t.wait(2000);
console.log('grab', JSON.stringify(await st()));
await t.page.screenshot({ path: '/tmp/carry1.png' });
// carry toward the spoon together
const pts = await multiDrag(t, [[[3.6, 1.6], [-1.5, 1.6]], [[3.6, -1.6], [-1.5, -1.6]]], 9000, true);
await t.wait(300);
console.log('carried', JSON.stringify(await st()));
await t.page.screenshot({ path: '/tmp/carry2.png' });
await t.touch('touchEnd', []);
await t.wait(1500);
console.log('dropped', JSON.stringify(await st()));
console.log(await t.page.evaluate(() => __gk.quality.fps.toFixed(1)), t.errors());
await t.browser.close();
