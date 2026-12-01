const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const ctx=vm.createContext({window:{addEventListener(){}},document:{querySelector:()=>({addEventListener(){}})},localStorage:{getItem:()=>null,setItem(){}}});
vm.runInContext(fs.readFileSync('data.js','utf8'),ctx);
const sections=ctx.window.lessons.flatMap(l=>l.sections.filter(s=>s.readingPractice).map(s=>({id:l.id,...s})));
const plain=v=>JSON.parse(JSON.stringify(v));
test('20 expanded lessons render their independent exercises with answers initially closed',()=>{
 assert.equal(sections.length,20);
 assert.equal(new Set(sections.map(s=>s.id)).size,20);
 vm.runInContext(fs.readFileSync('app.js','utf8').replace(/render\(\);\s*if \(location\.hash\) scrollContentToTop\(\);\s*$/,'')+'\nglobalThis.build = buildLessonSteps;',ctx);
 for(const s of sections){
  const html=ctx.build(ctx.window.lessons.find(l=>l.id===s.id)).map(x=>x.html).join('');
  assert.ok(html.includes('Mustaqil kod tahlili'),s.id);
  assert.ok(html.includes('<details class="exercise-answer"><summary>Natija va tahlilni ochish'),s.id);
  assert.ok(s.text && s.note && s.readingPractice.answer,s.id);
  assert.ok(s.table.rows.length>=2,s.id);
 }
});
test('38 expanded synchronous and asynchronous examples match the published answers',async()=>{
 let checked=0;
 for(const s of sections){
  for(const e of [{code:s.code,expectedOutput:s.expectedOutput,runtime:s.exampleRuntime},s.readingPractice]){
   if(e.runtime==='module')continue;
   const logs=[];
   const result=vm.runInNewContext(e.code,{console:{log(...args){logs.push(args.length===1?args[0]:args);}},queueMicrotask},{timeout:1000});
   if(result && typeof result.then==='function')await result;
   await new Promise(resolve=>setImmediate(resolve));
   assert.deepEqual(plain(logs),plain(e.expectedOutput),s.id+'\n'+e.code);
   checked++;
  }
 }
 assert.equal(checked,38);
});
test('both expanded module examples run as actual separate files',()=>{
 const s=sections.find(s=>s.id==='modules');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'calljs-expanded-'));
 try{
  const [counter,main]=s.code.split('// main.mjs\n');
  fs.writeFileSync(path.join(dir,'counter.mjs'),counter);
  const run=code=>{
   fs.writeFileSync(path.join(dir,'main.mjs'),code);
   return execFileSync(process.execPath,[path.join(dir,'main.mjs')],{encoding:'utf8',timeout:5000}).trim();
  };
  assert.equal(run(main),'0\n1');
  assert.equal(run(s.readingPractice.code),'0 1');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
