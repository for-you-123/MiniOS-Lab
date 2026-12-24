'use strict';
(() => {
  const KEY='minios-evidence-v1', REVIEW_KEY='minios-review-2', NOTES_KEY='minios-notes-v1', $=id=>document.getElementById(id);
  const create=(tag,cls,txt)=>{const e=document.createElement(tag); if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
  const finished=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}};
  const reviews=()=>{try{return JSON.parse(localStorage.getItem(REVIEW_KEY))||[]}catch{return []}};
  const notes=()=>{try{return JSON.parse(localStorage.getItem(NOTES_KEY))||{}}catch{return {}}};
  const href=e=>(e.type==='live'?'live.html':'lab.html')+'?exp='+encodeURIComponent(e.id);
  const page=document.body.dataset.page;
  const current=document.body.dataset.note || new URLSearchParams(location.search).get('exp') || ({live:'shell',lab:'1_1'})[page];
  let chapters=[];

  const refresh=()=>{const d=finished();document.querySelectorAll('[data-exp]').forEach(a=>{const check=a.querySelector('.nav-check');if(check){check.textContent=d[a.dataset.exp]?'✓':'○';check.classList.toggle('complete',!!d[a.dataset.exp]);check.setAttribute('aria-label',d[a.dataset.exp]?'已完成':'待完成');}});};

  function mergeReviews(items){
    const byRun = new Map();
    for (const item of items) {
      if (!item || !Number.isFinite(item.run)) continue;
      if (!byRun.has(item.run)) byRun.set(item.run, {...item});
      const saved = byRun.get(item.run);
      if (saved.review == null && typeof item.review === 'boolean') saved.review = item.review;
    }
    return [...byRun.values()].sort((a,b)=>b.run-a.run).slice(0,120);
  }
  function mergeNotes(remote,local){
    const result = {...remote};
    for (const [id,note] of Object.entries(local)) {
      if (note && typeof note.t === 'string' && (note.u ?? 0) > (result[id]?.u ?? -1))
        result[id] = note;
    }
    return result;
  }
  async function pushState(partial){
    try {
      const body=JSON.stringify(partial);
      const res=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},
        body,keepalive:body.length<14000});
      if(!res.ok)throw Error('HTTP '+res.status);
      return await res.json();
    } catch {
      const warning=$('sync-warning') || create('p','sync-warning');
      warning.id='sync-warning';
      warning.textContent='进度同步失败，请保持页面打开，检查本机服务与记录目录。';
      if(!warning.isConnected)document.querySelector('main')?.prepend(warning);
      return null;
    }
  }
  const POSITION_KEY='minios-position-v1';
  let cachedPosition=null;
  function position(){
    try{return JSON.parse(localStorage.getItem(POSITION_KEY))||cachedPosition}
    catch{return cachedPosition}
  }
  async function syncState(visit){
    const remote=await pushState({completed:finished(),reviews:reviews(),notes:notes(),visit});
    if(!remote)return;
    const done={...remote.completed,...finished()};
    const rev=mergeReviews([...(remote.reviews||[]),...reviews()]);
    const nt=mergeNotes(remote.notes||{},notes());
    const last=position();
    if(remote.position && (!Number.isFinite(last?.u)||remote.position.u>last.u)){
      cachedPosition=remote.position;
      try{localStorage.setItem(POSITION_KEY,JSON.stringify(cachedPosition))}catch{}
    }
    try{
      localStorage.setItem(KEY,JSON.stringify(done));
      localStorage.setItem(REVIEW_KEY,JSON.stringify(rev));
      localStorage.setItem(NOTES_KEY,JSON.stringify(nt));
    }catch{}
  }

  const mark=id=>{try{const d=finished();d[id]=true;localStorage.setItem(KEY,JSON.stringify(d));}catch{}refresh();pushState({completed:{[id]:true}});};
  const saveNote=(id,text)=>{const rec={t:text,u:Math.max(Date.now(),(notes()[id]?.u||0)+1)};try{const d=notes();d[id]=rec;localStorage.setItem(NOTES_KEY,JSON.stringify(d));}catch{}return pushState({notes:{[id]:rec}}).then(r=>r?.notes?.[id]?.t===text)};

  function enableReader(){
    const link=$('knowledge').querySelector('a');
    if(!link || !document.body.append)return;
    link.hidden=true;
    return import('./reading.js').catch(err=>{
      link.hidden=false;
      console.error('实验内阅读加载失败',err);
    });
  }
  window.MiniOS={enableReader,create,finished,reviews,notes,href,mark,saveNote,refresh,syncState,pushState,position};

  const toggle=document.querySelector('.menu-toggle');if(toggle)toggle.onclick=()=>{const open=$('sidebar').classList.toggle('mobile-open');toggle.setAttribute('aria-expanded',String(open));};
  if(toggle){
    const hideNav=()=>{ if(toggle.getAttribute?.('aria-expanded')==='true'){
      $('sidebar').classList.remove('mobile-open');toggle.setAttribute('aria-expanded','false');
    }};
    $('sidebar')?.addEventListener('click',e=>{if(e.target.closest('a'))hideNav()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')hideNav()});
    document.addEventListener('click',e=>{if(!e.target.closest('#sidebar,.menu-toggle'))hideNav()});
  }
  for(const a of document.querySelectorAll('.jump a'))a.addEventListener('click',event=>{
    event.preventDefault();
    for(const link of document.querySelectorAll('.jump a'))link.removeAttribute('aria-current');
    a.setAttribute('aria-current','location');
    document.querySelector(a.hash)?.scrollIntoView({block:'start'});
  });
  const host=document.querySelector('.local');
  function connection(ok){
    if(host){host.textContent=ok?'本地 Linux 已连接':'连接失败';host.classList.toggle('online',ok)}
  }
  function render(cs){
    chapters=cs;const nav=$('nav');if(!nav)return;
    nav.replaceChildren();const pref=create('a','chapter-link');pref.href='reference.html';pref.append(create('span','chapter-number','序'),create('span','','序章 · 速查手册'));if(page==='reference')pref.classList.add('active');nav.append(pref);const all=cs.flatMap(c=>c.experiments);
    cs.forEach((c,i)=>{
      const group=create('details','nav-group');group.open=c.experiments.some(e=>e.id===current)|| (page==='knowledge' && c.id===Number(new URLSearchParams(location.search).get('ch')||1));
      const s=create('summary','');
      const heading=create(page==='home'?'a':'span',page==='home'?'chapter-link':'',c.title);
      if(page==='home')heading.href='#ch'+c.id;
      s.append(create('span','chapter-number',String(c.id).padStart(2,'0')),heading);
      group.append(s);
      c.experiments.forEach(e=>{const a=create('a','nav-lesson');a.href=href(e);a.dataset.exp=e.id;if(e.id===current){a.classList.add('active');a.setAttribute('aria-current','page');}
        a.append(create('span','nav-check','○'),create('span','',e.lesson+'  '+lessonCatalog[e.id][0]));group.append(a);});nav.append(group);
    });
    refresh();
    if(page==='home')return;
    const currentChapter=chapters.find(c=>c.experiments.some(e=>e.id===current));
    const items=all;
    const index=items.findIndex(e=>e.id===current);
    if(index<0)return;
    nav.querySelector('.active')?.scrollIntoView({block:'nearest'});
    if(currentChapter.experiments.at(-1).id===current && $('next')){
      $('next').textContent=index===items.length-1?'返回课程首页':'进入下一章 →';
    }
    for(const [id,e] of [['prev',items[index-1]],['next',items[index+1]]]){
      if(e && $(id)){
        $(id).href=href(e);
        $(id).title=e.lesson+'  '+lessonCatalog[e.id][0];
        $(id).hidden=false;
      }
    }
    if(index===items.length-1&&$('next')){
      $('next').href='index.html';
      $('next').hidden=false;
    }
  }
  // Only entering a lesson can move the bookmark. A home/notes sync is not a visit.
  const visit=['lab','live'].includes(page)?{id:current,page,u:Date.now()}:undefined;
  window.MiniOS.chapters=syncState(visit).then(()=>fetch('/api/chapters')).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(d=>{connection(true);render(d.chapters);return d.chapters});
  window.MiniOS.chapters.catch(e=>{connection(false);if($('nav'))$('nav').textContent='目录载入失败：'+e.message;});window.addEventListener('storage',refresh);
})();

if(document.body.dataset.note && document.getElementById('task-panel')) MiniOS.enableReader();
