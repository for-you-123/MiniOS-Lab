// Logic smoke test, not a browser rendering test.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const dom={},data={};
function el(tag,cls,textContent){return {tag,textContent,setAttribute(k,v){this[k]=v},children:[],append(...x){this.children.push(...x)},after(x){dom[x.id]=x},remove(){delete dom[this.id]},scrollIntoView(){},querySelectorAll(){return this.children.filter(x=>x.tag==='button')}}}
const ctx={MiniOS:{create:el},document:{getElementById:id=>dom[id]},localStorage:{getItem:k=>data[k],setItem:(k,v)=>data[k]=v},setInterval(){}};
const {Learning,Guide}=vm.runInNewContext(['catalog','guide'].map(x=>fs.readFileSync('static/'+x+'.js','utf8')).join('\n')+'\n;({Learning,Guide})',ctx);
assert.equal(Object.keys(Guide).length,35);
for(const k of Object.keys(Guide)){
 for(const id of 'instructions solution tips steps-text output'.split(' '))dom[id]=el();
 Learning.mount(k);
 assert(dom.tips.textContent.includes(Guide[k].hint1));
 assert.equal(dom['steps-text'].textContent,Guide[k].steps);
 dom.solution.open=true;dom.solution.ontoggle();
 Learning.term('ok',{done:true,milestones:[]},0);
 dom.review.querySelectorAll().find(x=>x.textContent===Guide[k].correct).onclick();
 const saved=JSON.parse(data['minios-review-2'])[0];
 assert(saved.review && saved.answer && saved.id===k);
}
for(const [id,cmd,text] of [['1_1','uname -r','内核名称'],['1_1','pwd','下一步'],['2_5','echo B > b.txt','printf']]){
 Learning.mount(id);
 Learning.term(cmd,{exit:0,milestones:[{desc:'实验目标',ok:false}]},0);
 assert(dom.output.children.at(-1).textContent.includes(text));
}
console.log('35 guides, reviews and command feedback OK');
