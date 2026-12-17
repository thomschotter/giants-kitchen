// Plays the Giant Breakfast with simulated fingers, step by step, logging station states.
import { open } from './lib.mjs';
import { fingers } from './fingers.mjs';
const t = await open({ w: 900, h: 620 });
const F = fingers(t);
const S = () => t.page.evaluate(() => __gk.stations());
const log = async k => { const s = await S(); console.log(k, JSON.stringify({ r: s.recipe, chop: s.chopping, toaster: s.toaster, slices: s.slices, pan: s.pan, plate: s.plate })); return s; };
const shot = n => t.page.screenshot({ path: `/tmp/bf-${n}.png` });
const ONLY = process.env.ONLY || 'all';
await t.wait(5000);   // let the order card tuck away
// 1. blue pushes the loaf along its rail under the knife
if (ONLY === 'all' || ONLY.includes('chop')) {
  await F.path(1, [[2.2, -5.2], [1.0, -6.6]], 2500);
  await F.path(1, [[13.0, -6.6]], 1200);            // finger sweeps past the loaf quickly: push, don't grab
  await t.wait(5000);
  await log('pushed');
  await F.liftAll();
  // red walks over and hops on the knife lever
  await F.path(0, [[1.8, 0.2], [3.6, -2.2], [9.6, -2.4], [10.6, -3.35]], 5000);
  await t.wait(1500);
  await F.liftAll(); await t.wait(1500);
  await shot('chop'); await log('chopped');
}
// 2. blue picks up the slice and carries it to the toaster; red hops on the toaster lever
if (ONLY === 'all' || ONLY.includes('toast')) {
  if (ONLY === 'toast') await t.page.evaluate(() => { __gk.chop.dropKnife(); });
  if (ONLY === 'toast') { await t.page.evaluate(() => { const l = __gk.chop.loaf; l.body.setTranslation({ x: 8.9, y: l.body.translation().y, z: -6.6 }, true); __gk.chop.dropKnife(); }); await t.wait(3000); }
  let sl = (await S()).slices[0];
  console.log('slice at', JSON.stringify(sl));
  await F.path(1, [[3.4, -3.6], [sl.x - 1.6, -3.6], [sl.x, sl.z + 1.9]], 5000);
  await F.path(1, [[sl.x, sl.z + 0.6]], 800);     // finger onto the slice and rest there: grab
  await t.wait(1500);
  console.log('blue holds', await t.page.evaluate(() => __gk.cooks[1].grab?.prop.def.name));
  await F.path(1, [[13.2, -3.6], [12.8, -0.8], [7.2, -0.8], [6.4, 3.6]], 9000);   // carry it round to the toaster
  console.log('blue arrived', await F.arrive(1, 1.2, 12000), await F.cookPos(1)); await t.wait(800);
  await F.lift(1); await t.wait(1500);
  await log('dropped by toaster'); await shot('toaster');
  await F.path(1, [[2.6, 2.6]], 1500); await F.lift(1);   // blue steps aside
  console.log('egg now', await t.page.evaluate(() => { const p = __gk.egg().body.translation(); return [p.x, p.z].map(v => v.toFixed(2)).join(','); }));
  await F.path(0, [[1.6, 2.8], [5.2, 3.2], [5.4, 4.5]], 6000);   // red hops onto the toaster lever
  await t.wait(1500); await shot('lever');
  console.log('red', await t.page.evaluate(() => { const c = __gk.cooks[0], p = c.pos; return [p.x.toFixed(2), p.z.toFixed(2), c.groundY.toFixed(2), c.grab?.prop.def.name]; }));
  await F.liftAll();
  await log('toasting');
  await t.wait(6500);
  await log('popped'); await shot('popped');
}
// 3. butter: red fetches the butter from its dish and drags it across the toast
if (ONLY === 'all' || ONLY.includes('butter')) {
  await t.wait(2000);
  let toast = (await S()).slices[0];
  console.log('toast at', JSON.stringify(toast));
  const b = await t.page.evaluate(() => { const p = __gk.props.find(p => p.def.name === 'butter').body.translation(); return [p.x, p.z]; });
  await F.path(0, [[b[0] + 1.6, b[1] - 1.8], [b[0] + 0.2, b[1] - 0.6]], 3500);
  await t.wait(1500);
  console.log('red holds', await t.page.evaluate(() => __gk.cooks[0].grab?.prop.def.name));
  // scrub back and forth over the toast, following it if it slides
  for (const o of [[-0.6, 2.6], [-1.2, 0.4], [1.2, 0], [-1.2, -0.6], [1.2, 0.8], [0, -1], [-1, 1], [1, -0.6]]) {
    const c = (await S()).slices[0]; await F.path(0, [[c.x + o[0], c.z + o[1]]], 1500);
  }
  await t.wait(500);
  const c = (await S()).slices[0]; await F.path(0, [[c.x - 3.5, c.z + 3.0]], 2500);   // take the butter away again
  await F.liftAll(); await t.wait(800);
  await log('buttered'); await shot('butter');
}
// 4. the egg: put in the spoon (carrying it was tested in 0.1), blue stomps the handle, then hops on the pan handle
if (ONLY === 'all' || ONLY.includes('egg')) {
  await t.page.evaluate(() => { const e = __gk.egg(), B = __gk.BOWL; e.body.setTranslation({ x: B.x, y: B.y + 1.4, z: 0 }, true); e.body.setLinvel({ x: 0, y: 0, z: 0 }, true); e.safe = 2; });
  await t.wait(2000);
  await F.path(1, [[-1.0, -2.6], [-5.4, -1.6], [-6.4, 0.0]], 6000);
  await t.wait(2000); await F.liftAll();
  await log('launched'); console.log('egg', await t.page.evaluate(() => { const e = __gk.egg(); const p = e.alive ? e.body.translation() : {}; return JSON.stringify([e.alive, p.x, p.y, p.z, __gk.SP.state, __gk.cooks[1].pos.x, __gk.cooks[1].pos.z]); }));
  await t.wait(9000);                                // fry until it looks done
  await log('frying');
  await F.path(1, [[-8.0, -2.4], [-10.0, -3.95]], 4000);   // the pan handle pad
  for (let i = 0; i < 10; i++) { await t.wait(250); console.log('  fe', await t.page.evaluate(() => { const f = __gk.friedEgg, pl = __gk.props.find(p => p.def.name === 'plate').body.translation(); const p = f?.alive ? f.body.translation() : null; return JSON.stringify([p && [p.x, p.y, p.z].map(v => +v.toFixed(2)), [pl.x, pl.z].map(v => +v.toFixed(2)), __gk.cooks.map(c => [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)))]); })); }
  await F.liftAll();
  await log('flipped'); await shot('flip');
  console.log('fried egg', await t.page.evaluate(() => { const f = __gk.friedEgg; if (!f?.alive) return 'none'; const p = f.body.translation(); return [p.x, p.y, p.z].map(v => v.toFixed(2)).join(','); }));
}
// 5. the toast goes on the plate, then the bell
if (ONLY === 'all' || ONLY.includes('serve')) {
  let toast = (await S()).slices[0];
  await F.path(0, [[toast.x + 1.4, toast.z - 1.4], [toast.x + 0.2, toast.z - 0.3]], 3000);
  await F.arrive(0, 2.2, 8000); await t.wait(1500);
  console.log('red holds', await t.page.evaluate(() => __gk.cooks[0].grab?.prop.def.name));
  const pl = await t.page.evaluate(() => { const p = __gk.props.find(p => p.def.name === 'plate').body.translation(); return [p.x, p.z]; });
  await F.path(0, [[4.0, -1.8], [-4.4, -1.8], [-4.4, -5.6], [pl[0] + 2.4, pl[1] + 0.3]], 9000);
  console.log('red arrived', await F.arrive(0, 1.2, 12000)); await t.wait(1500); await F.liftAll(); await t.wait(1500);
  await log('plated'); await shot('plated');
  await F.path(1, [[-6.0, 2.0], [-7.2, 4.4]], 5000);
  await t.wait(2000); await F.liftAll();
  await t.wait(3000); await shot('served');
  await log('served');
  await t.wait(4000); await shot('summary');
  console.log('summary', await t.page.evaluate(() => document.querySelector('#summary')?.innerText.replace(/\s+/g, ' ')));
}
console.log('errors', t.errors().slice(0, 3), t.errors().length);
await t.browser.close();
