// Optional real-browser checks: node tests/browser-smoke.cjs
// Requires Playwright and its Chromium, or CHROME_PATH pointing to installed Chrome.
// Uses an isolated temporary browser context. Never reads the user's API keys/profile.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..');
const source = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8'), source);
const workerLesson = source.window.lessons.find(l => l.id === 'mdn-web-workers-atomics');
const workerCode = workerLesson.sections[0].code.split('// main.js')[0];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const assets = new Set(['index.html', 'app.js', 'data.js', 'style.css', 'sw.js', 'theme.js', 'scope-demo.js', 'truthy-demo.js', 'manifest.webmanifest', 'favicon.ico', 'favicon.png', ...fs.readdirSync(path.join(ROOT, 'icons')).map(f => 'icons/' + f)]);
const server = http.createServer((req, res) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (file === '__qa-worker.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(workerCode); }
  if (!assets.has(file)) { res.writeHead(404); return res.end('Not found'); }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(path.join(ROOT, file)));
});

(async () => {
  let browser;
  try {
    const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const url = `http://127.0.0.1:${server.address().port}/`;
    browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const screenshots = fs.mkdtempSync(path.join(os.tmpdir(), 'calljs-visual-'));
    await page.goto(url);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 812 });
      for (const route of ['', 'roadmap', 'core-pass-by-ref-deep', 'mdn-web-workers-atomics', 'interview', 'lab', 'ai']) {
        await page.goto(url + '#' + route);
        await page.waitForFunction(() => document.querySelector('#content')?.textContent.length > 0);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        assert.equal(overflow, false, `${width}px #${route} overflow`);
        await page.screenshot({ path: path.join(screenshots, `${width}-${route || 'home'}.png`) });
      }
    }
    await page.goto(url + '#interview/strings');
    const q = source.window.interviewQuestions.find(q => q.id === 'q-strings-2');
    await page.locator(`#${q.id} [data-o="${q.answer}"]`).click();
    assert.match(await page.locator(`#${q.id} .feedback`).innerText(), /To‘g‘ri!/);
    await page.reload();
    assert.match(await page.locator(`#${q.id} .feedback`).innerText(), /To‘g‘ri!/);
    await page.goto(url + '#core-pass-by-ref-deep');
    await page.locator('#mark-done').click();
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('#mark-done');
    assert.match(await page.locator('#mark-done').innerText(), /O‘qilgan/);
    assert.equal(await page.locator('#lesson-list button').count(), 87);
    await page.goto(url + '#lab/lab-async-await-order');
    assert.ok(await page.locator('.lab-practice').count() >= 2);
    await context.setOffline(false);
    await page.reload();
    const workerResult = await page.evaluate(async () => {
      const run = (value, expectError = false) => new Promise((resolve, reject) => {
        const w = new Worker('./__qa-worker.js', { type: 'module' });
        const timeout = setTimeout(() => { w.terminate(); reject(Error('Worker timeout')); }, 5000);
        const finish = result => { clearTimeout(timeout); w.terminate(); resolve(result); };
        w.onmessage = e => finish(e.data);
        w.onerror = e => { e.preventDefault(); if (expectError) finish('error-handled'); else { clearTimeout(timeout); w.terminate(); reject(Error(e.message)); } };
        w.postMessage(value);
      });
      return [await run(21), await run('invalid', true)];
    });
    assert.deepEqual(workerResult, [42, 'error-handled']);
    const shared = await page.evaluate(async () => {
      if (!crossOriginIsolated) throw Error('Isolation headers not applied');
      const code = `onmessage = e => {
        if (e.data.shared) {
          const view = new Int32Array(e.data.shared);
          for (let i = 0; i < 10000; i++) Atomics.add(view, 0, 1);
          postMessage('done');
        } else postMessage(e.data.buf.byteLength);
      };`;
      const workerUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const workers = [];
      const execute = (data, transfer = []) => new Promise((resolve, reject) => {
        const w = new Worker(workerUrl); workers.push(w);
        const timeout = setTimeout(() => { w.terminate(); reject(Error('Atomics timeout')); }, 5000);
        w.onmessage = e => { clearTimeout(timeout); w.terminate(); resolve(e.data); };
        w.onerror = e => { clearTimeout(timeout); w.terminate(); reject(Error(e.message)); };
        w.postMessage(data, transfer);
      });
      try {
        const sab = new SharedArrayBuffer(4);
        await Promise.all([execute({ shared: sab }), execute({ shared: sab })]);
        const buf = new ArrayBuffer(16);
        const received = await execute({ buf }, [buf]);
        return [Atomics.load(new Int32Array(sab), 0), buf.byteLength, received];
      } finally { workers.forEach(w => w.terminate()); URL.revokeObjectURL(workerUrl); }
    });
    assert.deepEqual(shared, [20000, 0, 16]);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status: 'passed', layouts: 14, offlineReload: true, savedAnswer: true, workerResult, shared, screenshots, liveAI: 'not tested' }, null, 2));
  } finally {
    if (browser) await browser.close();
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
