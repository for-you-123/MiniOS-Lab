// Verifies the single canonical five-chapter catalog and its real lesson navigation.
const fs=require('fs'), vm=require('vm'), assert=require('node:assert/strict');
const base=process.argv[2];
assert(base && base.startsWith('http://127.0.0.1:'));
const data={}, pending=[];
const store={getItem:k=>data[k],setItem:(k,v)=>data[k]=v,removeItem:k=>delete data[k]};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn){for(let i=0;i<200;i++){if(fn())return;await sleep(20)}throw Error('UI did not reach expected state')}
async function page(name,search=''){
  const html=fs.readFileSync('static/'+name+'.html','utf8'),dom={},events={};
  function el(tag){return {tag,children:[],classList:{add(){},toggle(){}},style:{},dataset:{},
    append(...kids){this.children.push(...kids)},replaceChildren(...kids){this.children=[...kids]},
    before(){},after(x){if(x.id)dom[x.id]=x},remove(){delete dom[this.id]},
    setAttribute(k,v){this[k]=v},querySelector(){return el('span')},
    querySelectorAll(){return this.children.filter(x=>x.tag==='button')},scrollIntoView(){},
    addEventListener(t,f){this[t]=f},focus(){}}}
  for(const m of html.matchAll(/ id="([^"]+)"/g))dom[m[1]]=el('div');
  if(dom.note)dom.note.parentElement={querySelector:()=>el('span')};
  const ctx={location:{search,host:'127.0.0.1'},history:{replaceState(){}},URLSearchParams,localStorage:store,sessionStorage:store,
    fetch:(path,opt)=>{const p=fetch(base+path.slice(1),opt);pending.push(p);return p},
    document:{body:{dataset:{page:name==='index'?'home':name}},getElementById:id=>dom[id],createElement:el,
      querySelectorAll:()=>[],querySelector:()=>el(),addEventListener(){}},
    addEventListener(t,f){events[t]=f},setInterval(){},clearTimeout,setTimeout,requestAnimationFrame:f=>f()};
  ctx.window=ctx;vm.createContext(ctx);
  for(const m of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync('static/'+m[1],'utf8'),ctx,{filename:m[1]});
  await ctx.MiniOS.chapters;
  if(name==='live')await wait(()=>dom.actions.children.length);
  if(name==='lab')await wait(()=>dom.output.children.length);
  dom.events=events;return dom;
}
(async()=>{
 await require('./wait_service.cjs')(process.argv[2]);
  const html=fs.readFileSync('static/index.html','utf8');
  assert(!html.includes('课后学习路径'));
  assert(!html.includes('8 组主线'));
  let d=await page('index');
  assert.equal(d.chapters.children.length,5,'home must show exactly five canonical chapters');
  const catalog=(await (await fetch(base+'api/chapters')).json()).chapters;
  catalog.forEach((ch,i)=>{
    const rows=d.chapters.children[i].children.filter(x=>x.tag==='a');
    assert.equal(rows.length,ch.experiments.length);
    ch.experiments.forEach((e,j)=>{
      const target=e.type==='live'?'live':'lab';
      assert.equal(rows[j].href,target+'.html?exp='+e.id);
      assert.equal(rows[j].children[0].textContent,e.lesson);
      assert(rows[j].children[1].children.every(x=>x.textContent.trim()));
    });
  });
  const lessons=d.chapters.children.reduce((n,c)=>n+c.children.filter(x=>x.tag==='a').length,0);
  assert.equal(lessons,35);
  assert.deepEqual(catalog.map(c=>c.experiments.length),[4,9,8,10,4]);
  for(const c of catalog)c.experiments.forEach((e,i)=>assert.equal(e.lesson,c.id+'.'+(i+1)));
  assert.equal(d.nav.children.filter(x=>x.tag==='a'||x.tag==='details').length,6,'sidebar has reference plus five chapters');
  assert(d.chapters.children[4].children.some(x=>x.tag==='a'&&x.href.includes('exp=shell')),'Shell diagnosis remains under chapter five');
  d=await page('lab','?exp=9_2&path=6');
  assert.equal(d.next.href,'lab.html?exp=9_3','legacy path query must not create a second navigation system');
  d.prediction.children[2].children[1].onclick();
  d.input.value='python3 tools/lab_probe.py condition';d.form.submit({preventDefault(){}});
  await wait(()=>d.review);
  assert(d.prediction.children[3].textContent.includes('预测一致'));
  d.note.value='单槽';d.note.input();d.events.pagehide();
  await Promise.all(pending);
  d=await page('live','?exp=fd');
  d.prediction.children[2].children[1].onclick();
  const press=async label=>{const b=d.actions.children.find(x=>x.textContent===label);assert(b,label);await b.onclick()};
  for(const op of ['创建子进程','父读 3 字节','子读 1 字节'])await press(op);
  assert(d.prediction.children[3].textContent.includes('预测一致'));
  for(const op of ['子重新 open','子读 1 字节','结束实验'])await press(op);
  assert(d.facts.innerHTML.includes('历史快照'));
  d=await page('live','?exp=pipe');
  d.prediction.children[2].children[1].onclick();await press('读');
  assert(d.prediction.children[3].textContent.includes('预测一致'));
  await press('创建阻塞读者');assert(d.facts.innerHTML.includes('本步采样'));
  await press('写 HELLO');assert(d.facts.innerHTML.includes('历史采样'));
  await d.stop.onclick();
  d=await page('live','?exp=shell');
  await press('建立管道');await press('开始随机排错');const snapshot=d.facts.innerHTML;
  d=await page('live','?exp=shell');assert.equal(d.facts.innerHTML,snapshot);
  d.solution.open=true;d.solution.ontoggle();
  const correct='关闭 FD '+d["steps-text"].textContent.match(/FD (\d+)/)[1];
  await d.actions.children.find(x=>x.tag==='button'&&x.textContent!==correct).onclick();
  await press(correct);assert(d.facts.innerHTML.includes('为什么关闭这个写端'));
  await Promise.all(pending);
  d.review.querySelectorAll().find(x=>x.textContent.startsWith('不会')).onclick();
  await Promise.all(pending);
  const state=await (await fetch(base+'api/state')).json();
  assert.equal(state.reviews.find(x=>x.id==='shell').review,true);
  assert.equal(state.notes['9_2'].t,'单槽');
  console.log('5 chapters, 35 tasks, canonical navigation, live experiments, predictions, notes and diagnosis OK');
})().catch(e=>{console.error(e);process.exitCode=1});
