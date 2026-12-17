// Both players at once: Red grills a patty (grill flip minigame in the bottom half) and builds a Dragon Burger;
// Blue fills a Fizzy Potion (stir minigame in the top half). Fingers only.
import { open } from './lib.mjs';
import { hands, st } from './drive.mjs';
const t = await open({ w: 1180, h: 820 });
const h = hands(t);
await t.wait(2000);
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
const barW = (who) => t.page.evaluate(w => { const b = document.querySelector(`.mg-ui.${w} .mg-bar b`); return b ? parseFloat(b.style.width) : null; }, who);
// Red: patty crate, then round the table to the grill
await h.walk(1, 0, -2.4, 6.0); await h.moveTo(1, -2.4, 7.0, 200); await t.wait(900);
// Blue: bottle crate is on Red's side; go round the table
await h.walk(2, 1, 4.6, 0); await h.walk(2, 1, 6.9, 6.0); await h.moveTo(2, 6.9, 7.0, 200); await t.wait(900);
log('held', (await st(t)).cooks.map(c => c.held));
await h.walk(1, 0, -4.2, 0.5); await h.walk(1, 0, -5.2, -6.6); await t.wait(300); await h.up(1);
let s = await st(t); log('red put patty', s.grill, s.games, s.split);
await t.wait(800);
await t.page.screenshot({ path: '/tmp/f_split1.png' });
// Red's half is the bottom: tap to wake, then flip twice when the bar is in the green zone
const tapRed = () => h.tapScreen(5, 590, 720);
await tapRed();
for (let side = 0; side < 2; side++) {
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) { const w = await barW('red'); if (w !== null && w > 50 && w < 62) break; await t.wait(60); }
  log('flip at', await barW('red')); await tapRed(); await t.wait(700);
}
// meanwhile Blue walks to the fountain
await h.walk(2, 1, 4.6, 0); await h.walk(2, 1, 5.2, -6.6); await t.wait(300); await h.up(2);
await t.wait(800);
s = await st(t); log('blue at fountain', s.fountain, s.games, s.split);
await t.page.screenshot({ path: '/tmp/f_split2.png' });
// Blue's half is the top: stir in circles round its middle
const cx = 590, cy = 205, R = 110;
await h.downScreen(6, cx + R, cy);
for (let i = 0; i < 160; i++) { const a = i * 0.25; await h.moveScreen(6, cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.8); await t.wait(30); if (i % 20 === 0 && !(await st(t)).games.blue) break; }
await h.up(6);
await t.wait(1500);
s = await st(t); log('after games', { grill: s.grill, fountain: s.fountain, games: s.games, split: s.split });
log('gameLog', await t.page.evaluate(() => __gk.gameLog()));
// Red: a bun on the assembly table, then the grilled patty on top
let c = await h.cook(0); await h.down(1, c.x, c.z);
await h.walk(1, 0, -4.2, 2); await h.walk(1, 0, -6.9, 6.0); await h.moveTo(1, -6.9, 7.0, 200); await t.wait(900);
await h.walk(1, 0, -1.9, 1.6); await h.moveTo(1, -1.9, 0, 200); await t.wait(300); await h.up(1);
c = await h.cook(0); await h.down(1, c.x, c.z);
await h.walk(1, 0, -4.2, -2); await h.walk(1, 0, -5.2, -6.0); await h.moveTo(1, -5.2, -6.95, 200); await t.wait(900);
log('red holds', (await st(t)).cooks[0].held);
await h.walk(1, 0, -1.9, -1.6); await h.moveTo(1, -1.9, 0, 200); await t.wait(300); await h.up(1);
await t.wait(500);
s = await st(t); log('island', s.items.filter(i => i.slot && i.slot.startsWith('island')));
// serve whoever wants a burger / potion
for (const [i, kind, id] of [[0, 'burger', 1], [1, 'potion', 2]]) {
  s = await st(t);
  const it = s.items.find(x => x.kind === kind && x.state !== 'held');
  const cu = s.customers.find(x => x.state === 'waiting' && x.need.includes(kind));
  if (!it || !cu) { log('skip', kind, !!it, !!cu); continue; }
  c = await h.cook(i); await h.down(id, c.x, c.z);
  await h.walk(id, i, it.x + (i ? 0.5 : -0.5), it.z + (it.z < -5 ? 1.3 : 1.5)); await h.moveTo(id, it.x, it.z, 200); await t.wait(900);
  const tx = cu.where === 'drive' ? 11 : -11, tz = cu.where === 'drive' ? 0 : [-4.3, 0, 4.3][cu.spot];
  await h.walk(id, i, tx > 0 ? 4 : -4, 2.5);
  await h.walk(id, i, tx, tz); await t.wait(400); await h.up(id); await t.wait(1200);
}
s = await st(t);
log('end', { served: s.served, coins: s.coins, tips: s.tips, customers: s.customers.map(c => [c.race, c.where, c.state, c.need]) });
log('anims', await t.page.evaluate(() => __gk.anims().map(a => [...new Set(a.log.map(l => l.state))])));
console.log(s.served >= 2 ? 'PASS' : 'CHECK', 'errors', t.errors());
await t.browser.close();
