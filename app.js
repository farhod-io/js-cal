const list = document.querySelector('#lesson-list');
const topNav = document.querySelector('#top-nav');
const content = document.querySelector('#content');
const search = document.querySelector('#search');
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rawLessons = window.lessons || [];
const lessonStages = window.lessonStages || [{ title: 'Darslar', ids: rawLessons.map(l => l.id) }];
const lessons = (() => {
  const byId = new Map(rawLessons.map(l => [l.id, l]));
  const ordered = [];
  const seen = new Set();
  for (const stage of lessonStages) {
    for (const id of (stage.ids || [])) {
      const item = byId.get(id);
      if (item && !seen.has(id)) {
        ordered.push(item);
        seen.add(id);
      }
    }
  }
  for (const item of rawLessons) {
    if (!seen.has(item.id)) ordered.push(item);
  }
  return ordered;
})();
const questions = window.interviewQuestions || [];
const labs = window.codeLabs || [];
let interviewTopicFilter = "";
let interviewLevelFilter = "";

// ============================================================
// 1. LOCALSTORAGE: o'qilgan darslar, test natijalari, AI sozlamalari
// ============================================================
const STORAGE_KEY = 'jsdaftar_progress_v1';
const defaultProgress = () => ({
  lessonSteps: {},              // har bir mavzudagi oxirgi ochilgan qadam
  completed: {},                 // { lessonId: true } — foydalanuvchi "o'qilgan" deb belgilagan darslar
  answers: {},                   // { questionId: tanlanganVariantIndex }
  revealed: {},                  // { questionId: true } — tushuntirish ko'rsatilganmi
  ai: { provider: 'gemini', accounts: {} }
});

const AI_PROVIDERS = {
  gemini: { name: 'Gemini', model: 'gemini-3.8-flash', keyPlaceholder: 'AIza...', keyUrl: 'https://aistudio.google.com/apikey' },
  deepseek: { name: 'DeepSeek', model: 'deepseek-flash', keyPlaceholder: 'sk-...', keyUrl: 'https://platform.deepseek.com/api_keys' },
  custom: { name: 'OpenAI-mos API', model: 'gpt-4o-mini', endpoint: 'https://api.openai.com/v1/chat/completions', keyPlaceholder: 'sk-...' }
};

function normalizeAISettings(saved = {}) {
  if (!saved || typeof saved !== 'object') saved = {};
  const accounts = {};
  for (const [id, provider] of Object.entries(AI_PROVIDERS)) {
    const old = saved.accounts?.[id] || (id === 'custom' && !saved.provider ? saved : {});
    accounts[id] = {
      model: typeof old.model === 'string' && old.model ? old.model : provider.model,
      key: typeof old.key === 'string' ? old.key : '',
      endpoint: typeof old.endpoint === 'string' ? old.endpoint : provider.endpoint || ''
    };
  }
  const provider = Object.hasOwn(AI_PROVIDERS, saved.provider) ? saved.provider : (saved.key ? 'custom' : 'gemini');
  return { provider, accounts };
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultProgress(), ai: normalizeAISettings() };
    const p = JSON.parse(raw);
    return {
      lessonSteps: p.lessonSteps && typeof p.lessonSteps === 'object' ? p.lessonSteps : {},
      completed: p.completed || {},
      answers: p.answers || {},
      revealed: p.revealed || {},
      ai: normalizeAISettings(p.ai)
    };
  } catch (e) {
    return { ...defaultProgress(), ai: normalizeAISettings() };
  }
}

const progress = loadProgress();

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch (e) {
    // localStorage o'chirilgan yoki to'la bo'lsa, sayt ishlashda davom etadi.
    return false;
  }
}

// Eski kod bilan moslik: quizState endi progress ichidagi obyektlarga ishora qiladi.
const quizState = {
  get answers() { return progress.answers; },
  set answers(v) { progress.answers = v; saveProgress(); },
  get revealed() { return progress.revealed; },
  set revealed(v) { progress.revealed = v; saveProgress(); }
};

let mode = 'learn'; // 'learn' | 'interview' | 'lab' | 'roadmap' | 'ai'
let aiSession = { questions: [], fromLesson: null };

const isDone = id => !!progress.completed[id];
const doneLessons = () => lessons.filter(l => isDone(l.id));

// ============================================================
// 2. ROUTING
// ============================================================
function route() {
  const raw = decodeURIComponent(location.hash.slice(1));
  const known = ['interview', 'lab', 'roadmap', 'ai', 'practice'];
  const first = raw.split('/')[0];
  const [prefix, value] = known.includes(first) ? [first, raw.slice(first.length + (raw.includes('/') ? 1 : 0))] : ['lesson', raw];
  if (prefix === 'interview') return { view: 'interview', id: value };
  if (prefix === 'practice') return { view: 'practice', id: value };
  if (prefix === 'lab') return { view: 'lab', id: value };
  if (prefix === 'roadmap') return { view: 'roadmap' };
  if (prefix === 'ai') return { view: 'ai' };
  return { view: 'lesson', id: raw };
}

function go(hash) { location.hash = hash; }

function renderNav() {
  const sidebar = list.closest('aside');
  const sidebarScrollTop = sidebar.scrollTop;
  const r = route();
  list.replaceChildren();
  topNav.replaceChildren();
  const home = document.createElement('button');
  home.textContent = '⌂  Boshlanish';
  home.className = r.view === 'lesson' && !r.id ? 'active' : '';
  home.onclick = () => go('');
  topNav.append(home);

  const modes = [
    ['#roadmap', '🗺  Yo‘l xaritasi', r.view === 'roadmap'],
    ['#ai', '🧠  AI test', r.view === 'ai'],
    ['#interview', '🎯  Intervyu testlari', r.view === 'interview'],
    ['#lab', '🔍  Kod o‘qish lab', r.view === 'lab'],
    ['#practice', '✍  Mustaqil tahlil', r.view === 'practice']
  ];
  modes.forEach(([hash, label, active]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = active ? 'active' : '';
    b.onclick = () => go(hash.slice(1));
    topNav.append(b);
  });

  const query = search.value.toLocaleLowerCase();
  const filtered = lessons.filter(l => `${l.title} ${l.question}`.toLocaleLowerCase().includes(query));
  let previousStage;
  filtered.forEach(lesson => {
    const stage = lessonStages.find(group => group.ids.includes(lesson.id));
    if (stage !== previousStage) {
      const heading = document.createElement('p');
      heading.className = 'nav-divider';
      heading.textContent = stage?.title || 'Darslar';
      list.append(heading);
      previousStage = stage;
    }
    const button = document.createElement('button');
    button.textContent = `${lessons.indexOf(lesson) + 1}. ${lesson.title}`;
    button.className = (r.view === 'lesson' && r.id === lesson.id ? 'active ' : '') + (isDone(lesson.id) ? 'done' : '');
    button.onclick = () => go(encodeURIComponent(lesson.id));
    list.append(button);
  });
  if (query && !filtered.length) {
    const message = document.createElement('p');
    message.className = 'empty'; message.textContent = 'Dars topilmadi.'; list.append(message);
  }
  document.querySelector('#count').textContent = `${doneLessons().length}/${lessons.length} o‘qilgan · ${questions.length} test`;
  sidebar.scrollTop = sidebarScrollTop;
}

