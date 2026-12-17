// Red picks up a moon bun and flicks it toward Blue, whose finger is down: Blue catches it.
import { open } from './lib.mjs';
import { hands, st } from './drive.mjs';
const t = await open({ w: 1180, h: 820 });
const h = hands(t);
await t.wait(2000);
await h.walk(1, 0, -6.9, 6.0); await h.moveTo(1, -6.9, 7.0, 200); await t.wait(900);
await h.walk(1, 0, -5, 3);
// Blue comes over to the left side of the table and keeps a finger down
await h.walk(2, 1, -5, -3);
const r = await h.cook(0), b = await h.cook(1);
console.log('red', r, 'blue', b, 'held', (await st(t)).cooks.map(c => c.held));
// flick: three quick moves toward Blue, then lift
const p = h.pos.get(1), s2 = await t.page.evaluate(([x, z]) => __gk.toScreen(x, 0.7, z), [b.x, b.z]);
await h.flick(1, p.x + (s2.x - p.x) / 3, p.y + (s2.y - p.y) / 3);
await t.wait(1500);
const s = await st(t);
console.log(JSON.stringify(await t.page.evaluate(() => __gk.release())), JSON.stringify(s.cooks.map(c => c.held)), JSON.stringify((await t.page.evaluate(() => __gk.actions())).slice(-3)));
console.log(s.cooks[1].held === 'bun' ? 'PASS' : 'FAIL', 'errors', t.errors());
await t.browser.close();
