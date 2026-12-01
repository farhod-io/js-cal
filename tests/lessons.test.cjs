const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function setup(saved = {}) {
  const ctx = vm.createContext({
    window: { addEventListener() {} },
    document: { querySelector: () => ({ addEventListener() {} }) },
    localStorage: { getItem: () => JSON.stringify(saved), setItem() {} }
  });
  vm.runInContext(fs.readFileSync('data.js', 'utf8'), ctx);
  vm.runInContext(fs.readFileSync('app.js', 'utf8').replace(/render\(\);\s*if \(location\.hash\) scrollContentToTop\(\);\s*$/, '') + '\nglobalThis.api = { buildLessonSteps, progress, escapeHtml };', ctx);
  return ctx;
}
test('every topic retains explanation, section text, code, notes and exercises in sequential steps', () => {
  const ctx = setup();
  for (const lesson of ctx.window.lessons) {
    const steps = ctx.api.buildLessonSteps(lesson);
    assert.ok(steps.length >= 3, lesson.id);
    assert.equal(steps[0].title, 'Mavzu bilan tanishish');
    assert.equal(steps.at(-1).title, 'Xulosa va mustaqil mashq');
    const html = steps.map(s => s.html).join('');
    for (const value of [lesson.explanation, lesson.code, lesson.result, lesson.takeaway, lesson.exercise,
      ...(lesson.sections || []).flatMap(s => [s.title,s.text,s.code,s.note])].filter(Boolean)) {
      assert.ok((html + steps.map(s => ctx.api.escapeHtml(s.title)).join('')).includes(ctx.api.escapeHtml(value)), lesson.id);
    }
    if (lesson.interactiveScope) assert.ok(html.includes('id="scope-demo"'));
    if (lesson.interactiveTruthy) assert.ok(html.includes('id="truthy-demo"'));
  }
});
test('restores per-topic steps together with existing read markers and AI credentials', () => {
  const ctx = setup({ lessonSteps: { scope: 3 }, completed: { scope: true }, ai: { key: 'fake-key', model: 'old-model' } });
  assert.equal(ctx.api.progress.lessonSteps.scope, 3);
  assert.equal(ctx.api.progress.completed.scope, true);
  assert.equal(ctx.api.progress.ai.accounts.custom.key, 'fake-key');
  assert.equal(Object.keys(setup().api.progress.lessonSteps).length, 0);
});

test('curriculum organizes all topics across 13 stages with unique IDs and single-source stage order', () => {
  const ctx = setup();
  const stages = ctx.window.lessonStages;
  assert.equal(stages.length, 13);
  const allStageIds = stages.flatMap(stage => stage.ids);
  const lessonIds = ctx.window.lessons.map(l => l.id);
  assert.equal(new Set(lessonIds).size, ctx.window.lessons.length);
  assert.equal(new Set(allStageIds).size, allStageIds.length);
  assert.equal(allStageIds.length, lessonIds.length);
  assert.equal(lessonIds.join(','), allStageIds.join(','));
  stages.forEach(stage => {
    assert.ok(stage.title && stage.desc && stage.project, stage.title);
    assert.ok(stage.ids.length >= 2, stage.title);
  });
  // Verify fundamental ordering invariants: functions before array-methods, callbacks before array-methods, expressions-statements early
  assert.ok(lessonIds.indexOf('functions') < lessonIds.indexOf('array-methods'));
  assert.ok(lessonIds.indexOf('callbacks') < lessonIds.indexOf('array-methods'));
  assert.ok(lessonIds.indexOf('expressions-statements') < lessonIds.indexOf('functions'));
  assert.ok(lessonIds.indexOf('functions-as-values') < lessonIds.indexOf('callbacks'));
  assert.ok(lessonIds.indexOf('debugger-code-reading') < lessonIds.indexOf('dom-basics'));
});
test('new lessons have substantial content, exercises, official resources and valid quizzes', () => {
  const ctx = setup();
  for (const id of ['js-intro','data-types','iife-pure','git-npm','dom-forms','async-timers','class-private','memory-management','node-http','lint-format']) {
    const lesson = ctx.window.lessons.find(l => l.id === id);
    assert.ok(lesson.sections.length >= 3, id);
    assert.ok(lesson.sections.some(s => s.code), id);
    assert.ok(lesson.exercise && lesson.takeaway && lesson.resources.length, id);
    const qs = ctx.window.interviewQuestions.filter(q => q.lessonId === id);
    assert.ok(qs.length, id);
    for (const q of qs) {
      assert.equal(q.options.length, 4);
      assert.ok(q.answer >= 0 && q.answer < 4);
      assert.ok(q.explain && q.walkthrough.length >= 2);
    }
  }
  const ids = new Set(ctx.window.lessons.map(l => l.id));
  for (const q of ctx.window.interviewQuestions) assert.ok(ids.has(q.lessonId), q.id);
  assert.equal(new Set(ctx.window.interviewQuestions.map(q => q.id)).size, ctx.window.interviewQuestions.length);
});