// ============================================================
// 3. HOME
// ============================================================
function renderHome() {
  const solved = Object.keys(progress.answers).length;
  const correct = questions.filter(q => progress.answers[q.id] === q.answer).length;
  const done = doneLessons().length;
  const pct = Math.round(done / lessons.length * 100);
  content.innerHTML = `<span class="eyebrow">JAVASCRIPT / INTERVYUGA TAYYORGARLIK</span>
  <h1>JavaScript’ni<br>kod o‘qib o‘rgan.</h1>
  <p class="lead">0 dan boshlaysan. Har bir dars: tushuncha → kod → natija. Darsni o‘qib bo‘lgach belgilasan, AI faqat o‘qigan darslaring bo‘yicha test beradi.</p>
  <div class="steps">
    <div><b>01 / O‘rgan</b>Tushunchni oddiy tilda o‘qi.</div>
    <div><b>02 / Belgilash</b>Darsni o‘qib bo‘lgach "O‘qilgan" deb bos.</div>
    <div><b>03 / AI test</b>Faqat tugallangan darslaring bo‘yicha test yech.</div>
  </div>
  <div class="cta-row">
    <button class="cta primary" onclick="location.hash='js-intro'">01 / O‘rganishni boshlash</button>
    <button class="cta" onclick="location.hash='roadmap'">🗺  Yo‘l xaritasi</button>
    <button class="cta" onclick="location.hash='ai'">🧠  AI test</button>
    <button class="cta" onclick="location.hash='interview'">🎯  Barcha testlar</button>
    <button class="cta" onclick="location.hash='lab'">🔍  Kod laboratoriyasi</button>
  </div>
  <section class="card">
    <h2 style="margin-top:0">Sening holating</h2>
    <div class="progress-row"><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><b>${pct}%</b></div>
    <p><b>${done} / ${lessons.length}</b> dars o‘qilgan · <b>${correct} / ${questions.length}</b> test to‘g‘ri · ${solved} ta javob berilgan.</p>
    ${done ? `<p class="note">AI test senga faqat o‘qigan ${done} darsing bo‘yicha savol beradi.</p>` : '<p class="note">Birinchi darsni ochib, o‘qib bo‘lgach “O‘qilgan deb belgilash” tugmasini bos.</p>'}
  </section>
  <section class="card core-reading-intro"><h2 style="margin-top:0">Kodni ko‘rib tushunishni mashq qil</h2>
  <p>Asosiy darslardagi JS core bo‘limlarida qiymat, o‘zgaruvchi, funksiya chaqirishi va bajarilish tartibini kuzatasan. Har birida kodning bajarilish jadvali, uch bosqichli mashq va kod laboratoriyasida izohli misol bor.</p>
  <p>Kod kelganda shu tartibda o‘qi: kirish qiymati va turi → qaysi nom o‘qiladi → qaysi funksiya chaqiriladi → nima qaytadi → qaysi qator davom etadi. Avval taxmin qil, keyin debugger bilan tekshir.</p>
  <a class="cta" href="#expressions-statements">JS core: kodni tushunish</a></section>
  <section class="card"><h2 style="margin-top:0">Nega bu sayt?</h2>
  <p>Intervyuda ko‘pincha kod berishadi va "nima chiqaradi?" deb so‘rashadi. Bu yerda aynan shu ko‘nikma mashq qilinadi: kodni ko‘rganda tushunish va variantlar ichidan to‘g‘risini tanlash.</p></section>
  <p class="note">Har bir dars: savol → tushuntirish → kod → natija → xulosa → mashq.</p>`;
}

// ============================================================
// 4. ROADMAP
// ============================================================
function renderRoadmap() {
  const groups = lessonStages;
  const html = groups.map((g, stageIndex) => `<section class="card"><h2 style="margin-top:0">${escapeHtml(g.title)}${g.optionalAdvanced ? ' <span class="badge">Ixtiyoriy (Advanced)</span>' : ''}</h2><p>${escapeHtml(g.desc)}</p><ol class="roadmap-list" start="${lessons.findIndex(l => l.id === g.ids[0]) + 1}">${g.ids.map(id => {
    const l = lessons.find(x => x.id === id);
    if (!l) return '';
    const qs = questions.filter(q => q.lessonId === id);
    const quizDone = qs.length && qs.every(q => progress.answers[q.id] === q.answer);
    const read = isDone(id);
    const badge = read && quizDone ? '✓ o‘qilgan + test' : read ? '✓ o‘qilgan' : `${qs.length} test`;
    return `<li class="${read ? 'done' : ''}"><a href="#${encodeURIComponent(id)}">${escapeHtml(l.title)}</a> <span class="badge ${read || quizDone ? 'ok' : ''}">${badge}</span></li>`;
  }).join('')}</ol><p><a class="cta" href="#practice/stage-${stageIndex + 1}">Bosqich yakuniy mashqi</a></p>${g.project ? `<div class="stage-project"><b>Mini-loyiha</b><p>${escapeHtml(g.project)}</p></div>` : ''}</section>`).join('');
  content.innerHTML = `<span class="eyebrow">O‘QUV YO‘LI</span><h1>Bosqichma-bosqich.</h1>
  <p class="lead">${lessons.length} mavzu, ${groups.length} bosqich: oddiydan murakkabga. Har bosqich oxirida mini-loyiha qiling. O‘qilgan belgilar asosida AI test yaratiladi.</p>${html}`;
}

// ============================================================
// 5. LESSON — "O'qilgan deb belgilash" tugmasi
// ============================================================
function renderLearningGuide(lesson) {
  const guide = lesson.learningGuide;
  if (!guide) return '';
  const prerequisites = guide.prerequisites.map(id => lessons.find(item => item.id === id)).filter(Boolean);
  return `<div class="card learning-guide">
    <h3>Dars oxirida nima qila olasiz?</h3><p>${escapeHtml(guide.goal)}</p>
    ${prerequisites.length ? `<p class="learning-prerequisites"><b>Avval bilib oling:</b> ${prerequisites.map(item => `<a href="#${encodeURIComponent(item.id)}">${escapeHtml(item.title)}</a>`).join(' · ')}</p>` : ''}
    <h3>Yangi atamalar — oddiy tilda</h3>
    <dl class="lesson-terms">${guide.terms.map(item => `<div><dt>${escapeHtml(item.term)}</dt><dd>${escapeHtml(item.meaning)}</dd></div>`).join('')}</dl>
    ${lesson.codeLabId ? `<p><a class="cta" href="#lab/${encodeURIComponent(lesson.codeLabId)}">Shu darsni kod laboratoriyasida mashq qilish</a></p>` : ''}
    ${guide.warmup ? `<div class="learning-warmup"><h3>${escapeHtml(guide.warmup.title)}</h3><p class="lesson-text">${escapeHtml(guide.warmup.text)}</p><pre><code>${escapeHtml(guide.warmup.code)}</code></pre><p class="lesson-text">${escapeHtml(guide.warmup.explanation)}</p></div>` : ''}
  </div>`;
}

function renderLessonPractice(lesson) {
  const paragraph = value => `<p class="lesson-text">${escapeHtml(value)}</p>`;
  const code = value => `<pre><code>${escapeHtml(value)}</code></pre>`;
  const prediction = lesson.exerciseAnswer?.split('\n\nLoyihani yechish yo‘li:')[0];
  const practice = lesson.learningPractice;
  if (!practice) return `<h3>Endi o‘zingiz sinab ko‘ring</h3>${paragraph(lesson.exercise || 'Kod natijasini taxmin qiling va tekshiring.')}${lesson.exerciseCode ? code(lesson.exerciseCode) : ''}${lesson.exerciseAnswer ? `<details class="exercise-answer"><summary>Javob va tushuntirishni ko‘rish</summary>${paragraph(lesson.exerciseAnswer)}</details>` : ''}`;
  const predictPrompt = typeof practice.predictPrompt === 'string' && practice.predictPrompt.trim()
    ? practice.predictPrompt
    : 'Kod natijasini avval taxmin qiling va har bir qator sababini tushuntiring.';
  const debugTask = typeof practice.debug?.task === 'string' && practice.debug.task.trim()
    ? practice.debug.task
    : 'Quyidagi xato kodni topib, kutilgan natijani chiqaradigan qilib tuzating.';
  return `<div class="practice-level" data-level="1"><h3>1. Natijani toping</h3>
    ${paragraph(predictPrompt)}${lesson.exerciseCode ? code(lesson.exerciseCode) : paragraph(lesson.exercise)}
    ${prediction ? `<details class="exercise-answer"><summary>Natija va sababini ko‘rish</summary>${paragraph(prediction)}</details>` : ''}
  </div>
  <div class="practice-level" data-level="2"><h3>2. Xatoni topib tuzating</h3>
    ${paragraph(debugTask)}${code(practice.debug.brokenCode)}
    <details class="exercise-answer debug-answer"><summary>Tuzatilgan kod va izoh</summary>${code(practice.debug.fixedCode)}${paragraph(practice.debug.explanation)}</details>
  </div>
  <div class="practice-level" data-level="3"><h3>3. Kodni mustaqil yozing</h3>
    ${paragraph(practice.write.task)}<p><b>Ishingizni quyidagicha tekshiring:</b></p><ul>${practice.write.criteria.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
    <details class="exercise-answer writing-hint"><summary>Yordam kerak bo‘lsa: yechish yo‘li</summary>${paragraph(practice.write.hint)}</details>
    ${lesson.exercise ? `<details class="practice-extra"><summary>Qo‘shimcha savollar</summary>${paragraph(lesson.exercise)}</details>` : ''}
  </div>`;
}

