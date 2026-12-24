const vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 await require('./wait_service.cjs')(process.argv[2]);
 const base=process.argv[2],get=p=>fetch(base+p);
 assert((await (await get('live.html?exp=fd')).text()).includes('fd.js'));
 assert((await (await get('live.html?exp=fd&mode=free')).text()).includes('live.js'));
 const js=await (await get('fd.js')).text(), wk=await (await get('workspace.js')).text();
 const store={},pending=[],storage={getItem:k=>store[k],setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
 const wait=()=>new Promise(r=>setTimeout(r,5));
 async function load(){
 const nodes={};
 // The controller emits coach events. Rendering is covered by acceptance/friends.py.
 const LabFriends={mount(id){assert(id)},show(stage,text){assert(stage);assert(text)}};
 const ctx={LabFriends,console,assert,Date,URLSearchParams,location:{search:'?exp=fd',host:'localhost'},
 document:{body:{dataset:{page:'live'}},getElementById(id){if(['nav','sidebar','sync-warning'].includes(id))return null;return nodes[id]??={lastElementChild:{},querySelectorAll(){return []}}},addEventListener(){},querySelectorAll(){return []},querySelector(){return null}},
 localStorage:storage,sessionStorage:storage,addEventListener(){},wait,
 fetch:(p,opt)=>{let result=fetch(new URL(p,base),opt);pending.push(result);return result}};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(wk,ctx);
 await vm.runInContext(js,ctx);
 assert.notEqual(nodes.status?.className,'bad',nodes.status?.textContent);
 return code=>vm.runInContext('(async()=>{'+code+'})()',ctx)
 }
 let exec=await load();
 await exec("await create();await advance(1);assert.equal(report.facts.last_read.data,'ABC');assert.equal(report.processes[1].fds[0].offset,3)");
 const active=store['minios-active-v1'];
 exec=await load();
 assert.equal(store['minios-active-v1'],active);
 await exec("assert.equal(stage,1);await choose(0);assert.equal(report.facts.last_read.data,'D');const snap=JSON.stringify(report);await choose(0);await choose(2);assert.equal(JSON.stringify(report),snap);await choose(1);assert.equal(report.processes[1].fds[0].offset,0);assert.equal(report.processes[0].fds[0].offset,4);await advance(4);assert(closed);assert.equal(report.facts.last_read.data,'A');assert.equal(report.processes[1].fds[0].offset,1);assert.equal(report.processes[0].fds[0].offset,4);assert(!MiniOS.finished().fd)");
 assert(!store['minios-active-v1']);
 exec=await load();
 await exec("assert.equal(stage,4);assert.equal(attempts,2);await choose(1);await choose(0);assert(MiniOS.finished().fd);await stop();await create();await stop()");
 await Promise.all(pending);
 const saved=await (await get('api/state')).json();
 assert(saved.completed.fd);assert.equal(saved.reviews[0].review,false);
 console.log('FD guide: resume, wrong choices, ABC / D / A, cleanup, review and restart OK')
})().catch(e=>{console.error(e);process.exitCode=1});
