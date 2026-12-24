'use strict';
(async()=>{
  const {create:el,finished,notes,href,chapters}=window.MiniOS;
  try{
    const cs=await chapters;
    Learning.log();
    window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
    const all=cs.flatMap(c=>c.experiments), total=all.length;
    const live=all.filter(e=>e.type==='live').length;
    document.querySelector('.catalog-heading p').textContent=(total-live)+' 个命令实验 · '+live+' 个实时实验';
    const counts=new Map(),rows=new Map();
    function updateProgress(){
      const done=finished(), n=all.filter(e=>done[e.id]).length;
      const pct=total?100*n/total:0;
      document.getElementById('stat').textContent=n+' / '+total;
      document.getElementById('percent').textContent=Math.round(pct)+'%';
      document.getElementById('progress-fill').style.width=pct+'%';
      document.getElementById('progress-text').textContent='已完成 '+n+' 个实验 · 共 '+cs.length+' 章';
      for(const [chapter,count] of counts){
        count.textContent=chapter.experiments.filter(e=>done[e.id]).length+' / '+chapter.experiments.length;
      }
      for(const [id,row] of rows){
        row.dataset.done=String(!!done[id]);
        row.querySelector('.lesson-action').textContent=done[id]?'已完成 · 复习':'开始实验';
      }
      if(!total)return;
      const last=MiniOS.position()?.id;
      const start=all.findIndex(e=>e.id===last);
      // Include the current lesson until completed. Wrap only after the last lesson.
      const next=all.find((e,i)=>i>=start&&!done[e.id]);
      const target=next||all.find(e=>!done[e.id])||all[0];
      const fresh=start<0&&n===0, complete=n===total;
      const a=document.getElementById('resume');
      a.href=href(target);
      a.textContent=complete?'复习课程 →':fresh?'开始学习 →':'继续学习 →';
      const label=complete?'全部完成 · 从头复习':fresh?'第一课':target.id===last?'上次学习':
        !next?'回顾未完成实验':start<0?'按目录继续':'下一实验';
      document.getElementById('resume-target').textContent=label+'　'+target.lesson+' '+lessonCatalog[target.id][0];
      a.hidden=false;
    }
    const done=finished();
    cs.forEach(c=>{
      const sec=el('section','chapter');sec.id='ch'+c.id;
      const head=el('div','chapter-head');
      const title=el('div','chapter-title-wrap');
      title.append(el('span','chapter-kicker','CHAPTER '+String(c.id).padStart(2,'0')),el('h3','','第 '+c.id+' 章 · '+c.title));
      const count=el('span','muted');
      counts.set(c,count);
      const links=el('div','chapter-tools');
      const study=el('a','chapter-study','本章知识点');
      study.href='knowledge.html?ch='+c.id;
      links.append(count,study);
      head.append(title,links);
      sec.append(head);
      c.experiments.forEach(e=>{
        const row=el('a','experiment-row');row.href=href(e);
        catalogRow(row,e,done[e.id],el);
        rows.set(e.id,row);
        sec.append(row);
      });
      document.getElementById('chapters').append(sec);
    });
    updateProgress();
    window.addEventListener('storage',updateProgress);
    window.addEventListener('focus',async()=>{await MiniOS.syncState();MiniOS.refresh();updateProgress();window.dispatchEvent(new Event('notes-refreshed'))});
    Notebook.home(cs);
  }catch(e){document.getElementById('stat').textContent='载入失败：'+e.message;}
})();
