// Node runs the lesson controller with a minimal DOM and the actual local HTTP API.
const vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 await require('./wait_service.cjs')(process.argv[2]);
 const base=process.argv[2],get=p=>fetch(base+p);
 const html=await (await get('lab.html?exp=3_1')).text();
 assert(html.includes('seek.js')&&!html.includes('onclick='));
 const js=await (await get('seek.js')).text();
 for(const level of [0,1,2]){
 const nodes={},pending=[],store={};
 // The controller emits coach events. Rendering is covered by acceptance/friends.py.
 const LabFriends={mount(id){assert(id)},show(stage,text){assert(stage);assert(text)}};
 const ctx={LabFriends,console,assert,Date,URLSearchParams,location:{search:'?exp=3_1',host:'localhost'},
 document:{body:{dataset:{page:'lab'}},getElementById(id){if(['nav','sidebar','sync-warning'].includes(id))return null;return nodes[id]??={value:'',lastElementChild:{},setAttribute(){},focus(){}}},addEventListener(){},querySelectorAll(){return []},querySelector(){return null}},
 localStorage:{getItem:k=>store[k],setItem:(k,v)=>store[k]=v},addEventListener(){},level,
 fetch:(p,opt)=>{let result=fetch(new URL(p,base),opt);pending.push(result);return result}};
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(await (await get('workspace.js')).text(),ctx);
 await ctx.MiniOS.chapters;
 await vm.runInContext(js+`
 (async()=>{
 if(level)assist(level===2?2:0);
 if(level===2)applyAnswer();else $('input').value="stat -c %F sample.txt logs/ /dev/null /dev/zero";
 $('form').onsubmit({preventDefault(){}});
 while(busy)await wait();
 assert.equal(seen.size,4);
 [1,3,2,2].forEach((v,i)=>$('f'+i).selectedIndex=v);
 classify();assert($('advance').innerHTML);
 await page(1);$('code').value='pos = lseek(fd, 1, SEEK_SET);';await testFile();assert(!$('advance').innerHTML);
 $('code').value='pos = lseek(fd, 0, SEEK_SET);';await testFile();assert($('advance').innerHTML);
 await page(2);assert($('log').textContent.includes('DEF'));$('condition').selectedIndex=2;await diagnose();assert($('advance').innerHTML);
 await page(3);$('errno').selectedIndex=1;await repair();assert(!$('advance').innerHTML);
 $('errno').selectedIndex=2;await repair();assert($('advance').innerHTML);
 await page(4);[3,4,100].forEach((v,i)=>$('q'+i).value=String(v));finish();
 assert.equal(finished,true);assert.equal(helpLevel,level);
 })()`,Object.assign(ctx,{wait:()=>new Promise(r=>setTimeout(r,10))}));
 await Promise.all(pending);
 const saved=await (await get('api/state')).json();
 assert(saved.completed['3_1']);assert.equal(saved.reviews[0].mode,['操作完成','使用提示','查看答案'][level]);
 console.log(saved.reviews[0].mode,'OK');
 }
})().catch(e=>{console.error(e);process.exitCode=1});
