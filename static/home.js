'use strict';
(async()=>{
  const {create:el,finished,notes,href,chapters}=window.MiniOS;
  try{
    const cs=await chapters;
    Learning.log();
    window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
    const done=finished(), all=cs.flatMap(c=>c.experiments), n=all.filter(e=>done[e.id]).length, total=all.length;
    document.getElementById('stat').textContent=n+' / '+total;
    document.getElementById('progress-fill').style.width=(total?100*n/total:0)+'%';
    document.getElementById('progress-text').textContent='已完成 '+n+' 个实验 · 共 '+cs.length+' 章';
    const live=all.filter(e=>e.type==='live').length;
    document.querySelector('.catalog-heading p').textContent=(total-live)+' 个命令实验 · '+live+' 个实时实验';
    const resume=all.find(e=>!done[e.id])||all[0];
    if(resume){const a=document.getElementById('resume');a.href=href(resume);a.textContent=n&&n<total?'继续学习 →':n===total?'复习课程 →':'开始学习 →';}
    cs.forEach(c=>{
      const sec=el('section','chapter');sec.id='ch'+c.id;
      const head=el('div','chapter-head');
      const title=el('div','chapter-title-wrap');
      title.append(el('span','chapter-kicker','CHAPTER '+String(c.id).padStart(2,'0')),el('h3','','第 '+c.id+' 章 · '+c.title));
      head.append(title,el('span','muted',c.experiments.filter(e=>done[e.id]).length+' / '+c.experiments.length+' 已完成'));
      sec.append(head);
      c.experiments.forEach(e=>{
        const row=el('a','experiment-row');row.href=href(e);
        catalogRow(row,e,done[e.id],el);
        sec.append(row);
      });
      document.getElementById('chapters').append(sec);
    });
    const notesBox=document.getElementById('notes-box');
    if(notesBox){
      const titleOf={reference:'速查手册'};
      all.forEach(e=>titleOf[e.id]=lessonCatalog[e.id][0]);
      const renderNotes=(f='')=>{
        const arr=Object.entries(notes()).filter(([k,v])=>Object.hasOwn(titleOf,k)&&v&&typeof v.t==='string'&&v.t.trim()&&((titleOf[k]||k).toLowerCase().includes(f)||v.t.toLowerCase().includes(f)));
        arr.sort((a,b)=>(b[1].u||0)-(a[1].u||0));notesBox.replaceChildren();
        if(!arr.length){notesBox.append(el('p','muted','还没有笔记。进入任意实验，记录你的观察和结论。'));return;}
        for(const [k,v] of arr){
          const item=el('div','note-item'),head=el('div','ref-head');
          head.append(el('span','notetitle',titleOf[k]||k),el('span','muted',v.u?new Date(v.u).toLocaleString():''));
          item.append(head,el('pre','',v.t));notesBox.append(item);
        }
      };
      renderNotes();const q=document.getElementById('noteq');
      if(q)q.addEventListener('input',()=>renderNotes(q.value.trim().toLowerCase()));
    }
  }catch(e){document.getElementById('stat').textContent='载入失败：'+e.message;}
})();
