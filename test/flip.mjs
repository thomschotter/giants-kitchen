// Repeats the pan flip N times (egg dropped into the pan, Blue hops on the handle pad) and reports where the fried egg lands.
import { open } from './lib.mjs';
import { fingers } from './fingers.mjs';
const t = await open({ w: 900, h: 620 });
const F = fingers(t);
await t.wait(5000);
const N = +(process.env.N || 4);
let ok = 0;
for (let k = 0; k < N; k++) {
  await t.page.evaluate(() => { const e = __gk.egg(), P = __gk.PAN; if (!e.alive) e.spawn(false); e.body.setTranslation({ x: P.x, y: P.y + 1.5, z: P.z }, true); e.body.setLinvel({ x: 0, y: -2, z: 0 }, true); });
  await t.wait(6500);
  const on = await t.page.evaluate(() => __gk.fry.on);
  await F.path(1, [[-6.0, -2.6], [-8.0, -2.8], [-10.0, -3.95]], 3000);
  const tr = [];
  for (let i = 0; i < 14; i++) { await t.wait(250); tr.push(await t.page.evaluate(() => { const f = __gk.friedEgg; const p = f?.alive ? f.body.translation() : null; return p ? [p.x, p.y, p.z].map(v => +v.toFixed(1)).join(',') : '-'; })); }
  await F.liftAll(); await t.wait(1000);
  const plate = await t.page.evaluate(() => __gk.stations().plate.items);
  if (plate.includes('fried egg')) ok++;
  console.log(k, 'fry was on', on, 'plate', plate, 'path', tr.filter((v, i) => i % 2 === 0).join(' | '));
  await F.path(1, [[-6.0, -2.0]], 1500); await F.liftAll();
  await t.page.evaluate(() => { const f = __gk.friedEgg; if (f?.alive) f.remove(); });
}
console.log('landed on plate', ok, 'of', N, 'errors', t.errors().length);
await t.browser.close();
