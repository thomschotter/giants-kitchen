import { open, multiDrag } from './lib.mjs';
const t = await open();
const dump = () => t.page.evaluate(() => __gk.props.filter(p => p.alive).map(p => { const q = p.body.translation(); return p.def.name + '@' + q.x.toFixed(1) + ',' + q.y.toFixed(1) + ',' + q.z.toFixed(1); }).join(' '));
await t.wait(500); console.log('t0', await dump());
await t.wait(3000); console.log('t3', await dump());
await multiDrag(t, [[[2.2, 4.4], [3.6, 2.4]], [[2.2, -4.4], [3.6, -2.4]]], 1500, true);
await t.wait(800); console.log('walk', await dump());
await t.browser.close();
