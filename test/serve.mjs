// Stage test for the end of the Giant Breakfast: pan flip onto the plate, toast on the plate, bell, verdict, summary.
// Setup is placed directly (the egg dropped into the pan, a buttered golden slice set on the plate) so only
// the hops on the pan handle and the bell are driven by fingers. The spoon launch and carrying are covered elsewhere.
import { open } from './lib.mjs';
import { fingers } from './fingers.mjs';
const t = await open({ w: 900, h: 620 });
const F = fingers(t);
const S = () => t.page.evaluate(() => __gk.stations());
const log = async k => { const s = await S(); console.log(k, JSON.stringify({ r: s.recipe, pan: s.pan, plate: s.plate, serving: s.serving })); return s; };
await t.wait(5000);
await t.page.evaluate(() => { const e = __gk.egg(), P = __gk.PAN; e.body.setTranslation({ x: P.x, y: P.y + 1.5, z: P.z }, true); e.body.setLinvel({ x: 0, y: -2, z: 0 }, true); });
await t.wait(1500);
await log('in pan');
for (let i = 0; i < 25; i++) { await t.wait(1000); const s = await S(); if (s.pan.stage === 'perfect') break; }
await t.wait(1500);
await log('frying');
await F.path(1, [[-6.0, -2.6], [-8.0, -2.8], [-10.0, -3.95]], 4000);
await t.wait(2500); console.log('blue', await t.page.evaluate(() => { const c = __gk.cooks[1], p = c.pos; return [p.x, p.y, p.z, c.groundY, c.grab?.prop.def.name, c.tumble].map(v => typeof v === 'number' ? +v.toFixed(2) : v); })); await F.liftAll(); await t.wait(2000);
await log('flipped'); await t.page.screenshot({ path: '/tmp/sv-flip.png' });
await F.path(1, [[-6.0, -2.0]], 2000); await F.liftAll();
await t.page.evaluate(() => { const P = __gk.PLATE, s = __gk.makeSlice(4, P.x + 0.4, 1.6, P.z + 0.3); __gk.setToast(s, 1); s.def.data.butter[0].fill(1); s.def.data.butter[1].fill(1); s.body.setAngvel({ x: 0, y: 0, z: 0 }, true); s.body.setLinvel({ x: 0, y: 0, z: 0 }, true); const q = Math.SQRT1_2; s.body.setRotation({ x: 0, y: 0, z: q, w: q }, true); });
await t.wait(2500);
await log('plated'); await t.page.screenshot({ path: '/tmp/sv-plated.png' });
await F.path(1, [[-6.0, 2.0], [-7.2, 4.4]], 4000);
await t.wait(2000); await F.liftAll();
await t.wait(3000); await t.page.screenshot({ path: '/tmp/sv-served.png' });
await log('served');
await t.wait(4500); await t.page.screenshot({ path: '/tmp/sv-summary.png' });
console.log('summary', await t.page.evaluate(() => document.querySelector('#summary')?.innerText.replace(/\s+/g, ' ')));
console.log('errors', t.errors().slice(0, 3), t.errors().length);
await t.browser.close();
