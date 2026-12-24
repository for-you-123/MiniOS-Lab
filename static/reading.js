// Switch visible panels without navigating or recreating the terminal.
const key=document.body.dataset.note || new URLSearchParams(location.search).get('exp')
  || (document.body.dataset.page==='live'?'shell':'1_1');
const offsetLesson=key==='3_3';
const sample=Study.samples[key];
const course=await MiniOS.chapters;
const group=course.find(c=>c.experiments.some(e=>e.id===key));
const lesson=group.experiments.find(e=>e.id===key);
if(group.id===2)await import('./knowledge.js');
const el=MiniOS.create;
const panel=document.getElementById('task-panel');
const bar=panel.querySelector('.panel-tab');
const task=panel.querySelector('.lesson-body');
const hint=document.getElementById('knowledge');
const logLink=document.getElementById('log-link');
const quick=document.createElement('section');
quick.id='quick-reading';
quick.className='lesson-body';
quick.hidden=true;
quick.innerHTML=`
  <div class="quick-head">
    <span>文件偏移</span><button type="button" class="expand-reading">展开完整知识点</button>
  </div>
  <p class="quick-question">两个描述符，几个读取位置？</p>
  <p class="quick-lead">文件描述符（FD）是编号。读取位置保存在打开文件描述（OFD）中。</p>
  <div class="quick-compare"></div>
  <details class="quick-predict">
    <summary>head 读完 AB，观察器从哪个字母开始读？</summary>
    <p>从 A 开始。两条命令各自打开文件。head 读了两个字节，只推进了自己的读取位置。观察器重新打开文件，起始偏移仍为 0。</p>
  </details>
  <button class="quick-back" type="button">← 返回实验任务</button>`;

if(!sample && !offsetLesson){
  quick.querySelector('.quick-head span').textContent=lesson.lesson+' 本节知识';
  quick.querySelector('.quick-question').textContent=lessonCatalog[key][0];
  quick.querySelector('.quick-lead').remove();
  quick.querySelector('.quick-predict').remove();
  quick.querySelector('.quick-compare').append(...Study.lessons[key].map(Study.card));
}
let notesView;
if(sample){
  panel.classList.add('study-panel');
  if(group.id===3) ProcessUnit.decorate(key);
  const intro=el('details','study-goal');
  intro.append(el('summary','','学习目标与实验环境'),el('p','',sample.goal),el('p','',sample.env));
  task.querySelector('#brief').after(intro);
  const steps=el('ol','task-list');
  for(const step of sample.steps)steps.append(el('li','',step));
  const renderSteps=()=>task.querySelector('#task').replaceChildren(steps);
  renderSteps();
  const outcome=el('div','expected');
  outcome.append(el('b','','预期结果'),el('p','',sample.expected));
  hint.before(outcome);
  const tips=document.getElementById('tips');
  tips.replaceChildren();
  sample.tips.forEach((s,i)=>{
    const t=el('details','tier');
    t.append(el('summary','',i?'提示 2 · 命令和参数':'提示 1 · 从哪里入手'),el('p','',s));
    t.open=!i;
    tips.append(t);
  });
  if(key==='process'){
    const tiers=Array.from(tips.children);
    window.addEventListener('process-restart',()=>{
      renderSteps();
      tips.replaceChildren(...tiers);
      if(task.hidden)back();
    });
  }
  document.querySelector('#instructions summary').textContent='操作指导 · 分级提示';
  quick.querySelector('.quick-head span').textContent=lesson.lesson+' 本节知识';
  quick.querySelector('.quick-question').textContent=lessonCatalog[key][0];
  quick.querySelector('.quick-lead').textContent=sample.lead||'示例使用另一组文件。请把方法应用到本节任务。';
  quick.querySelector('.quick-predict').remove();
  const topics=Study.lessons[key];
  const cards=topics.map(Study.card);
  cards.forEach((card,i)=>card.open=i===sample.focus);
  quick.querySelector('.quick-compare').append(...cards);
  notesView=el('div','lesson-body study-notes');
  notesView.hidden=true;
  const form=task.querySelector('.note-panel');
  form.open=true;
  form.querySelector('summary').hidden=true;
  notesView.append(el('h2','',lesson.lesson+'  '+lessonCatalog[key][0]),form);
  panel.append(notesView);
}
const dialog=document.createElement('dialog');
dialog.className='reading-dialog';
dialog.setAttribute('aria-labelledby','reading-title');
dialog.innerHTML=`
  <header>
    <button type="button" class="primary">返回 ${lesson.lesson} 实验</button>
    <h2 id="reading-title">第 ${group.id} 章 · ${group.title}</h2>
  </header>
  <div class="reading-layout">
    <nav aria-label="本章知识目录"></nav>
    <article tabindex="0" aria-label="本章知识讲解"></article>
  </div>`;
