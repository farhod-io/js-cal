const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const ctx=vm.createContext({window:{addEventListener(){}},document:{querySelector:()=>({addEventListener(){},querySelectorAll:()=>[]})},localStorage:{getItem:()=>null,setItem(){}}});
vm.runInContext(fs.readFileSync('data.js','utf8'),ctx);
const tasks=ctx.window.telegramChallenges;
const normalize=v=>v===undefined?{$undefined:true}:typeof v==='bigint'?{$bigint:v.toString()}:typeof v==='number' && Number.isNaN(v)?{$number:'NaN'}:v===Infinity?{$number:'Infinity'}:v===-Infinity?{$number:'-Infinity'}:Array.isArray(v)?Array.from(v,normalize):v && typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,normalize(x)])):v;
test('236 channel challenges have unique source posts, explanations and valid lesson links',()=>{
 assert.equal(tasks.length,236);
 assert.equal(new Set(tasks.map(t=>t.source.url  )).size,236);
 const existing=[...ctx.window.readingChallenges,...tasks];
 assert.equal(new Set(existing.map(t=>t.id)).size,existing.length);
 for(const t of tasks){
  assert.match(t.source.url,/^https:\/\/t\.me\/javascript\/\d+$/);
  assert.ok(t.walkthrough.length>=3);
  for(const c of t.checks)assert.ok(ctx.window.lessons.some(l=>l.id===c.lesson));
  assert.ok(t.modifyAnswer && t.modify);
 }
});
test('all 236 channel snippets run with the documented output, including real ESM this',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'calljs-telegram-'));
 try{
  for(const task of tasks){
   let actual;
   if(task.runtime==='module'){
    fs.writeFileSync(path.join(dir,'case.mjs'),`const normalize=${normalize.toString()};\nconsole.log=(...args)=>process.stdout.write(JSON.stringify(normalize(args.length===1?args[0]:args))+'\\n');\n`+task.code);
    actual=execFileSync(process.execPath,[path.join(dir,'case.mjs')],{encoding:'utf8',timeout:5000}).trim().split('\n').map(s=>JSON.parse(s));
   }else{
    actual=[];
    const result=vm.runInNewContext(task.code,{structuredClone,setTimeout,queueMicrotask,console:{log(...args){actual.push(normalize(args.length===1?args[0]:args));}}},{timeout:1000});
    if(result && typeof result.then === 'function') await result;
    if(task.runtime==='async') await new Promise(resolve=>setTimeout(resolve,50));
   }
   assert.deepEqual(actual,JSON.parse(JSON.stringify(task.expected)),task.id);
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('channel filter, source attribution and undefined output render correctly',()=>{
 vm.runInContext(fs.readFileSync('app.js','utf8').replace(/render\(\);\s*if \(location\.hash\) scrollContentToTop\(\);\s*$/,'')+'\nglobalThis.api={renderChallenges,challengeCard,content};',ctx);
 ctx.api.renderChallenges('telegram');
 const html=ctx.api.content.innerHTML;
 assert.equal((html.match(/data-challenge=/g)||[]).length,236);
 assert.ok(!html.includes('data-challenge="stage-1"'));
 assert.ok(html.includes('https://t.me/javascript/3625'));
 assert.ok(html.includes('&quot;running&quot;, undefined, &quot;running&quot;'));
 assert.ok(html.includes('<details class="exercise-answer"><summary>'));
 assert.ok(html.includes('ES modul'));
});

test('current-level selection has seven ordered tasks and hints without advanced prerequisites',()=>{
 ctx.api.renderChallenges('current-level');
 const selected=tasks.filter(t=>t.currentLevel);
 assert.equal(selected.length,7);
 assert.equal((ctx.api.content.innerHTML.match(/data-challenge=/g)||[]).length,7);
 for(const t of selected){ assert.ok(t.stage<=10); assert.ok(t.hint); }
 assert.ok(ctx.api.content.innerHTML.includes('Yordamchi ishora'));
 assert.ok(!ctx.api.content.innerHTML.includes('data-challenge="tg-javascript-3631"'));
});