function formatRuntimeBadge(runtime, isAdvanced) {
  const labels = {
    javascript: 'Muhit: Browser Console / JS',
    async: 'Muhit: Asinxron JS (Console / Node)',
    browser: 'Muhit: Browser DOM (HTML + JS)',
    module: 'Muhit: ES Module (.mjs)',
    node: 'Muhit: Node.js',
    terminal: 'Muhit: Terminal (CLI)'
  };
  const label = labels[runtime];
  if (!label) return '';
  return `<p class="runtime-row"><span class="badge runtime-badge">${escapeHtml(label)}</span>${isAdvanced ? ' <span class="badge">Ixtiyoriy (Advanced)</span>' : ''}</p>`;
}

function renderReadingPractice(practice) {
  if (!practice) return '';
  const output = practice.expectedOutput.map(value => JSON.stringify(value)).join('\n');
  return `<div class="card reading-practice"><h3>Mustaqil kod tahlili</h3><p class="lesson-text">${escapeHtml(practice.prompt)}</p>${formatRuntimeBadge(practice.runtime)}<pre><code>${escapeHtml(practice.code)}</code></pre><details class="exercise-answer"><summary>Natija va tahlilni ochish</summary><pre><code>${escapeHtml(output)}</code></pre><p class="lesson-text">${escapeHtml(practice.answer)}</p></details></div>`;
}

