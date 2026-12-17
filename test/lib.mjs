import puppeteer from 'puppeteer-core';
export async function open({ w = 1180, h = 820, start = true } = {}) {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${w},${h}`] });
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' ' + (e.stack||'').split('\n').slice(1,14).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.goto((process.env.GK_URL || 'http://localhost:4173/') + (process.env.Q || ''));
  try { await page.waitForFunction(() => window.__gk, { timeout: 40000 }); } catch (e) { console.log(errors); throw e; }
  if (start) { await page.click('#start'); }
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id, radiusX: 8, radiusY: 8, force: 1 })) });
  const scr = (x, y, z) => page.evaluate((x, y, z) => __gk.toScreen(x, y, z), x, y, z);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  return { browser, page, cdp, touch, scr, wait, errors: () => errors.filter(e => !/fonts|404|ERR_TUNNEL|net::/.test(e)) };
}
export async function multiDrag(t, paths, ms = 2000, hold = true, y = 0.9) {
  const steps = Math.max(2, Math.round(ms / 50));
  const pts = async k => Promise.all(paths.map(async (p, i) => {
    const f = k / steps * (p.length - 1), a = Math.min(p.length - 2, Math.floor(f)), u = f - a;
    const x = p[a][0] + (p[a + 1][0] - p[a][0]) * u, z = p[a][1] + (p[a + 1][1] - p[a][1]) * u;
    const s = await t.scr(x, y, z); return { x: s.x, y: s.y, id: i + 1 };
  }));
  await t.touch('touchStart', await pts(0));
  for (let k = 1; k <= steps; k++) { await t.touch('touchMove', await pts(k)); await t.wait(50); }
  if (!hold) await t.touch('touchEnd', []);
  return pts;
}
