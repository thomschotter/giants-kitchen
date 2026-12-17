import { open, multiDrag } from './lib.mjs';
const t = await open({ w: 900, h: 620 });
await t.wait(1500);
const cook = i => t.page.evaluate(i => { const c = __gk.cooks[i], p = c.pos; return [p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), c.rescuing ? 'R' : '', c.tumble > 0 ? 'T' : '']; }, i);
// 1. red walks off the near edge of the table
await multiDrag(t, [[[2.2, 4.4], [4.0, 7.0]]], 3000, true);
console.log('edge', JSON.stringify(await cook(0)), JSON.stringify(await t.scr(4, 0.9, 9)));
await t.touch('touchEnd', []);
await t.page.evaluate(() => { const c = __gk.cooks[0]; c.body.setTranslation({ x: 4, y: 1.2, z: 9.8 }, true); c.body.setLinvel({ x: 0, y: 0, z: 3 }, true); });
for (let k = 0; k < 8; k++) { await t.wait(1000); console.log('fall', k, JSON.stringify(await cook(0))); if (k == 2) await t.page.screenshot({ path: '/tmp/rescue.png' }); }
// 2. tomato dropped from high up
const before = await t.page.evaluate(() => __gk.props.filter(p => p.def.name === 'tomato' && p.alive).length);
await t.page.evaluate(() => { const p = __gk.props.find(p => p.def.name === 'tomato' && p.alive); p.body.setTranslation({ x: 6, y: 9, z: 2 }, true); p.body.setLinvel({ x: 0, y: -14, z: 0 }, true); });
await t.wait(1500);
console.log('tomato', before, await t.page.evaluate(() => [__gk.props.filter(p => p.def.name === 'tomato' && p.alive).length, __gk.debris.length]));
await t.page.screenshot({ path: '/tmp/tomato.png' });
await t.wait(6000);
console.log('tomato later', await t.page.evaluate(() => __gk.props.filter(p => p.def.name === 'tomato' && p.alive).length));
// 3. blueberry carried by one cook
await t.page.evaluate(() => { const p = __gk.props.find(p => p.def.name === 'butter'); const q = p.body.translation(); window.__b0 = [q.x, q.z]; });
const b = await t.page.evaluate(() => __b0);
await multiDrag(t, [[[2.2, -4.4], [b[0] + 1.4, b[1] - 1.6]]], 5000, true); await t.wait(1000);
await multiDrag(t, [[[b[0] + 1.4, b[1] - 1.6], [b[0] + 0.3, b[1] - 0.3]]], 1500, true); await t.wait(1500);
console.log('blue holds', await t.page.evaluate(() => __gk.cooks[1].grab?.prop.def.name));
// 4. settings
await t.touch('touchEnd', []);
await t.page.click('#gear'); await t.wait(500);
await t.page.screenshot({ path: '/tmp/settings.png' });
await t.page.evaluate(() => { const z = document.querySelector('#s-zoom'); z.value = '1.5'; z.dispatchEvent(new Event('input', { bubbles: true })); });
await t.page.click('#s-done'); await t.wait(500);
console.log('saved', await t.page.evaluate(() => localStorage.getItem('giants-kitchen:v1')));
console.log(await t.page.evaluate(() => __gk.quality.fps.toFixed(1)), t.errors().slice(0, 3), t.errors().length);
await t.browser.close();
