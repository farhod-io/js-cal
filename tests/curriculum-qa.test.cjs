const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadData() {
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8'), ctx);
  return ctx.window;
}

function encodeVal(v) {
  if (v === null) return null;
  if (v === undefined) return { $undefined: true };
  if (typeof v === 'number' && Number.isNaN(v)) return { $nan: true };
  if (typeof v === 'bigint') return { $bigint: v.toString() };
  if (v instanceof Error) return { $error: v.name };
  if (Array.isArray(v)) return v.map(encodeVal);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      out[k] = encodeVal(val);
    }
    return out;
  }
  return v;
}

async function runSnippet(code, isAsync) {
  const logs = [];
  const fakeConsole = {
    log: (...args) => {
      logs.push(args.length === 1 ? encodeVal(args[0]) : args.map(encodeVal));
    },
    warn: (...args) => {
      logs.push(args.length === 1 ? encodeVal(args[0]) : args.map(encodeVal));
    },
    error: (...args) => {
      logs.push(args.length === 1 ? encodeVal(args[0]) : args.map(encodeVal));
    },
    time: () => {},
    timeEnd: () => {}
  };
  const sandbox = {
    console: fakeConsole,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    Promise,
    structuredClone,
    Intl,
    Response,
    Request,
    Headers,
    fetch: () => { throw new Error("Use a deterministic fetch fixture in content tests"); },
    crypto,
    EventTarget,
    Event,
    CustomEvent,
    ArrayBuffer,
    Uint8Array,
    Int32Array,
    Float64Array,
    DataView,
    SharedArrayBuffer,
    Atomics,
    DisposableStack,
    AsyncDisposableStack,
    AbortController,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Error,
    TypeError,
    RangeError,
    ReferenceError,
    SyntaxError,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Symbol,
    Proxy,
    Reflect,
    Date,
    RegExp,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Object,
    Array,
    BigInt
  };
  const ctx = vm.createContext(sandbox);
  const fn = vm.runInContext(
    isAsync ? `(async () => {\n${code}\n})` : `(() => {\n${code}\n})`,
    ctx
  );
  await fn();
  if (isAsync) {
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  return JSON.parse(JSON.stringify(logs));
}

function makeElement(tagName = 'div') {
  const listeners = {};
  return {
    tagName: tagName.toUpperCase(),
    innerHTML: '',
    textContent: '',
    value: '',
    className: '',
    hidden: false,
    disabled: false,
    scrollTop: 0,
    dataset: {},
    style: {},
    classList: {
      toggle() {},
      add() {},
      remove() {},
      contains() { return false; }
    },
    setAttribute() {},
    getAttribute() { return ''; },
    addEventListener(type, fn) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    },
    querySelectorAll() { return []; },
    querySelector() { return makeElement(); },
    closest() { return makeElement(); },
    contains() { return false; },
    replaceChildren() {},
    append() {},
    appendChild() {},
    focus() {},
    scrollIntoView() {}
  };
}

