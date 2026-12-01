'use strict';
const results = document.querySelector('#results');
const runButton = document.querySelector('#run');
function report(status, title, detail) {
  const li = document.createElement('li');
  li.textContent = `${status}: ${title} — ${detail}`;
  results.append(li);
}
function workerTask(code, payload, transfer = [], expectError = false) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const worker = new Worker(url, { type: 'module' });
    const finish = (error, value) => {
      clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(url);
      error ? reject(error) : resolve(value);
    };
    const timer = setTimeout(() => finish(new Error('Worker 5 soniyada javob bermadi')), 5000);
    worker.onmessage = e => finish(expectError ? new Error('Kutilgan xato chiqmadi') : null, e.data);
    worker.onerror = e => { e.preventDefault(); finish(expectError ? null : new Error(e.message), e.message); };
    try { worker.postMessage(payload, transfer); } catch (error) { finish(error); }
  });
}
runButton.onclick = async () => {
  runButton.disabled = true;
  results.replaceChildren();
  if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    report('STOP', 'Lokal muhit', 'Bu tekshiruv localhost uchun.'); runButton.disabled = false; return;
  }
  const lessonCode = window.lessons.find(l => l.id === 'mdn-web-workers-atomics').sections[0].code;
  const workerCode = lessonCode.split('// main.js')[0];
  const check = async (title, task) => {
    try { report('PASS', title, await task()); }
    catch (error) { report('FAIL', title, error.message); }
  };
  await check('Darsdagi Worker: postMessage va cleanup', async () => {
    const result = await workerTask(workerCode, 21);
    if (result !== 42) throw new Error(`42 o‘rniga ${result}`);
    return '21 yuborildi, 42 olindi; terminate() chaqirildi, Blob URL bo‘shatildi.';
  });
  await check('Darsdagi Worker: xato holati', async () => {
    const message = await workerTask(workerCode, 'invalid', [], true);
    if (!message.includes('Son kerak')) throw new Error(message);
    return 'Son kerak xatosi onerror orqali ushlandi, Worker to‘xtatildi.';
  });
  await check('ArrayBuffer transferi', async () => {
    const buf = new ArrayBuffer(16);
    new Uint8Array(buf)[0] = 42;
    const received = await workerTask('self.onmessage = e => self.postMessage([e.data.byteLength, new Uint8Array(e.data)[0]]);', buf, [buf]);
    if (buf.byteLength !== 0 || received[0] !== 16 || received[1] !== 42) throw new Error('Transfer natijasi mos emas');
    return 'Yuboruvchi: 0 bayt (detached); Worker: 16 bayt, qiymat 42.';
  });
  if (crossOriginIsolated && typeof SharedArrayBuffer === 'function') {
    await check('Ikki Worker va Atomics', async () => {
      const shared = new SharedArrayBuffer(4);
      const code = 'self.onmessage = e => { const v = new Int32Array(e.data); for (let i = 0; i < 10000; i++) Atomics.add(v, 0, 1); self.postMessage("done"); };';
      await Promise.all([workerTask(code, shared), workerTask(code, shared)]);
      const value = Atomics.load(new Int32Array(shared), 0);
      if (value !== 20000) throw new Error(`20000 o‘rniga ${value}`);
      return 'Ikki Worker × 10000 = 20000, yo‘qolgan increment yo‘q.';
    });
  } else report('SKIP', 'Brauzerda SharedArrayBuffer/Atomics', 'crossOriginIsolated=false. Oddiy Python server COOP/COEP headerlarini yubormaydi. tests/browser-smoke.cjs izolyatsiyalangan test serveridan foydalanadi.');
  runButton.disabled = false;
};