const chapter=dialog.querySelector('article');
const toc=dialog.querySelector('nav');
const labels=[];
if(!offsetLesson){
  for(const e of group.experiments){
    const section=el('section','lesson-card');section.id='read-'+e.id;
    const title=e.lesson+' '+lessonCatalog[e.id][0];
    labels.push(title);
    section.append(el('h2','',title));
    for(const topic of Study.lessons[e.id]){
      const card=Study.card(topic,0);
      section.append(card);
    }
    chapter.append(section);
  }
}
if(group.id===2){
  chapter.insertAdjacentHTML('beforeend',MiniOS.chapter2);
  chapter.querySelector('#k-experiments').remove();
  if(offsetLesson)quick.querySelector('.quick-compare').append(chapter.querySelector('#k-offset .compare-grid').cloneNode(true));
  labels.push('文件对象','基本 I/O','文件偏移','inode 与链接','目录遍历','文件权限','文件类型','综合练习');
}
if(!offsetLesson)dialog.classList.add('study-full');
const cards=[...chapter.querySelectorAll('.lesson-card')];
const selectSection=index=>{
  Array.from(toc.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
};
function moveTo(i){
  chapter.scrollTop+=cards[i].getBoundingClientRect().top-chapter.getBoundingClientRect().top-12;
  selectSection(i);
}
labels.forEach((s,i)=>{
  const b=MiniOS.create('button','',s);
  b.type='button';
  b.onclick=()=>{moveTo(i);b.scrollIntoView({block:'nearest',inline:'nearest'})};
  toc.append(b);
});
chapter.addEventListener('scroll',()=>{
  const y=chapter.getBoundingClientRect().top+46;
  const atEnd=chapter.scrollHeight-chapter.clientHeight-chapter.scrollTop<2;
  selectSection(atEnd?cards.length-1:Math.max(0,cards.filter(el=>el.getBoundingClientRect().top<=y).length-1));
});
const switcher=MiniOS.create('div','reading-switch');
switcher.innerHTML='<button type="button">实验任务</button><button type="button">相关知识</button>';
const [taskTab,quickTab]=switcher.children;
const expand=quick.querySelector('.expand-reading');
const inline=MiniOS.create('button','quick-link','查看知识点');
inline.type='button';
hint.querySelector('a').replaceWith(inline);
bar.firstElementChild.replaceWith(switcher);
if(sample){
  logLink.textContent='实验笔记';
  switcher.append(logLink);
  hint.replaceChildren(el('span','',sample.label||(key==='3_6'?'读懂列表与格式符':key==='2_5'?'读懂报错与换行':'读懂构建规则')),inline);
}
bar.classList.add('with-reading');
panel.append(quick);
document.body.append(dialog);

let taskScroll=0, pageScroll=0, returnFocus=taskTab;
function draw(view){
  const reading=view==='quick'||view==='full';
  const writing=sample&&view==='notes';
  if((reading||writing) && !task.hidden){
    taskScroll=task.scrollTop;
    pageScroll=window.scrollY;
  }
  if(view!=='full' && dialog.open)dialog.close();
  task.hidden=!!(reading||writing);
  if(sample){
    notesView.hidden=!writing;
    logLink.setAttribute('aria-pressed',String(!!writing));
  }
  quick.hidden=!reading;
  quickTab.setAttribute('aria-pressed',String(reading));
  taskTab.setAttribute('aria-pressed',String(!task.hidden));
  if(view==='full'){
    dialog.showModal();
    const i=cards.findIndex(el=>el.id===(offsetLesson?'k-offset':'read-'+key));
    moveTo(i);
    toc.children[i].scrollIntoView({block:'nearest',inline:'nearest'});
  }else if(writing){
    document.getElementById('note').focus({preventScroll:true});
    if(matchMedia('(max-width:760px)').matches)panel.scrollIntoView({block:'start'});
  }else if(reading){
    quick.scrollTop=0;
    if(matchMedia('(max-width:760px)').matches)panel.scrollIntoView({block:'start'});
  }else{
    task.scrollTop=taskScroll;
    window.scrollTo(0,pageScroll);
    returnFocus.focus({preventScroll:true});
  }
}
function openQuick(e){
  if(!quick.hidden)return;
  returnFocus=e.currentTarget===inline?inline:taskTab;
  history[task.hidden?'replaceState':'pushState']({reading:'quick'},'');
  draw('quick');
  quickTab.focus({preventScroll:true});
}
let returning=false;
function back(){
  if(task.hidden && !returning){
    returning=true;
    history.back();
  }
}
inline.onclick=quickTab.onclick=openQuick;
taskTab.onclick=quick.querySelector('.quick-back').onclick=dialog.querySelector('header button').onclick=back;
expand.onclick=()=>{
  history.replaceState({reading:'full'},'');
  draw('full');
};
dialog.addEventListener('cancel',e=>{e.preventDefault();back()});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&task.hidden){e.preventDefault();back()}
});
let showNote=false, showReview=false;
window.addEventListener('lesson-complete',()=>{
  if(!task.hidden)return;
  showReview=true;
  back();
});
logLink.addEventListener('click',e=>{
  if(sample){
    e.stopImmediatePropagation();
    history[task.hidden?'replaceState':'pushState']({reading:'notes'},'');
    draw('notes');
    return;
  }
  if(!task.hidden)return;
  e.stopImmediatePropagation();
  showNote=true;
  back();
},true);
window.addEventListener('popstate',e=>{
  returning=false;
  draw(e.state?.reading);
  if(showNote){showNote=false;logLink.click()}
  if(showReview){
    showReview=false;
    requestAnimationFrame(()=>document.getElementById('review')?.scrollIntoView({block:'center'}));
  }
});
if(history.state?.reading)draw(history.state.reading);
else{
  taskTab.setAttribute('aria-pressed','true');
  quickTab.setAttribute('aria-pressed','false');
}
window.dispatchEvent(new Event('reader-ready'));