function loadAppWithDom(initialStorage = {}, initialHash = '') {
  const data = loadData();
  const storageMap = new Map(Object.entries(initialStorage));
  const elements = new Map();
  const getEl = sel => {
    if (!elements.has(sel)) elements.set(sel, makeElement());
    return elements.get(sel);
  };
  const document = {
    body: {
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }
    },
    documentElement: {
      style: {},
      setAttribute() {},
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }
    },
    title: '',
    activeElement: null,
    querySelector: getEl,
    getElementById: id => getEl(`#${id}`),
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: tag => makeElement(tag)
  };
  const localStorage = {
    getItem: key => (storageMap.has(key) ? storageMap.get(key) : null),
    setItem: (key, val) => storageMap.set(key, String(val)),
    removeItem: key => storageMap.delete(key)
  };
  const windowObj = {
    lessons: data.lessons,
    lessonStages: data.lessonStages,
    interviewQuestions: data.interviewQuestions,
    codeLabs: data.codeLabs,
    localStorage,
    document,
    location: { hash: initialHash },
    scrollTo() {},
    addEventListener() {},
    requestAnimationFrame: fn => fn(),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    renderScopeDemo() {},
    renderTruthyDemo() {}
  };
  const sandbox = {
    window: windowObj,
    document,
    localStorage,
    location: windowObj.location,
    navigator: {},
    history: { replaceState() {} },
    scrollTo() {},
    requestAnimationFrame: fn => fn(),
    confirm: () => true,
    mountScopeDemo() {},
    mountTruthyDemo() {},
    setTimeout,
    clearTimeout,
    URL,
    JSON,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Error
  };
  const rawApp = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${rawApp}\nwindow.__testApi = { progress, lessons, lessonStages, questions, codeLabs: window.codeLabs, AI_PROVIDERS, STORAGE_KEY, render, renderHome, renderLesson, renderLessonPractice, renderInterview, renderLab, renderRoadmap, loadProgress };`,
    ctx
  );
  return { api: ctx.window.__testApi, elements, windowObj, storageMap };
}

test('curriculum counts, unique IDs, single-source stage order and acyclic earlier prerequisites hold', () => {
  const data = loadData();
  assert.equal(data.lessons.length, 87);
  assert.equal(data.lessonStages.length, 13);
  assert.equal(data.interviewQuestions.length, 268);
  assert.equal(data.codeLabs.length, 33);
  assert.equal(data.lessonStages[12].optionalAdvanced, true);

  const stageIds = data.lessonStages.flatMap(s => s.ids);
  assert.equal(stageIds.length, 87);
  assert.equal(new Set(stageIds).size, 87);
  assert.deepEqual(data.lessons.map(l => l.id), stageIds);

  assert.equal(new Set(data.interviewQuestions.map(q => q.id)).size, 268);
  assert.equal(new Set(data.codeLabs.map(c => c.id)).size, 33);

  const indexById = new Map(stageIds.map((id, i) => [id, i]));
  const lessonById = new Map(data.lessons.map(l => [l.id, l]));
  const labIds = new Set(data.codeLabs.map(c => c.id));

  for (const lesson of data.lessons) {
    assert.ok(lesson.learningPractice, `${lesson.id} missing learningPractice`);
    assert.ok(
      typeof lesson.learningPractice.predictPrompt === 'string' && lesson.learningPractice.predictPrompt.trim().length > 0,
      `${lesson.id} missing non-empty predictPrompt`
    );
    assert.ok(
      lesson.learningPractice.debug &&
        typeof lesson.learningPractice.debug.task === 'string' &&
        lesson.learningPractice.debug.task.trim().length > 0,
      `${lesson.id} missing non-empty debug.task`
    );
    if (lesson.codeLabId) {
      assert.ok(labIds.has(lesson.codeLabId), `${lesson.id} points to unknown codeLabId ${lesson.codeLabId}`);
    }

    const myIdx = indexById.get(lesson.id);
    for (const pre of lesson.learningGuide?.prerequisites || []) {
      assert.ok(indexById.has(pre), `${lesson.id} prerequisite ${pre} does not exist`);
      assert.ok(indexById.get(pre) < myIdx, `${lesson.id} prerequisite ${pre} must appear earlier`);
    }
  }

  // Topological sort check guarantees DAG without circular prerequisites
  const visited = new Set();
  const visiting = new Set();
  function dfs(id) {
    if (visiting.has(id)) throw new Error(`Circular prerequisite detected at ${id}`);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const pre of lessonById.get(id).learningGuide?.prerequisites || []) {
      dfs(pre);
    }
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of stageIds) dfs(id);
});

test('all 268 quiz questions and 33 code labs meet schema, coverage and plain-text rules', () => {
  const data = loadData();
  const lessonIds = new Set(data.lessons.map(l => l.id));
  const counts = new Map();

  for (const q of data.interviewQuestions) {
    assert.ok(lessonIds.has(q.lessonId), `${q.id} unknown lessonId ${q.lessonId}`);
    assert.ok(typeof q.topic === 'string' && q.topic.trim().length > 0, `${q.id} missing topic`);
    assert.ok(typeof q.level === 'string' && q.level.trim().length > 0, `${q.id} missing level`);
    assert.equal(q.options.length, 4, `${q.id} must have 4 options`);
    assert.equal(new Set(q.options).size, 4, `${q.id} options must be distinct`);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, `${q.id} invalid answer`);
    assert.ok(typeof q.explain === 'string' && q.explain.trim().length > 0, `${q.id} missing explain`);
    assert.ok(Array.isArray(q.walkthrough) && q.walkthrough.length >= 2, `${q.id} needs >=2 walkthrough steps`);
    if (q.wrongReasons) {
      assert.equal(q.wrongReasons.length, 4, `${q.id} wrongReasons length must be 4`);
      assert.equal(q.wrongReasons[q.answer], null, `${q.id} wrongReasons[answer] must be null`);
      for (let i = 0; i < 4; i++) {
        if (i !== q.answer) {
          assert.ok(typeof q.wrongReasons[i] === 'string' && q.wrongReasons[i].trim().length > 0, `${q.id} missing wrongReason[${i}]`);
        }
      }
    }
    counts.set(q.lessonId, (counts.get(q.lessonId) || 0) + 1);
  }

  const mainIds = data.lessonStages.slice(0, -1).flatMap(s => s.ids);
  const advIds = data.lessonStages[data.lessonStages.length - 1].ids;
  const weakCore = [
    'expressions-statements',
    'evaluation-order',
    'functions-as-values',
    'object-reference',
    'callbacks',
    'array-methods',
    'hoisting-tdz',
    'closures',
    'this-keyword',
    'promises-async',
    'event-loop',
    'debugger-code-reading'
  ];

  for (const id of mainIds) {
    assert.ok((counts.get(id) || 0) >= 3, `Main lesson ${id} needs >=3 questions, got ${counts.get(id) || 0}`);
  }
  for (const id of weakCore) {
    assert.ok((counts.get(id) || 0) >= 5, `Weak core lesson ${id} needs >=5 questions, got ${counts.get(id) || 0}`);
  }
  for (const id of advIds) {
    assert.ok((counts.get(id) || 0) >= 2, `Stage 13 lesson ${id} needs >=2 questions, got ${counts.get(id) || 0}`);
  }

  for (const lab of data.codeLabs) {
    assert.ok(lab.predict && lab.predict.prompt && lab.predict.answer, `${lab.id} missing predict block`);
    assert.ok(lab.modify && lab.modify.task && lab.modify.solution && lab.modify.explanation, `${lab.id} missing modify block`);
    assert.ok(Array.isArray(lab.lines) && lab.lines.length >= 2, `${lab.id} missing lines`);
    assert.ok(typeof lab.takeaway === 'string' && lab.takeaway.trim().length > 0, `${lab.id} missing takeaway`);
  }
});

test('factual fixes in core-pass-by-ref-deep, core-event-loop-deep and mdn-structured-clone hold', async () => {
  const data = loadData();
  const byId = new Map(data.lessons.map(l => [l.id, l]));

  const passByRef = byId.get('core-pass-by-ref-deep');
  const pText = JSON.stringify(passByRef);
  assert.match(pText, /user\.score = 20/);
  assert.match(pText, /soddalashtirilgan konseptual model/i);
  assert.doesNotMatch(pText, /obyekt uchun pass by reference/i);
  assert.doesNotMatch(pText, /Primitive doim Stackda/i);

  const structured = byId.get('mdn-structured-clone');
  const sText = JSON.stringify(structured);
  assert.match(sText, /NaN.*null/i);
  assert.match(sText, /transfer/);
  assert.match(sText, /Har qanday nusxa Object\.prototype ga aylanadi deyish noto‘g‘ri/i);

  // Run all executable blocks in Stage 12 coreInterviewPillar + Stage 13 mdn-* lessons
  const targetLessons = data.lessons.filter(l => l.coreInterviewPillar || l.id.startsWith('mdn-'));
  let checked = 0;
  for (const lesson of targetLessons) {
    for (const sec of lesson.sections || []) {
      if (!sec.code || !sec.expectedOutput) continue;
      if (sec.exampleRuntime && !['javascript', 'sync', 'async', 'node'].includes(sec.exampleRuntime)) continue;
      checked++;
      const actual = await runSnippet(sec.code, sec.exampleRuntime === 'async');
      assert.deepStrictEqual(actual, JSON.parse(JSON.stringify(sec.expectedOutput)), `${lesson.id} section mismatch`);
    }
    if (lesson.exerciseCode && lesson.exerciseExpected) {
      if (!lesson.exerciseRuntime || ['javascript', 'sync', 'async', 'node'].includes(lesson.exerciseRuntime)) {
        checked++;
        const actual = await runSnippet(lesson.exerciseCode, lesson.exerciseRuntime === 'async');
        assert.deepStrictEqual(actual, JSON.parse(JSON.stringify(lesson.exerciseExpected)), `${lesson.id} exercise mismatch`);
      }
    }
    const dbg = lesson.learningPractice?.debug;
    if (dbg?.fixedCode && dbg?.expectedOutput) {
      checked++;
      const actual = await runSnippet(dbg.fixedCode, dbg.runtime === 'async');
      assert.deepStrictEqual(actual, JSON.parse(JSON.stringify(dbg.expectedOutput)), `${lesson.id} debug.fixed mismatch`);
    }
  }
  assert.ok(checked >= 30, `Expected >=30 Stage 12/13 runnable checks, ran ${checked}`);

  // Verify core-event-loop-deep brokenCode genuinely differs in async output
  const evLoop = byId.get('core-event-loop-deep');
  const evBrokenOut = await runSnippet(evLoop.learningPractice.debug.brokenCode, true);
  assert.notDeepStrictEqual(evBrokenOut, ['A', 'C', 'B']);
});

test('app UI renderers support new practice/lab/wrongReasons fields and preserve old localStorage progress', () => {
  const saved = {
    completed: { 'js-intro': true, 'closures': true, 'core-pass-by-ref-deep': true },
    lessonSteps: { 'closures': 2 },
    answers: { 'q-core-pass-by-ref-deep': 1, 'q-expressions-statements-2': 0 },
    revealed: { 'q-core-pass-by-ref-deep': true, 'q-expressions-statements-2': true },
    ai: { provider: 'gemini', accounts: { gemini: { key: 'k-test', model: 'gemini-3.8-flash' } } }
  };
  const { api, elements } = loadAppWithDom({
    'jsdaftar_progress_v1': JSON.stringify(saved)
  });

  // Model names must remain preserved
  assert.equal(api.AI_PROVIDERS.gemini.model, 'gemini-3.8-flash');
  assert.equal(api.AI_PROVIDERS.deepseek.model, 'deepseek-flash');
  assert.equal(api.AI_PROVIDERS.custom.model, 'gpt-4o-mini');

  // Reordered state restores legacy completed & quiz answers cleanly
  assert.equal(api.progress.completed['js-intro'], true);
  assert.equal(api.progress.completed['closures'], true);
  assert.equal(api.progress.completed['core-pass-by-ref-deep'], true);
  assert.equal(api.progress.answers['q-core-pass-by-ref-deep'], 1);

  // renderLessonPractice omits empty prompts rather than printing empty <p>
  const practiceHtml = api.renderLessonPractice({
    id: 'test-empty',
    learningPractice: {
      predictPrompt: '   ',
      predictCode: 'console.log(1);',
      predictAnswer: '1',
      debug: { task: '', brokenCode: 'a', fixedCode: 'b', explanation: 'x' },
      write: { task: 'Yozing', criteria: ['Ok'], hint: 'Hint' }
    }
  });
  assert.doesNotMatch(practiceHtml, /<p class="task-prompt">\s*<\/p>/);

  // renderInterview shows wrongReasons when answered
  api.renderInterview();
  const contentHtml = elements.get('#content').innerHTML;
  assert.match(contentHtml, /wrong-reasons/);

  // renderLab shows predict/modify
  api.renderLab('lab-array-chain');
  assert.match(elements.get('#content').innerHTML, /lab-practice/);

  // renderLesson shows runtime-badge for runtime-annotated sections
  api.renderLesson(api.lessons.find(l => l.id === 'fetch-api'));
  assert.match(elements.get('#content').innerHTML, /runtime-badge/);

  // renderRoadmap marks Stage 13 optionalAdvanced
  api.renderRoadmap();
  assert.match(elements.get('#content').innerHTML, /Ixtiyoriy \(Advanced\)/);
});

test('option display order is balanced and preserves original saved answer indices', () => {
  const { api, elements } = loadAppWithDom();
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const source = app.slice(app.indexOf('function questionOptionOrder('), app.indexOf('function renderInterview('));
  const orderFor = vm.runInNewContext(source + '\nquestionOptionOrder');
  const counts = [0, 0, 0, 0];
  for (const q of api.questions) {
    const order = Array.from(orderFor(q));
    assert.deepEqual([...order].sort(), [0, 1, 2, 3]);
    assert.deepEqual(order, Array.from(orderFor(q)), q.id);
    counts[order.indexOf(q.answer)]++;
  }
  for (const count of counts) assert.ok(count >= 35 && count <= 100, String(counts));
  const q = api.questions.find(q => q.id === 'q-strings-2');
  api.progress.answers[q.id] = q.answer;
  api.progress.revealed[q.id] = true;
  api.renderInterview(q.lessonId);
  const html = elements.get('#content').innerHTML;
  const card = html.slice(html.indexOf('id="' + q.id + '"'), html.indexOf('</section>', html.indexOf('id="' + q.id + '"')));
  const label = 'ABCD'[orderFor(q).indexOf(q.answer)];
  assert.ok(card.includes('data-o="' + q.answer + '"><span class="opt-letter">' + label));
  assert.ok(card.includes('✓ To‘g‘ri!'));
  for (const index of orderFor(q).filter(i => i !== q.answer)) {
    assert.ok(card.includes('<li><b>' + 'ABCD'[orderFor(q).indexOf(index)] + ':</b>'));
  }
});

test('reviewed quiz snippets actually demonstrate their stated failure and timezone conditions', async () => {
  const { interviewQuestions: qs } = loadData();
  const get = id => qs.find(q => q.id === id);
  await assert.rejects(runSnippet(get('q-classes-3').code, false), { name: 'ReferenceError' });
  await assert.rejects(runSnippet(get('q-hoisting-tdz-4').code, false), { name: 'TypeError' });
  assert.deepEqual(await runSnippet(get('q-strings-2').code, false), ['salom']);
  assert.deepEqual(await runSnippet(get('q-mdn-intl-2').code, false), [new Intl.DateTimeFormat('en-GB').resolvedOptions().timeZone]);
  assert.match(get('q-strings-2').question, /non-strict/);
});

test('repaired lab solutions run standalone and match the exercise claims', async () => {
  const { codeLabs } = loadData();
  const get = id => codeLabs.find(l => l.id === id);
  assert.deepEqual(await runSnippet(get('lab-mutation-reassignment').modify.solution, false), [[10, 20]]);
  assert.deepEqual(await runSnippet(get('lab-debugger-bugfix').modify.solution, false), [[null, 0]]);
  assert.deepEqual(await runSnippet(get('lab-async-await-order').modify.solution, true), [
    '1: boshlandi', '2: await dan oldin', '4: tashqari', '3: await dan keyin', ['5:', 'tayyor']
  ]);
  assert.deepEqual(await runSnippet(get('lab-fetch-stale-response').lines.map(l => l.code).join('\n'), true), ['yangi']);
});
