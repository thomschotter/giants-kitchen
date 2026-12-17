import { open } from './lib.mjs';
const t = await open({ start: process.argv[2] !== 'title' });
await t.wait(3000);
await t.page.screenshot({ path: '/tmp/v01.png' });
console.log(await t.page.evaluate(() => [__gk.info(), __gk.quality.fps.toFixed(1)]));
console.log(t.errors().slice(0,3), t.errors().length);
await t.browser.close();
