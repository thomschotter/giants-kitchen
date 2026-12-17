// Red picks up the butter and flicks it toward Blue, whose finger is down: Blue should catch it.
import { open } from './lib.mjs';
import { fingers } from './fingers.mjs';
const t = await open({ w: 900, h: 620 });
const F = fingers(t);
await t.wait(5000);
const st = () => t.page.evaluate(() => ({ cooks: __gk.cooks.map(c => [+c.pos.x.toFixed(1), +c.pos.z.toFixed(1), c.grab?.prop.def.name ?? null]), tosses: __gk.tosses(), mess: __gk.mess() }));
const b = await t.page.evaluate(() => { const p = __gk.props.find(p => p.def.name === 'butter').body.translation(); return [p.x, p.z]; });
await F.path(0, [[b[0] + 1.6, b[1] - 1.8], [b[0] + 0.2, b[1] - 0.6]], 3000);
await F.arrive(0, 2.2, 6000); await t.wait(1500);
console.log('red holds', JSON.stringify((await st()).cooks[0]));
// blue stands a few units away with a finger down
await F.path(1, [[b[0] + 0.5, b[1] - 6.5]], 3000);
await F.arrive(1, 1.0, 8000);
// red: short fast flick toward blue, then lift
const r = (await st()).cooks[0], bl = (await st()).cooks[1];
const dx = bl[0] - r[0], dz = bl[1] - r[1], d = Math.hypot(dx, dz);
await F.flick(0, dx / d * 3, dz / d * 3);
await t.wait(100);
console.log('ctrl after lift', await t.page.evaluate(() => [__gk.cooks.map(c => c.ctrl)]));
await t.wait(2000);
console.log('after toss', JSON.stringify(await st()));
console.log('giant', JSON.stringify(await t.page.evaluate(() => __gk.giantLog())));
console.log('anims', JSON.stringify(await t.page.evaluate(() => __gk.anims().map(a => [...new Set(a.log.map(l => l.state))]))));
console.log('errors', t.errors().slice(0, 3), t.errors().length);
await t.browser.close();
