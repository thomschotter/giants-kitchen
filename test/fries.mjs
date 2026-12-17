// Red makes Mana Fries for the first customer with fingers only: crate -> cauldron -> wait -> counter.
import { open } from './lib.mjs';
import { hands, st } from './drive.mjs';
const t = await open({ w: 1180, h: 820 });
const h = hands(t);
await t.wait(2500);
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
await h.walk(1, 0, 2.4, 6.0);                 // to the mana root crate
await h.moveTo(1, 2.4, 7.0, 200); await t.wait(900);
log('after crate', (await st(t)).cooks[0]);
await h.walk(1, 0, 4.2, 0.5);                 // round the assembly table
await h.walk(1, 0, 0, -6.6);                  // to the cauldron
await t.wait(400); await h.up(1);
log('in fryer', (await st(t)).fryer);
await t.wait(6800);
log('fryer', (await st(t)).fryer);
const c = await h.cook(0); await h.down(1, c.x, c.z);
await h.moveTo(1, 0, -6.95, 300); await t.wait(900);
log('picked', (await st(t)).cooks[0]);
const cu = (await st(t)).customers.find(c => c.need.includes('fries'));
log('customer', cu);
const z = [-4.3, 0, 4.3][cu.spot];
await h.walk(1, 0, -5, -3.5);
await h.walk(1, 0, -11, z);
await t.wait(500); await h.up(1);
await t.wait(1500);
const s = await st(t);
log('after serve', { served: s.served, coins: s.coins, tips: s.tips, customers: s.customers });
await t.page.screenshot({ path: '/tmp/f_fries.png' });
log('actions', await t.page.evaluate(() => __gk.actions()));
console.log(s.served >= 1 ? 'PASS' : 'FAIL', 'errors', t.errors());
await t.browser.close();
