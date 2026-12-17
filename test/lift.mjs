// Blue hops onto the brass pad and stays; Red walks onto the lift platform and rides up to the garnish shelf,
// picks up the parsley and flicks it down toward Blue. Blue steps off: the lift sinks.
import { open } from './lib.mjs';
import { fingers } from './fingers.mjs';
const t = await open({ w: 900, h: 620 });
const F = fingers(t);
await t.wait(5000);
const L = () => t.page.evaluate(() => __gk.lift());
const C = () => t.page.evaluate(() => __gk.cooks.map(c => [+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2), c.grab?.prop.def.name ?? null]));
console.log('start', JSON.stringify(await L()), JSON.stringify(await C()));
await F.path(0, [[-2.5, 0], [-3.0, -5.8], [-1.55, -6.4], [-1.55, -7.9]], 5500);
await F.arrive(0, 0.6, 8000); await t.wait(800);
console.log('red on lift', JSON.stringify(await L()), JSON.stringify((await C())[0]));
await F.path(1, [[0.3, -6.0]], 2000);
await F.arrive(1, 0.8, 6000); await t.wait(3500);
console.log('blue on pad', JSON.stringify(await L()), JSON.stringify((await C())[1]));
// red reaches over to the parsley
const pz = await t.page.evaluate(() => { const p = __gk.props.find(p => p.def.name === 'parsley').body.translation(); return [p.x, p.y, p.z]; });
await F.path(0, [[pz[0] + 0.3, pz[2]]], 1500, 4.1);
for (let i = 0; i < 9; i++) { await t.wait(200); if (process.env.DBG) console.log(JSON.stringify(await t.page.evaluate(() => { const c = __gk.cooks[0], p = __gk.props.find(p => p.def.name === 'parsley').body.translation(); return [c.pos.x.toFixed(2), c.pos.y.toFixed(2), c.pos.z.toFixed(2), c.target.x.toFixed(2), c.target.z.toFixed(2), c.aimProp?.def.name, c.aimT.toFixed(2), c.aimSpeed.toFixed(2), c.grounded, c.hopCD, p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2)]; }))); }
console.log('red at shelf', JSON.stringify((await C())[0]));
await F.flick(0, 3, 2.4);
await t.wait(2500);
console.log('after flick', JSON.stringify(await L()), JSON.stringify(await C()), JSON.stringify(await t.page.evaluate(() => __gk.tosses())));
await F.lift(1); await F.path(1, [[2, -2]], 1500); await t.wait(4000);
console.log('blue off', JSON.stringify(await L()), JSON.stringify(await C()));
const fin = await L(), tl = await t.page.evaluate(() => __gk.tosses());
const ok = fin.rides >= 1 && tl.some(x => x.prop === 'parsley') && fin.y < 0.3 && !fin.held;
console.log(ok ? 'PASS' : 'FAIL', 'rides', fin.rides, 'parsley tossed', tl.some(x => x.prop === 'parsley'), 'lift back down', fin.y);
console.log('giant', JSON.stringify(await t.page.evaluate(() => __gk.giantLog())));
console.log('errors', t.errors().slice(0, 3), t.errors().length);
await t.browser.close();