function buildLessonSteps(lesson) {
  const text = value => `<p class="lesson-text">${escapeHtml(value)}</p>`;
  const code = value => `<pre><code>${escapeHtml(value)}</code></pre>`;
  const steps = [{ title: 'Mavzu bilan tanishish', html: `<div class="card"><b>Bu mavzuda nimani o‘rganamiz?</b>${text(lesson.question)}</div>${renderLearningGuide(lesson)}${text(lesson.explanation || '')}` }];
  (lesson.sections || []).forEach(s => steps.push({
    title: s.title,
    html: `${s.text ? text(s.text) : ''}${s.table ? `<div class="table-wrap"><table><thead><tr>${s.table.headers.map(h => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map(row => `<tr>${row.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}${s.code ? `<h3>Kodni o‘qing</h3>${formatRuntimeBadge(s.exampleRuntime, lesson.mdnAdvanced)}${code(s.code)}` : ''}${s.readingPractice ? renderReadingPractice(s.readingPractice) : ''}${s.diagram ? `<figure class="lesson-diagram"><figcaption>Bitta obyektga ishoralar</figcaption><pre>${escapeHtml(s.diagram)}</pre></figure>` : ''}${s.note ? `<div class="card"><b>Izoh va eslatma</b>${text(s.note)}</div>` : ''}`
  }));
  if (lesson.code) steps.push({ title: 'Kod misolini tahlil qilish', html: `${code(lesson.code)}${lesson.result ? `<h3>Natija</h3>${text(lesson.result)}` : ''}` });
  else if (lesson.result) steps.push({ title: 'Natijani tushunish', html: text(lesson.result) });
  if (lesson.comparison) steps.push({ title: 'var, let va const — taqqoslash', html: '<div class="table-wrap"><table><thead><tr><th>Xususiyat</th><th>var</th><th>let</th><th>const</th></tr></thead><tbody><tr><td>Scope</td><td>Function yoki global</td><td>Block</td><td>Block</td></tr><tr><td>Qayta qiymat berish</td><td>Ha</td><td>Ha</td><td>Yo‘q</td></tr><tr><td>Bir scope ichida qayta e’lon</td><td>var bilan mumkin*</td><td>Yo‘q</td><td>Yo‘q</td></tr><tr><td>Deklaratsiyadan oldin o‘qish</td><td>undefined</td><td>ReferenceError</td><td>ReferenceError</td></tr></tbody></table></div><p>* Shu scope ichidagi let yoki const nomini var bilan ham qayta e’lon qilib bo‘lmaydi. const obyektining ichki xususiyatlari o‘zgarishi mumkin; o‘zgaruvchining o‘ziga boshqa qiymat berib bo‘lmaydi.</p>' });
  if (lesson.interactiveTruthy || lesson.interactiveScope) steps.push({ title: 'Amalda sinab ko‘ring', html: `${lesson.interactiveTruthy ? '<section id="truthy-demo" class="card"></section>' : ''}${lesson.interactiveScope ? '<section id="scope-demo" class="card"></section>' : ''}` });
  steps.push({ title: 'Xulosa va mustaqil mashq', html: `${lesson.takeaway ? `<div class="card"><b>Esda saqlang</b>${text(lesson.takeaway)}</div>` : ''}${renderLessonPractice(lesson)}<p class="hint">Avval o‘zingiz urinib ko‘ring. Yechimni ko‘rgach, uni yopib kodni qaytadan yozing va nima uchun ishlashini ayting.</p>` });
  if (lesson.resources?.length) {
    steps[steps.length - 1].html += `<div class="lesson-resources"><h3>Qo‘shimcha o‘qish</h3><ul>${lesson.resources.map(r => `<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a></li>`).join('')}</ul></div>`;
  }
  return steps;
}

const lessonViewModes = new Map();

function renderLesson(lesson) {
  const steps = buildLessonSteps(lesson);
  const savedStep = progress.lessonSteps[lesson.id];
  const current = Number.isInteger(savedStep) ? Math.max(0, Math.min(savedStep, steps.length - 1)) : 0;
  const fullText = lessonViewModes.get(lesson.id) ?? !!lesson.fullTextDefault;
  const last = fullText || current === steps.length - 1;
  const index = lessons.findIndex(l => l.id === lesson.id);
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  const qs = questions.filter(q => q.lessonId === lesson.id);
  const read = isDone(lesson.id);
  const stage = lessonStages.find(group => group.ids.includes(lesson.id));
  content.innerHTML = `<span class="eyebrow">${index + 1} / ${lessons.length} MAVZU${stage ? ` · ${escapeHtml(stage.title)}` : ''}${stage?.optionalAdvanced || lesson.mdnAdvanced ? ' · IXTIYORIY (ADVANCED)' : ''}</span><h1>${escapeHtml(lesson.title)}</h1>
  <div class="read-bar ${read ? 'is-done' : ''}">
    <button id="mark-done" class="mark-btn">${read ? '✓ O‘qilgan' : '○ O‘qilgan deb belgilash'}</button>
    <span>${read ? 'Bu mavzu AI testda ishtirok etadi.' : 'Qadamlarni o‘rganing. O‘qilgan deb belgilasangiz, mavzu AI testga qo‘shiladi.'}</span>
  </div>
  <div class="lesson-view-controls"><button class="cta" id="lesson-view-toggle">${fullText ? 'Qadam-baqadam o‘rganish' : 'To‘liq tushuntirishni ko‘rish'}</button>${!fullText && current > 0 ? '<button class="cta" id="lesson-restart">Boshidan o‘rganish</button>' : ''}</div>
  <div class="lesson-progress"><span>${fullText ? 'To‘liq dars' : `Qadam ${current + 1} / ${steps.length}`}</span><span>${fullText ? `${steps.length} ta bo‘lim: boshlanishidan mashqqacha` : 'Har safar bitta kichik bo‘lim'}</span></div>
  <progress class="lesson-progress-track" value="${fullText ? steps.length : current + 1}" max="${steps.length}" aria-label="Mavzu qadamlari"></progress>
  <details class="lesson-outline"><summary>Mavzu rejasi</summary><ol>${steps.map((s, i) => `<li><button type="button" data-lesson-step="${i}" ${i === current ? 'aria-current="step"' : ''}>${escapeHtml(s.title)}</button></li>`).join('')}</ol></details>
  ${fullText ? steps.map((step, i) => `<section class="lesson-step lesson-full-section" aria-labelledby="lesson-full-${i}"><h2 id="lesson-full-${i}" tabindex="-1">${escapeHtml(step.title)}</h2>${step.html}</section>`).join('') : `<section class="lesson-step" aria-labelledby="lesson-step-title"><h2 id="lesson-step-title" tabindex="-1">${escapeHtml(steps[current].title)}</h2>${steps[current].html}</section>`}
  <div class="lesson-step-controls">
    ${!fullText ? `<button class="cta" id="lesson-step-back" ${current === 0 ? 'disabled' : ''}>← Oldingi qadam</button>` : ''}
    ${!last ? '<button class="cta primary" id="lesson-step-next">Keyingi qadam →</button>' : `<button class="cta primary" id="lesson-complete">${next ? 'O‘qilgan deb belgilash va keyingi mavzu →' : 'O‘qilgan deb belgilash va yakunlash ✓'}</button>`}
  </div>
  ${last ? `<div class="lesson-actions">${qs.length ? `<a class="cta" href="#interview/${encodeURIComponent(lesson.id)}">Shu mavzu bo‘yicha ${qs.length} ta test →</a>` : ''}<a class="cta" href="#ai">🧠 O‘qilgan mavzulardan AI test</a></div>` : ''}
  <nav class="lesson-topic-nav" aria-label="Mavzular orasida o‘tish">
    ${previous ? `<a href="#${encodeURIComponent(previous.id)}">← ${escapeHtml(previous.title)}</a>` : '<span>Birinchi mavzu</span>'}
    ${next ? `<a href="#${encodeURIComponent(next.id)}">${escapeHtml(next.title)} →</a>` : '<span>Oxirgi mavzu</span>'}
  </nav>`;
  const setStep = value => {
    lessonViewModes.set(lesson.id, false);
    progress.lessonSteps[lesson.id] = value;
    saveProgress();
    renderLesson(lesson);
    scrollContentToTop();
    content.querySelector('#lesson-step-title').focus({ preventScroll: true });
  };
  content.querySelectorAll('[data-lesson-step]').forEach(button => {
    button.onclick = () => setStep(Number(button.dataset.lessonStep));
  });
  const backStep = content.querySelector('#lesson-step-back');
  if (backStep) backStep.onclick = () => { if (current > 0) setStep(current - 1); };
  content.querySelector('#lesson-view-toggle').onclick = () => {
    lessonViewModes.set(lesson.id, !fullText);
    renderLesson(lesson);
    scrollContentToTop();
  };
  const restart = content.querySelector('#lesson-restart');
  if (restart) restart.onclick = () => setStep(0);
  const nextStep = content.querySelector('#lesson-step-next');
  if (nextStep) nextStep.onclick = () => setStep(current + 1);
  content.querySelector('#mark-done').onclick = () => {
    if (isDone(lesson.id)) delete progress.completed[lesson.id];
    else progress.completed[lesson.id] = true;
    const stored = saveProgress();
    render();
    if (!stored) showLessonStorageError();
  };
  const complete = content.querySelector('#lesson-complete');
  if (complete) complete.onclick = () => {
    progress.completed[lesson.id] = true;
    progress.lessonSteps[lesson.id] = steps.length - 1;
    if (!saveProgress()) {
      render();
      showLessonStorageError();
      return;
    }
    go(next ? encodeURIComponent(next.id) : 'roadmap');
  };
  if (content.querySelector('#truthy-demo')) mountTruthyDemo(content.querySelector('#truthy-demo'));
  if (content.querySelector('#scope-demo')) mountScopeDemo(content.querySelector('#scope-demo'));
}

function showLessonStorageError() {
  const message = document.createElement('p');
  message.className = 'hint';
  message.setAttribute('role', 'status');
  message.textContent = 'Brauzer natijani saqlay olmadi. Belgi hozircha shu ochiq sahifada qoladi; brauzerda saqlashga ruxsat berilganini tekshiring.';
  content.querySelector('.read-bar').after(message);
}

// ============================================================
// 6. INTERVIEW TESTLARI (natijalar localStorage ga saqlanadi)
// ============================================================
// Display order is stable per question; saved answers always use the original index.
function questionOptionOrder(question) {
  const order = question.options.map((_, index) => index);
  // Letter-based choices refer to labels in the code, so keep their order.
  if (question.options.every(option => /^[A-D]$/.test(option))) return order;
  let seed = 2166136261;
  for (const char of question.id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  for (let i = order.length - 1; i > 0; i--) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    const j = (seed >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function renderInterview(filterId) {
  let listQs;
  let heading = 'Kodni o‘qi,<br>variantni tanla.';
  let lead = 'Har bir savolda kod beriladi. A/B/C/D dan birini tanla, keyin tushuntirish va qadam-baqadam tahlilni ko‘r.';
  if (filterId === 'ai') {
    listQs = aiSession.questions.filter(q => isDone(q.lessonId));
    heading = 'AI testi.<br>Faqat o‘qiganlaring.';
    lead = 'Bu savollar sen belgilagan darslardan tanlandi. Kam o‘zlashtirilgan darslardan ko‘proq savol keladi.';
  } else if (filterId) {
    listQs = questions.filter(q => q.lessonId === filterId);
  } else {
    listQs = questions;
    if (interviewTopicFilter) {
      listQs = listQs.filter(q => q.topic === interviewTopicFilter || q.lessonId === interviewTopicFilter);
    }
    if (interviewLevelFilter) {
      listQs = listQs.filter(q => (q.level || '').toLowerCase().startsWith(interviewLevelFilter.toLowerCase()));
    }
  }
  const answered = listQs.filter(q => progress.answers[q.id] !== undefined).length;
  const correct = listQs.filter(q => progress.answers[q.id] === q.answer).length;
  const cards = listQs.map((q, i) => {
    const chosen = progress.answers[q.id];
    const revealed = progress.revealed[q.id];
    const isCorrect = chosen === q.answer;
    const order = questionOptionOrder(q);
    const displayLetter = originalIndex => "ABCD"[order.indexOf(originalIndex)];
    const options = order.map(oi => {
      const opt = q.options[oi];
      let cls = 'option';
      if (chosen === oi) cls += ' chosen';
      if (revealed && oi === q.answer) cls += ' correct';
      if (revealed && chosen === oi && !isCorrect) cls += ' wrong';
      return '<button class="' + cls + '" data-q="' + q.id + '" data-o="' + oi + '"><span class="opt-letter">' + displayLetter(oi) + '</span><span>' + escapeHtml(opt) + '</span></button>';
    }).join('');
    const wrongList = q.wrongReasons
      ? '<div class="wrong-reasons"><b>Noto‘g‘ri variantlar nega xato?</b><ul>' +
        order.map(oi => oi !== q.answer && q.wrongReasons[oi] ? '<li><b>' + displayLetter(oi) + ':</b> ' + escapeHtml(q.wrongReasons[oi]) + '</li>' : '').join('') +
        '</ul></div>'
      : '';
    return '<section class="card question" id="' + q.id + '">' +
      '<div class="q-head"><span class="q-num">' + (i + 1) + '/' + listQs.length + '</span><span class="badge">' + escapeHtml(q.topic || q.title || q.lessonId) + '</span><span class="badge level">' + escapeHtml(q.level || 'o‘rta') + '</span></div>' +
      '<h3>' + escapeHtml(q.question) + '</h3>' +
      (q.code ? '<pre><code>' + escapeHtml(q.code) + '</code></pre>' : '') +
      '<div class="options">' + options + '</div>' +
      (revealed ? '<div class="feedback ' + (isCorrect ? 'good' : 'bad') + '">' +
        '<b>' + (isCorrect ? '✓ To‘g‘ri!' : '✕ Noto‘g‘ri. To‘g‘ri javob: ' + displayLetter(q.answer)) + '</b>' +
        '<p>' + escapeHtml(q.explain) + '</p>' +
        wrongList +
        '<div class="walkthrough"><b>Kodni o‘qish bosqichlari:</b><ol>' + (q.walkthrough || []).map(w => '<li>' + escapeHtml(w) + '</li>').join('') + '</ol></div>' +
      '</div>' : '') +
    '</section>';
  }).join('');

  const topicsList = Array.from(new Set(questions.map(q => q.topic))).filter(Boolean);
  const filterBarHtml = (filterId && filterId !== 'ai') ? '' : (
    '<div class="score-bar" style="padding:12px 18px;margin:18px 0;display:flex;flex-wrap:wrap;align-items:center;gap:12px;">' +
      '<div style="display:flex;align-items:center;gap:6px;">' +
        '<label for="interview-topic-filter" style="font-size:12px;font-weight:600;">Mavzu:</label>' +
        '<select id="interview-topic-filter" class="cta" style="padding:6px 10px;font-size:12px;">' +
          '<option value="">Barcha mavzular (' + questions.length + ' ta savol)</option>' +
          topicsList.map(t => '<option value="' + escapeHtml(t) + '" ' + (interviewTopicFilter === t ? 'selected' : '') + '>' + escapeHtml(t) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:6px;">' +
        '<label for="interview-level-filter" style="font-size:12px;font-weight:600;">Daraja:</label>' +
        '<select id="interview-level-filter" class="cta" style="padding:6px 10px;font-size:12px;">' +
          '<option value="">Barcha darajalar</option>' +
          '<option value="oson" ' + (interviewLevelFilter === 'oson' ? 'selected' : '') + '>Oson</option>' +
          '<option value="o" ' + (interviewLevelFilter === 'o' ? 'selected' : '') + '>O‘rta</option>' +
          '<option value="qiyin" ' + (interviewLevelFilter === 'qiyin' ? 'selected' : '') + '>Qiyin</option>' +
        '</select>' +
      '</div>' +
      (interviewTopicFilter || interviewLevelFilter ? '<button class="cta" id="clear-interview-filters" style="padding:6px 10px;font-size:11px;">Tozalash ✕</button>' : '') +
    '</div>'
  );

  content.innerHTML = '<span class="eyebrow">' + (filterId === 'ai' ? 'AI TEST REJIMI' : 'INTERVYU REJIMI') + '</span><h1>' + heading + '</h1>' +
  '<p class="lead">' + lead + '</p>' +
  (filterId !== 'ai' ? filterBarHtml : '') +
  '<div class="score-bar"><div><b>' + correct + ' / ' + listQs.length + '</b><span>to‘g‘ri</span></div><div><b>' + answered + ' / ' + listQs.length + '</b><span>javoblandi</span></div>' +
    '<button class="cta" id="reset-quiz">↻ Qaytadan boshlash</button>' +
    '<button class="cta" onclick="location.hash=\'ai\'">← AI test</button></div>' +
  (cards || '<section class="card">Bu ro‘yxatda savol yo‘q.</section>');

  const topSel = content.querySelector('#interview-topic-filter');
  if (topSel) {
    topSel.onchange = e => {
      interviewTopicFilter = e.target.value;
      render();
    };
  }
  const lvlSel = content.querySelector('#interview-level-filter');
  if (lvlSel) {
    lvlSel.onchange = e => {
      interviewLevelFilter = e.target.value;
      render();
    };
  }
  const clrBtn = content.querySelector('#clear-interview-filters');
  if (clrBtn) {
    clrBtn.onclick = () => {
      interviewTopicFilter = '';
      interviewLevelFilter = '';
      render();
    };
  }

  content.querySelectorAll('.option').forEach(btn => {
    btn.onclick = () => {
      const qid = btn.dataset.q;
      if (progress.revealed[qid]) return;
      progress.answers[qid] = Number(btn.dataset.o);
      progress.revealed[qid] = true;
      saveProgress();
      render();
      const el = document.getElementById(qid);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
  });
  content.querySelector('#reset-quiz').onclick = () => {
    listQs.forEach(q => { delete progress.answers[q.id]; delete progress.revealed[q.id]; });
    saveProgress();
    render();
  };
}

function renderLab(filterId) {
  const labsList = filterId ? labs.filter(l => l.id === filterId) : labs;
  const cards = labsList.map(lab => `<section class="card lab" id="${escapeHtml(lab.id)}">
    <h2 style="margin-top:0">${escapeHtml(lab.title)}</h2>
    <p class="hint">💡 ${escapeHtml(lab.hint)}</p>
    ${lab.predict ? `<div class="lab-practice"><b>1. Avval taxmin qil:</b><p class="lesson-text">${escapeHtml(lab.predict.prompt)}</p><details class="exercise-answer"><summary>Taxminni tekshirish</summary><p class="lesson-text">${escapeHtml(lab.predict.answer)}</p></details></div>` : ''}
    <div class="lab-code">${lab.lines.map(line => `<div class="lab-line"><code>${escapeHtml(line.code) || '&nbsp;'}</code><span>${escapeHtml(line.note)}</span></div>`).join('')}</div>
    <div class="takeaway"><b>Esda saqla:</b> ${escapeHtml(lab.takeaway)}</div>
    ${lab.modify ? `<div class="lab-practice"><b>2. Kichik o‘zgartirish vazifasi:</b><p class="lesson-text">${escapeHtml(lab.modify.task)}</p><details class="exercise-answer"><summary>O‘zgartirish yechimi va izoh</summary><pre><code>${escapeHtml(lab.modify.solution)}</code></pre><p class="lesson-text">${escapeHtml(lab.modify.explanation)}</p></details></div>` : ''}
  </section>`).join('');
  content.innerHTML = `<span class="eyebrow">KOD O‘QISH LABORATORIYASI</span><h1>Satr-ma-satr<br>tahlil qil.</h1>
  <p class="lead">Chapda kod, o‘ngda nima bo‘layotgani. Avval natijani taxmin qiling, keyin tahlilni o‘qing va kichik o‘zgartirishni bajaring.</p>${cards}`;
}

// ============================================================
// 8. AI TEST — faqat o'qilgan darslar bo'yicha
// ============================================================

// Og'irlik: noto'g'ri yoki javobsiz qolgan savollar ko'p bo'lsa, dars ko'proq tanlanadi.
function lessonWeight(lessonId) {
  const qs = questions.filter(q => q.lessonId === lessonId);
  if (!qs.length) return 1;
  const wrong = qs.filter(q => progress.answers[q.id] !== undefined && progress.answers[q.id] !== q.answer).length;
  const unanswered = qs.filter(q => progress.answers[q.id] === undefined).length;
  return 1 + wrong * 3 + unanswered;
}

function buildAdaptiveQuiz(count) {
  const doneIds = doneLessons().map(l => l.id);
  const pool = questions.filter(q => doneIds.includes(q.lessonId));
  if (!pool.length) return [];
  // Har bir savolni dars og'irligi bilan "ko'paytirib", keyin aralashtiramiz.
  const weighted = [];
  pool.forEach(q => {
    const w = lessonWeight(q.lessonId);
    for (let i = 0; i < w; i++) weighted.push(q);
  });
  for (let i = weighted.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [weighted[i], weighted[j]] = [weighted[j], weighted[i]];
  }
  const picked = [];
  const seen = new Set();
  for (const q of weighted) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    picked.push(q);
    if (picked.length >= count) break;
  }
  return picked;
}

function renderAI() {
  const done = doneLessons();
  const cfg = progress.ai;
  if (!done.length) {
    content.innerHTML = `<span class="eyebrow">AI TEST</span><h1>Avval dars o‘qi.</h1>
    <p class="lead">Test faqat <b>o‘qilgan deb belgilagan</b> darslaringdan yaratiladi. Belgilar shu brauzerda saqlanadi va qayta kirganda ham qoladi.</p>
    <section class="card"><b>Nima qilish kerak?</b><ol><li>Darsni och va o‘qi.</li><li>“O‘qilgan deb belgilash” tugmasini bos.</li><li>AI testga qaytib, Gemini yoki DeepSeek kaliting bilan test yarat.</li></ol></section>
    <button class="cta primary" onclick="location.hash='js-intro'">Birinchi darsni och →</button>`;
    return;
  }
  content.innerHTML = `<span class="eyebrow">AI TEST</span><h1>O‘qiganlaringdan yangi test.</h1>
  <p class="lead">Brauzerda <b>${done.length} ta o‘qilgan dars</b> saqlangan. AI faqat shu darslarning materiali asosida savollar yaratadi.</p>
  <section class="card">
    <h2 style="margin-top:0">Testga kiradigan darslar</h2>
    <div class="ai-done-list">${done.map(l => `<span class="badge">✓ ${escapeHtml(l.title)}</span>`).join('')}</div>
  </section>
  <section class="card">
    <h2 style="margin-top:0">AI bilan test yaratish</h2>
    <div class="ai-settings">
      <label>AI xizmati<select id="ai-provider">${Object.entries(AI_PROVIDERS).map(([id, p]) => `<option value="${id}" ${cfg.provider === id ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label>
      <label id="ai-endpoint-label" hidden>Endpoint<input id="ai-endpoint" type="url"></label>
      <label>Model<input id="ai-model" type="text" autocomplete="off"></label>
      <label>API kalit<input id="ai-key" type="password" autocomplete="off" spellcheck="false"></label>
      <a id="ai-key-link" target="_blank" rel="noopener noreferrer">API kalit olish ↗</a>
    </div>
    <p class="ai-privacy">Kalit shu brauzerda saqlanadi. Test yaratishda kalit va tanlangan dars materiali tanlagan AI xizmatiga yuboriladi.</p>
    <div class="ai-controls">
      <button class="cta" id="ai-save">Sozlamalarni saqlash</button>
      <button class="cta" id="ai-clear-key">Saqlangan kalitni o‘chirish</button>
    </div>
    <div class="ai-controls">
      <label>Darslar<select id="ai-lesson"><option value="all">Barcha o‘qilgan darslar (${done.length})</option>${done.map(l => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.title)}</option>`).join('')}</select></label>
      <label>Savol soni<select id="ai-generate-count"><option value="1">1 ta</option><option value="5" selected>5 ta</option><option value="10">10 ta</option></select></label>
      <button class="cta primary" id="ai-generate">✨ Yangi test yaratish</button>
      <button class="cta" id="ai-cancel" hidden>Bekor qilish</button>
    </div>
    <div id="ai-status" class="ai-status" role="status" aria-live="polite"></div>
  </section>
  <section class="card">
    <h2 style="margin-top:0">Kalitsiz mashq qilish</h2>
    <p>Saytdagi tayyor savollardan faqat o‘qigan darslaring bo‘yicha test tuziladi. Xato javob berilgan mavzularga ko‘proq e’tibor qaratiladi.</p>
    <div class="ai-controls">
      <label>Savol soni<select id="ai-count"><option value="5">5 ta</option><option value="10" selected>10 ta</option><option value="15">15 ta</option><option value="20">20 ta</option></select></label>
      <button class="cta" id="ai-start">Tayyor savollardan test</button>
    </div>
  </section>`;

  const providerSelect = content.querySelector('#ai-provider');
  const modelInput = content.querySelector('#ai-model');
  const keyInput = content.querySelector('#ai-key');
  const endpointInput = content.querySelector('#ai-endpoint');
  let selectedProvider = cfg.provider;
  const storeInputs = () => {
    cfg.accounts[selectedProvider] = { model: modelInput.value.trim(), key: keyInput.value.trim(), endpoint: endpointInput.value.trim() };
    cfg.provider = selectedProvider;
  };
  const showProvider = () => {
    const provider = AI_PROVIDERS[selectedProvider];
    const account = cfg.accounts[selectedProvider];
    modelInput.value = account.model;
    keyInput.value = account.key;
    keyInput.placeholder = provider.keyPlaceholder;
    endpointInput.value = account.endpoint;
    content.querySelector('#ai-endpoint-label').hidden = selectedProvider !== 'custom';
    const link = content.querySelector('#ai-key-link');
    link.hidden = !provider.keyUrl;
    if (provider.keyUrl) link.href = provider.keyUrl;
  };
  showProvider();
  providerSelect.onchange = () => {
    storeInputs();
    selectedProvider = providerSelect.value;
    cfg.provider = selectedProvider;
    showProvider();
    saveProgress();
    setAIStatus('', '');
  };
  content.querySelector('#ai-save').onclick = () => {
    storeInputs();
    setAIStatus(saveProgress() ? '✓ Sozlamalar shu brauzerda saqlandi.' : 'Brauzer saqlashga ruxsat bermadi. Sozlamalar hozircha faqat ochiq sahifada ishlaydi.', '');
  };
  content.querySelector('#ai-clear-key').onclick = () => {
    keyInput.value = '';
    storeInputs();
    saveProgress();
    setAIStatus('Kalit o‘chirildi.', 'ok');
  };
  content.querySelector('#ai-start').onclick = () => {
    aiSession = { questions: buildAdaptiveQuiz(Number(content.querySelector('#ai-count').value)), fromLesson: null };
    if (!aiSession.questions.length) return setAIStatus('Bu darslar uchun tayyor savol yo‘q. AI bilan yangi test yarating.', 'bad');
    go('interview/ai');
  };
  content.querySelector('#ai-generate').onclick = async () => {
    storeInputs();
    saveProgress();
    const lessonId = content.querySelector('#ai-lesson').value;
    const selected = doneLessons().filter(l => lessonId === 'all' || l.id === lessonId);
    const count = Number(content.querySelector('#ai-generate-count').value);
    const button = content.querySelector('#ai-generate');
    const cancel = content.querySelector('#ai-cancel');
    const controller = new AbortController();
    const started = Date.now();
    const providerName = AI_PROVIDERS[selectedProvider].name;
    let retryMessage = '';
    const status = content.querySelector('#ai-status');
    status.className = 'ai-status';
    const updateWaiting = () => {
      if (!button.isConnected) { controller.abort(); return; }
      const seconds = Math.floor((Date.now() - started) / 1000);
      status.textContent = `${retryMessage || providerName + ' javobi kutilmoqda'}: ${seconds} soniya. ${selected.length} ta darsdan ${count} ta savol so‘raldi. 90 soniyada javob kelmasa so‘rov to‘xtatiladi.`;
    };
    button.disabled = true;
    button.textContent = 'Yaratilyapti…';
    cancel.hidden = false;
    cancel.onclick = () => controller.abort();
    updateWaiting();
    const timer = setInterval(updateWaiting, 1000);
    try {
      const result = await generateAIQuestions(selected, count, { signal: controller.signal, onRetry: (attempt) => {
        retryMessage = `${providerName} vaqtincha band. Qayta urinish ${attempt}/3`;
        updateWaiting();
      } });
      if (!button.isConnected) return;
      if (result.error) return setAIStatus(result.error, 'bad');
      if (result.questions.some(q => !isDone(q.lessonId))) return setAIStatus('O‘qilgan darslar o‘zgardi. Testni qayta yarating.', 'bad');
      aiSession = { questions: result.questions, fromLesson: lessonId };
      go('interview/ai');
    } catch {
      if (button.isConnected) setAIStatus('Testni ochishda xato yuz berdi. Qayta urinib ko‘ring.', 'bad');
    } finally {
      clearInterval(timer);
      button.disabled = false;
      button.textContent = '✨ Yangi test yaratish';
      cancel.hidden = true;
    }
  };
}

function setAIStatus(message, kind) {
  const el = document.querySelector('#ai-status');
  if (el) { el.className = 'ai-status ' + kind; el.textContent = message; }
}

function validateAIQuiz(data, selected, count) {
  const validText = value => typeof value === 'string' && value.trim().length > 0;
  const allowed = new Map(selected.filter(l => isDone(l.id)).map(l => [l.id, l]));
  if (!Array.isArray(data?.questions) || data.questions.length !== count) throw new Error('AI kerakli miqdorda savol qaytarmadi. Qayta urinib ko‘ring.');
  const seen = new Set();
  const sessionId = crypto.randomUUID();
  return data.questions.map((q, i) => {
    if (!q || !allowed.has(q.lessonId) || !validText(q.question) || typeof q.code !== 'string' ||
        !Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(validText) ||
        new Set(q.options.map(o => o.trim())).size !== 4 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3 ||
        !validText(q.explain) || !Array.isArray(q.walkthrough) || q.walkthrough.length < 2 || !q.walkthrough.every(validText)) {
      throw new Error('AI javobi test talablariga mos kelmadi yoki o‘qilmagan darsdan savol keldi. Qayta urinib ko‘ring.');
    }
    const fingerprint = q.question.trim() + '\n' + q.code.trim();
    if (seen.has(fingerprint)) throw new Error('AI takroriy savol qaytardi. Qayta urinib ko‘ring.');
    seen.add(fingerprint);
    return { ...q, id: `ai-${sessionId}-${i}`, topic: allowed.get(q.lessonId).title, level: 'AI' };
  });
}

function waitForAIRetry(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      const error = new Error('Request aborted');
      error.name = 'AbortError';
      reject(error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}

async function fetchAIWithRetry(url, init, onRetry = () => {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (init.signal.aborted) {
      const error = new Error('Request aborted');
      error.name = 'AbortError';
      throw error;
    }
    const response = await fetch(url, init);
    if (![500, 502, 503, 504].includes(response.status) || attempt === 3) return response;
    onRetry(attempt + 1);
    const retryAfter = Number(response.headers?.get('Retry-After'));
    const delay = Math.max(2000 * 2 ** (attempt - 1) + Math.random() * 250, Number.isFinite(retryAfter) ? Math.min(retryAfter * 1000, 30000) : 0);
    await waitForAIRetry(delay, init.signal);
  }
}

async function generateAIQuestions(selected, count, { signal, onRetry } = {}) {
  const provider = progress.ai.provider;
  const cfg = { ...progress.ai.accounts[provider] };
  if (!cfg.key) return { error: 'Avval tanlagan AI xizmatingizning API kalitini kiriting.' };
  if (!cfg.model) return { error: 'Model nomini kiriting.' };
  if (!selected.length || selected.some(l => !isDone(l.id)) || ![1, 5, 10].includes(count)) return { error: 'Avval darsni o‘qilgan deb belgilang va savol sonini tanlang.' };
  const materials = selected.map(l => ({
    lessonId: l.id, title: l.title, weight: lessonWeight(l.id),
    material: [l.question, l.explanation, l.code, l.result, l.takeaway,
      ...(l.sections || []).map(s => `${s.title}\n${s.text || ''}\n${s.code || ''}\n${s.note || ''}`)
    ].filter(Boolean).join('\n').slice(0, 8000)
  }));
  const prompt = `Sen JavaScript o‘qituvchisisan. Faqat quyidagi O‘QILGAN darslar materialidan ${count} ta yangi, bir-biridan farqli A/B/C/D test savoli yarat. Savol, variant, izoh va qadamlar o‘zbek tilida bo‘lsin.
Faqat berilgan lessonId qiymatlaridan foydalan. O‘qilmagan mavzuni so‘rama. Imkon qadar darslarni qamrab ol; weight katta bo‘lgan mavzularga ko‘proq e’tibor ber. Har savolda bitta aniq to‘g‘ri javob bo‘lsin. Kod kerak bo‘lmasa code bo‘sh satr bo‘lsin. answer 0–3 indeksi; options aynan 4 ta turli matn; walkthrough kamida 2 qadam.
Faqat shu ko‘rinishda JSON qaytar: {"questions":[{"lessonId":"dars-id","question":"Savol?","code":"console.log(1)","options":["1","2","3","4"],"answer":0,"explain":"Izoh","walkthrough":["Birinchi qadam","Ikkinchi qadam"]}]}.
DARS MATERIALLARI:\n${JSON.stringify(materials)}`;
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 90000);
  try {
    let url, headers = { 'Content-Type': 'application/json' }, body;
    if (provider === 'gemini') {
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
      headers['x-goog-api-key'] = cfg.key;
      body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 16384 } };
    } else {
      url = provider === 'deepseek' ? 'https://api.deepseek.com/chat/completions' : cfg.endpoint;
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('Endpoint https:// bilan boshlanishi kerak.');
      headers.Authorization = 'Bearer ' + cfg.key;
      body = { model: cfg.model, messages: [{ role: 'user', content: prompt }], response_format: { type: 'json_object' }, max_tokens: 16384 };
      if (provider === 'deepseek') body.thinking = { type: 'disabled' };
    }
    const res = await fetchAIWithRetry(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal }, onRetry);
    if (!res.ok) {
      const errors = { 400: 'So‘rov qabul qilinmadi. Model nomi va API kalitini tekshiring.', 401: 'API kaliti noto‘g‘ri yoki muddati tugagan.', 402: 'AI hisobingizda mablag‘ yetarli emas.', 403: 'Bu kalit bilan modeldan foydalanishga ruxsat yo‘q.', 404: 'Model yoki endpoint topilmadi. Model nomini tekshiring.', 429: 'AI limiti tugadi yoki so‘rovlar ko‘paydi. Birozdan keyin qayta urining.', 503: 'AI xizmati hozir band (503). 3 marta urinishdan keyin ham javob olinmadi. Keyinroq qayta urining yoki DeepSeek xizmatini tanlang.' };
      let detail = '';
      try {
        const data = await res.json();
        if (typeof data.error?.message === 'string') detail = data.error.message.split(cfg.key).join('[kalit]').slice(0, 240);
      } catch { /* The service may return an empty or non-JSON error. */ }
      throw new Error((errors[res.status] || `AI xizmati xatosi (${res.status}). Keyinroq qayta urining.`) + (detail ? ` Xizmat javobi: ${detail}` : ''));
    }
    const data = await res.json();
    const candidate = data.candidates?.[0];
    const choice = data.choices?.[0];
    if (candidate?.finishReason === 'MAX_TOKENS' || choice?.finish_reason === 'length') throw new Error('AI javobi tugallanmay qoldi. Kamroq savol tanlang.');
    const text = provider === 'gemini'
      ? (candidate?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('')
      : choice?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new Error('AI bo‘sh javob qaytardi. Qayta urinib ko‘ring.');
    const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    let quiz;
    try { quiz = JSON.parse(clean); } catch { throw new Error('AI javobini o‘qib bo‘lmadi. Qayta urinib ko‘ring.'); }
    return { questions: validateAIQuiz(quiz, selected, count) };
  } catch (e) {
    return { error: e.name === 'AbortError' ? (signal?.aborted ? 'So‘rov bekor qilindi. Qaytadan test yaratishingiz mumkin.' : '90 soniyada AI javobi kelmadi, so‘rov to‘xtatildi. 1 ta savol bilan qayta urinib ko‘ring yoki boshqa model tanlang.') : e instanceof TypeError ? 'AI xizmatiga ulanib bo‘lmadi. Internet va xizmatga brauzerdan ulanish imkonini tekshiring.' : e.message };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

// ============================================================
// 9. RENDER
// ============================================================
const readingChallenges = [...(window.readingChallenges || []), ...(window.telegramChallenges || [])];
const challengeStorageKey = 'jsdaftar_reading_practice_v1';
function loadChallengeDrafts() {
  try {
    const value = JSON.parse(localStorage.getItem(challengeStorageKey) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (_) { return {}; }
}
const challengeDrafts = loadChallengeDrafts();
function formatChallengeValue(value) {
  if (value && typeof value === 'object' && value.$undefined === true) return 'undefined';
  if (value && typeof value === 'object' && typeof value.$number === 'string') return value.$number;
  if (value && typeof value === 'object' && typeof value.$bigint === 'string') return value.$bigint + 'n';
  if (Array.isArray(value)) return '[' + value.map(formatChallengeValue).join(', ') + ']';
  return JSON.stringify(value);
}
function challengeCard(task) {
  const saved = challengeDrafts[task.id] || {};
  const output = task.expected.map(formatChallengeValue).join('\n');
  const source = task.files ? task.files.map(f => `<h3>${escapeHtml(f.name)}</h3><pre><code>${escapeHtml(f.code)}</code></pre>`).join('') : `<pre><code>${escapeHtml(task.code)}</code></pre>`;
  return `<section class="card challenge-card" data-challenge="${escapeHtml(task.id)}">
    <span class="badge">${task.stage}-bosqich${task.stage === 13 ? ' · Ixtiyoriy' : ''}</span>
    <h2>${escapeHtml(task.title)}</h2>${task.source ? `<p><span class="badge">${escapeHtml(task.level)}</span> · Manba: <a href="${escapeHtml(task.source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(task.source.name)} — asl masala</a></p>` : ''}${task.environment ? `<p class="note">${escapeHtml(task.environment)}</p>` : ''}<p>${escapeHtml(task.prompt)}</p>${formatRuntimeBadge(task.runtime)}${source}
    ${task.debugSteps ? `<h3>Debugger bilan tekshirish</h3><ol>${task.debugSteps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ol>` : ''}
    ${task.hint ? `<details><summary>Yordamchi ishora</summary><p>${escapeHtml(task.hint)}</p></details>` : ''}<p><b>O‘zgartirib ko‘ring:</b> ${escapeHtml(task.modify)}</p>
    <label for="draft-${escapeHtml(task.id)}">Natija, sabab va o‘zgartirish javobingiz</label>
    <textarea id="draft-${escapeHtml(task.id)}" data-draft="${escapeHtml(task.id)}" rows="6" placeholder="1. Natija… 2. Sababi… 3. O‘zgartirilganda…">${escapeHtml(typeof saved.answer === 'string' ? saved.answer : '')}</textarea>
    <p class="note" data-save-status role="status">Javob shu brauzerda saqlanadi. Matn avtomatik baholanmaydi.</p>
    <details class="exercise-answer"><summary>Javob, tahlil va tekshirish mezonlari</summary>
      <pre><code>${escapeHtml(output)}</code></pre>${task.walkthrough ? `<ol>${task.walkthrough.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol>` : `<p>${escapeHtml(task.explain)}</p>`}
      <p><b>O‘zgartirish yechimi:</b> ${escapeHtml(task.modifyAnswer)}</p>
      <p>Javobingizni solishtiring. Bajargan mezonlaringizni belgilang; qiynalsangiz yonidagi darsni takrorlang.</p>
      ${task.checks.map((check,i) => `<div class="challenge-check"><label><input type="checkbox" data-check="${i}" ${Array.isArray(saved.checks) && saved.checks.includes(i) ? 'checked' : ''}> ${escapeHtml(check.text)}</label> <a href="#${encodeURIComponent(check.lesson)}">Darsni takrorlash</a></div>`).join('')}
    </details></section>`;
}
function renderChallenges(id) {
  const selected = readingChallenges.find(t => t.id === id);
  const tasks = selected ? [selected] : id === 'current-level' ? readingChallenges.filter(t => t.currentLevel) : id === 'telegram' ? readingChallenges.filter(t => t.kind === 'telegram') : readingChallenges;
  content.innerHTML = `<span class="eyebrow">MUSTAQIL KOD TAHLILI</span><h1>${id === 'current-level' ? 'Asoslarni mustahkamlash: 7 mashq' : id === 'telegram' ? 'Telegramdan JS masalalar' : 'Kodni tushunish mashqlari'}</h1><p><a class="cta" href="#practice/current-level">Hozirgi darajamga mos</a> <a class="cta" href="#practice/telegram">@javascript masalalari</a> <a href="#practice">Barcha mashqlar</a></p>
    <p class="lead">Avval natijani taxmin qiling, sababini yozing, keyin kodni o‘zgartiring. Javobni shundan keyin oching. Belgilar o‘zingizni tekshirish uchun; ular avtomatik imtihon bahosi emas.</p>
    <p>Natija blokida har satr bitta console.log chaqiruvini bildiradi. Bir nechta argument bitta massiv ko‘rinishida beriladi.</p>
    ${selected ? '<p><a href="#practice">← Barcha mashqlar</a></p>' : `<nav aria-label="Mashqlar ro‘yxati"><ol>${tasks.map(t=>`<li><a href="#practice/${encodeURIComponent(t.id)}">${escapeHtml(t.title)}</a></li>`).join('')}</ol></nav>`}
    ${tasks.map(challengeCard).join('')}`;
  content.querySelectorAll('[data-challenge]').forEach(card => {
    const taskId = card.dataset.challenge;
    const draft = card.querySelector('[data-draft]');
    const save = () => {
      challengeDrafts[taskId] = {answer: draft.value, checks: Array.from(card.querySelectorAll('[data-check]:checked')).map(el => Number(el.dataset.check))};
      const status = card.querySelector('[data-save-status]');
      try {
        localStorage.setItem(challengeStorageKey, JSON.stringify(challengeDrafts));
        status.textContent = 'Saqlandi. Javobni ochib mezonlar bilan solishtiring.';
      } catch (_) {
        status.textContent = 'Brauzerga saqlanmadi. Sahifani yopishdan oldin javobingizni nusxalang.';
      }
    };
    draft.addEventListener('input', save);
    card.querySelectorAll('[data-check]').forEach(el => el.addEventListener('change', save));
  });
}

function render() {
  renderNav();
  const r = route();
  if (r.view === 'interview') return renderInterview(r.id || null);
  if (r.view === 'lab') return renderLab(r.id || null);
  if (r.view === 'practice') return renderChallenges(r.id || null);
  if (r.view === 'roadmap') return renderRoadmap();
  if (r.view === 'ai') return renderAI();
  const lesson = lessons.find(l => l.id === r.id);
  if (!lesson) return renderHome();
  renderLesson(lesson);
}

search.addEventListener('input', render);
function scrollContentToTop() {
  const main = document.querySelector('main');
  if (window.innerWidth > 760) main.scrollTo(0, 0);
  else {
    main.style.scrollMarginTop = `${(topNav.closest('.site-topbar') || topNav).offsetHeight + 12}px`;
    main.scrollIntoView({ block: 'start' });
  }
}

function initSidebar() {
  try {
    if (typeof document === 'undefined' || !document.querySelector) return;
    const toggleBtn = document.querySelector('#sidebar-toggle');
    const closeBtn = document.querySelector('#sidebar-close-btn');
    if (!toggleBtn || !toggleBtn.addEventListener) return;
    const isDesktop = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth > 760 : true;
    let saved = null;
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem) {
        saved = localStorage.getItem('jsdaftar_sidebar_collapsed');
      }
    } catch (_) {}
    let isHidden = saved !== null ? saved === 'true' : !isDesktop;
    function updateUI() {
      try {
        if (document.body && document.body.classList) {
          if (isHidden) {
            document.body.classList.add('sidebar-hidden');
          } else {
            document.body.classList.remove('sidebar-hidden');
          }
        }
        if (toggleBtn.setAttribute) {
          toggleBtn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
          toggleBtn.setAttribute('title', isHidden ? 'Mavzular panelini ko‘rsatish (Sidebar)' : 'Mavzular panelini yashirish (Sidebar)');
        }
      } catch (_) {}
    }
    updateUI();
    toggleBtn.addEventListener('click', () => {
      isHidden = !isHidden;
      try { if (typeof localStorage !== 'undefined' && localStorage.setItem) localStorage.setItem('jsdaftar_sidebar_collapsed', String(isHidden)); } catch (_) {}
      updateUI();
    });
    if (closeBtn && closeBtn.addEventListener) {
      closeBtn.addEventListener('click', () => {
        isHidden = true;
        try { if (typeof localStorage !== 'undefined' && localStorage.setItem) localStorage.setItem('jsdaftar_sidebar_collapsed', 'true'); } catch (_) {}
        updateUI();
      });
    }
    const list = document.querySelector('#lesson-list');
    if (list && list.addEventListener) {
      list.addEventListener('click', (e) => {
        if (typeof window !== 'undefined' && window.innerWidth <= 760 && e && e.target && e.target.closest && e.target.closest('button')) {
          isHidden = true;
          try { if (typeof localStorage !== 'undefined' && localStorage.setItem) localStorage.setItem('jsdaftar_sidebar_collapsed', 'true'); } catch (_) {}
          updateUI();
        }
      });
    }
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', (e) => {
        if (e && (e.ctrlKey || e.metaKey) && e.key === 'b') {
          if (e.preventDefault) e.preventDefault();
          isHidden = !isHidden;
          try { if (typeof localStorage !== 'undefined' && localStorage.setItem) localStorage.setItem('jsdaftar_sidebar_collapsed', String(isHidden)); } catch (_) {}
          updateUI();
        }
      });
    }
  } catch (_) {}
}
initSidebar();

window.addEventListener('hashchange', () => {
  render();
  scrollContentToTop();
});
render();
if (location.hash) scrollContentToTop();
