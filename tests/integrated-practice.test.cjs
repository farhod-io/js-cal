const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const source=fs.readFileSync('data.js','utf8');
const app=fs.readFileSync('app.js','utf8').replace(/render\(\);\s*if \(location\.hash\) scrollContentToTop\(\);\s*$/,'');
function setup(storage={}){
 const content={innerHTML:'',querySelectorAll:()=>[],addEventListener(){}};
 const ctx=vm.createContext({window:{addEventListener(){}},document:{querySelector:()=>content},location:{hash:'#practice/stage-1'},localStorage:{getItem:k=>storage[k]||null,setItem:(k,v)=>{storage[k]=v;}}});
 vm.runInContext(source,ctx);
 vm.runInContext(app+'\nglobalThis.api={route,renderChallenges,challengeCard,renderRoadmap,loadChallengeDrafts};',ctx);
 return {ctx,content};
}
const plain=v=>JSON.parse(JSON.stringify(v));
test('18 integrated tasks cover all stages with valid review links and closed solutions',()=>{
 const {ctx,content}=setup();
 const tasks=ctx.window.readingChallenges;
 assert.equal(tasks.length,18);
 assert.equal(new Set(tasks.map(t=>t.id)).size,18);
 for(let i=1;i<=13;i++)assert.ok(tasks.some(t=>t.id==='stage-'+i));
 for(const task of tasks){
  assert.ok(task.modify && task.modifyAnswer && task.explain);
  for(const check of task.checks){
   const stage=ctx.window.lessonStages.findIndex(s=>s.ids.includes(check.lesson));
   assert.ok(stage>=0 && stage<task.stage,task.id+': '+check.lesson);
  }
  const html=ctx.api.challengeCard(task);
  assert.ok(html.includes('<details class="exercise-answer"><summary>'));
  assert.ok(html.includes('<textarea'));
 }
 assert.equal(ctx.api.route().view,'practice');
 ctx.api.renderChallenges('project-checkout');
 assert.ok(content.innerHTML.includes('products.mjs'));
 assert.ok(!content.innerHTML.includes('data-challenge="stage-1"'));
 ctx.api.renderRoadmap();
 for(let i=1;i<=13;i++)assert.ok(content.innerHTML.includes('#practice/stage-'+i));
});
test('17 mixed and stage snippets produce the documented output',async()=>{
 const {ctx}=setup();let count=0;
 for(const task of ctx.window.readingChallenges.filter(t=>!t.files)){
  const logs=[];
  const value=vm.runInNewContext(task.code,{console:{log(...args){logs.push(args.length===1?args[0]:args);}}},{timeout:1000});
  if(value && typeof value.then==='function')await value;
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(plain(logs),plain(task.expected),task.id);count++;
 }
 assert.equal(count,17);
});
test('four-file project runs as published and the added cart item gives 35',()=>{
 const {ctx}=setup();
 const task=ctx.window.readingChallenges.find(t=>t.files);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'calljs-project-'));
 try{
  for(const file of task.files)fs.writeFileSync(path.join(dir,file.name),file.code);
  const run=()=>execFileSync(process.execPath,[path.join(dir,'main.mjs')],{encoding:'utf8',timeout:5000}).trim();
  assert.equal(run(),'20\n20 ready');
  const main=task.files.find(f=>f.name==='main.mjs').code;
  fs.writeFileSync(path.join(dir,'main.mjs'),main.replace('console.log(cart.total());','cart.add(products[1], 3);\nconsole.log(cart.total());'));
  assert.equal(run(),'35\n35 ready');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('draft and self-review persist without changing existing lesson progress; text is escaped',()=>{
 const storage={jsdaftar_progress_v1:JSON.stringify({completed:{scope:true}})};
 const {ctx,content}=setup(storage);
 const handlers={};
 const draft={value:'</textarea><script>alert(1)</script>',addEventListener:(name,fn)=>handlers[name]=fn};
 const status={textContent:''};
 const checkbox={dataset:{check:'0'},addEventListener:(name,fn)=>handlers[name]=fn};
 content.querySelectorAll=()=>[{dataset:{challenge:'stage-1'},querySelector:s=>s==='[data-draft]'?draft:status,querySelectorAll:()=>[checkbox]}];
 const original=storage.jsdaftar_progress_v1;
 ctx.api.renderChallenges('stage-1');handlers.input();
 assert.ok(status.textContent.startsWith('Saqlandi'));
 assert.equal(storage.jsdaftar_progress_v1,original);
 const restored=setup(storage);
 const html=restored.ctx.api.challengeCard(restored.ctx.window.readingChallenges[0]);
 assert.ok(html.includes('&lt;/textarea&gt;&lt;script&gt;'));
 assert.ok(html.includes('checked'));
 assert.ok(!html.includes('<script>alert'));
 ctx.localStorage.setItem=()=>{throw Error('quota');};handlers.change();
 assert.ok(status.textContent.includes('saqlanmadi'));
 ctx.localStorage.getItem=()=>'{broken';
 assert.deepEqual(plain(ctx.api.loadChallengeDrafts()),{});
});
