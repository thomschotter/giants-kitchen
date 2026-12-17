// The shift closes at the end of the night and the summary card appears once nobody is waiting.
import { open } from './lib.mjs';
const t = await open({ w: 1180, h: 820 });
await t.page.evaluate(() => { __gk.shift.nextCounter = 99; __gk.setShiftTime(298); });
await t.wait(5000);
const s = await t.page.evaluate(() => ({ st: __gk.state(), sum: !document.getElementById('summary').classList.contains('gone'), text: document.querySelector('#summary .sum-body').innerText }));
console.log(JSON.stringify({ done: s.st.done, customers: s.st.customers.length, summary: s.sum, text: s.text.slice(0, 200) }));
await t.page.screenshot({ path: '/tmp/f_sum.png' });
console.log(s.sum && s.st.done ? 'PASS' : 'FAIL', 'errors', t.errors());
await t.browser.close();
