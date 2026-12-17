import { open, multiDrag } from './lib.mjs';
const t = await open({ w: 900, h: 620 });
await t.wait(1500);
const st = () => t.page.evaluate(() => {
  const e = __gk.egg(), p = e.alive ? e.body.translation() : {x:0,y:0,z:0};
  return { egg: [p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2)], alive: e.alive, g: e.grabbers.size, spoon: __gk.SP.state, fry: __gk.fry.t?.toFixed?.(1), fryOn: __gk.fry.on,
    cooks: __gk.cooks.map(c => { const q = c.pos; return [q.x.toFixed(1), q.y.toFixed(2), q.z.toFixed(1), c.grab ? c.grab.prop.def.name : '-', c.tumble > 0 ? 'T' : '', c.rescuing ? 'R' : '']; }) };
});
const log = async k => console.log(k, JSON.stringify(await st()));
await multiDrag(t, [[[2.2, 4.4], [3.6, 2.4]], [[2.2, -4.4], [3.6, -2.4]]], 4000, true); await t.wait(2000);
const e0 = await t.page.evaluate(() => { const p = __gk.egg().body.translation(); return [p.x, p.z]; });
await multiDrag(t, [[[3.6, 2.4], [e0[0], e0[1] + 0.4]], [[3.6, -2.4], [e0[0], e0[1] - 0.4]]], 2500, true); await t.wait(2000);
await log('grab');
await multiDrag(t, [[[3.6, 1.6], [-1.5, 1.6]], [[3.6, -1.6], [-1.5, -1.6]]], 9000, true); await t.wait(300);
await t.touch('touchEnd', []); await t.wait(2500);
await log('inSpoon');
// red walks round to the handle and hops on it
await multiDrag(t, [[[-1.6, 1.6], [-3.0, 1.9], [-5.6, 2.0], [-6.4, 0.0]]], 5000, true); await t.wait(1500);
await log('stomp+0'); await t.page.screenshot({ path: '/tmp/loop1.png' });
await t.touch('touchEnd', []); await t.wait(3000);
await log('stomp+3'); await t.page.screenshot({ path: '/tmp/loop2.png' });
await t.wait(8000);
await log('cook+11');
// blue hops on the bell to serve
await multiDrag(t, [[[-1.6, -1.6], [0, -0.5], [0, 1.0], [-1.5, 1.9], [-4, 2.2], [-7.2, 4.4]]], 8000, true); await t.wait(2500);
await log('bell'); await t.page.screenshot({ path: '/tmp/loop3.png' });
await t.touch('touchEnd', []); await t.wait(4000);
await log('served'); await t.page.screenshot({ path: '/tmp/loop4.png' });
console.log(await t.page.evaluate(() => __gk.quality.fps.toFixed(1)), t.errors().slice(0,2), t.errors().length);
await t.browser.close();
