// Finger-only mess check: (1) Red carries the butter across the bare table, a butter smear appears, and Blue skating
// over it slips. (2) Blue runs into the salt shaker, it topples and spills. (3) Red drags the pepper shaker, it tips over.
import { open } from './lib.mjs';
import { fingers } from './fingers.mjs';
const t = await open({ w: 900, h: 620 });
const F = fingers(t);
await t.wait(5000);
const M = () => t.page.evaluate(() => __gk.mess());
const pos = n => t.page.evaluate(n => { const p = __gk.props.find(p => p.def.name === n && p.alive).body.translation(); return [p.x, p.y, p.z]; }, n);
const upY = n => t.page.evaluate(n => { const r = __gk.props.find(p => p.def.name === n && p.alive).body.rotation(); return +(1 - 2 * (r.x * r.x + r.z * r.z)).toFixed(2); }, n);
// 1. butter trail
const b = await pos('butter');
await F.path(0, [[b[0] + 1.6, b[2] - 1.8], [b[0] + 0.3, b[2] - 0.6]], 2500);
await F.arrive(0, 2.2, 6000); await t.wait(1500);
console.log('red holds', await t.page.evaluate(() => __gk.cooks[0].grab?.prop.def.name));
await F.path(0, [[1.5, 3.8], [-1.5, 1.5], [-4.5, 1.2]], 4000); await t.wait(800);
const m1 = await M();
console.log('butter spots', m1.live.butter ?? 0, 'spots', JSON.stringify(m1.spots.filter(s => s.kind === 'butter')));
const spot = m1.spots.find(s => s.kind === 'butter');
await F.lift(0); await t.wait(500); await F.path(0, [[2.5, 1.5]], 1500); await F.lift(0);
// Blue runs across the smear
for (let k = 0; spot && k < 3 && (await M()).slips === 0; k++) {
  // Blue backs off to one side of the smear, then runs straight across it
  await F.path(1, [[spot.x + 2.5, spot.z - 2.2]], 2000); await F.arrive(1, 1.0, 8000); await t.wait(400);
  await F.path(1, [[spot.x, spot.z], [spot.x - 2.5, spot.z + 2.2]], 1400); await t.wait(1200);
}
await F.lift(1); await t.wait(500);
const m2 = await M();
console.log('slips', m2.slips);
// 2. Blue runs into the salt shaker (up to 3 tries: back off, then run at it with the finger past it)
let tries = 0;
for (; tries < 3 && (await upY('salt shaker')) > 0.7; tries++) {
  const s = await pos('salt shaker');
  await F.path(1, [[-4.0, 1.0], [-6.6, 2.2], [s[0] + 3.2, s[2] - 0.6]], 2500); await F.arrive(1, 1.0, 8000); await t.wait(600);
  await F.path(1, [[s[0] - 3.0, s[2] + 0.3]], 900); await t.wait(1500);
  await F.lift(1); await t.wait(300);
}
await t.wait(3500);
const m3 = await M();
console.log('salt up', await upY('salt shaker'), 'runs', tries, 'salt spots', m3.live.salt ?? 0);
// 3. Red grabs the pepper shaker and pulls it
await F.liftAll(); await t.wait(500);
const pp = await pos('pepper shaker'); console.log('pepper at', pp.map(a => a.toFixed(1)), 'red at', JSON.stringify(await F.cookPos(0)));
await F.path(0, [[-3.5, 1.2], [-8.8, 2.6], [pp[0] + 0.4, pp[2] - 1.9]], 4000); await F.arrive(0, 1.0, 8000); await F.path(0, [[pp[0] + 0.2, pp[2] - 1.0]], 800); await t.wait(1800);
console.log('red holds', await t.page.evaluate(() => __gk.cooks[0].grab?.prop.def.name));
await F.path(0, [[pp[0] + 2.3, pp[2] - 2.8]], 1500); await t.wait(4000);
const m4 = await M();
console.log('pepper up', await upY('pepper shaker'), 'salt/pepper spots', m4.live.salt ?? 0, 'giant', JSON.stringify((await t.page.evaluate(() => __gk.giantLog())).map(r => r.event + ':' + r.line)));
const ok = (m1.live.butter ?? 0) > 0 && m2.slips > 0 && (m3.live.salt ?? 0) > 0;
console.log(ok ? 'PASS' : 'FAIL', 'errors', t.errors().slice(0, 3), t.errors().length);
await t.browser.close();
