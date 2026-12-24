'use strict';
// One search and filtering implementation for the home section and the in-page reader.
const Notebook=(()=>{
  const {create:el,chapters,notes,href}=MiniOS;
  const $=id=>document.getElementById(id);
  const page=document.body.dataset.page;
  const current=document.body.dataset.note||new URLSearchParams(location.search).get('exp')||
    ({lab:'1_1',live:'shell'})[page];
  const showNote=()=>{
    if($('log-link'))$('log-link').click();
    else if($('note')){
      const n=$('note'); n.parentElement.open=true;
      n.scrollIntoView({block:'center'});n.focus({preventScroll:true});
    }
  };
  function mount(cs,input,list,modal){
    const entries=new Map([['reference',{title:'速查手册',path:'reference.html',ch:'ref'}]]);
    const select=el('select','note-filter');
    select.setAttribute('aria-label','按章节筛选笔记');
    const add=(id,label)=>{
      const opt=el('option','',label);opt.value=id;select.append(opt);
    };
    add('','全部章节');
    for(const c of cs){
      add(c.id,'第 '+c.id+' 章 · '+c.title);
      for(const e of c.experiments)
        entries.set(e.id,{title:e.lesson+'  '+lessonCatalog[e.id][0],path:href(e),ch:String(c.id)});
    }
    add('ref','速查手册');
    const count=el('p','note-count muted');
    count.setAttribute('role','status');
    input.after(select);
    list.before(count);
    function render(){
      const q=input.value.trim().toLowerCase();
      const all=Object.entries(notes()).filter(([id,n])=>entries.has(id)&&n?.t?.trim());
      const matches=all.filter(([id,n])=>{
        const row=entries.get(id);
        return (!select.value||select.value===row.ch)&&(row.title+' '+n.t).toLowerCase().includes(q);
      }).sort((a,b)=>b[1].u-a[1].u);
      count.textContent='显示 '+matches.length+' / '+all.length+' 篇 · 按最近编辑排序';
      list.replaceChildren();
      if(!matches.length)list.append(el('p','muted',all.length?'没有匹配的笔记，试试其他关键词或章节。':'暂无笔记。在实验页点击「实验笔记」写下你的观察，内容会自动保存。'));
      for(const [id,n] of matches){
        const row=entries.get(id);
        const entry=el('article','note-item');
        const head=el('div','ref-head');
        head.append(el('strong','notetitle',row.title),el('small','',n.u?new Date(n.u).toLocaleString('zh-CN'):''));
        const here=current===id&&$('note');
        const link=el(here?'button':'a','note-return',here?'回到当前实验':id==='reference'?'查看手册笔记 →':'返回对应实验 →');
        if(here)link.onclick=()=>{modal.close();showNote()};
        else link.href=row.path+'#my-note';
        entry.append(head,el('pre','',n.t),link);
        list.append(entry);
      }
    }
    input.oninput=select.onchange=render;
    window.addEventListener('storage',render);
    window.addEventListener('notes-refreshed',render);
    render();
    return render;
  }
  let dialog,render;
  async function open(){
    window.dispatchEvent(new Event('notes-before-open'));
    const cs=await chapters;
    if(!dialog){
      dialog=el('dialog','notebook');dialog.id='notebook';
      dialog.setAttribute('aria-labelledby','notebook-title');
      dialog.innerHTML='<header><h2 id="notebook-title">我的笔记</h2><button type="button" class="ghost">关闭</button></header>'+
        '<div class="note-search"><input type="search" aria-label="搜索我的笔记" placeholder="搜索编号、标题或正文"></div><div class="note-results"></div>';
      dialog.querySelector('button').onclick=()=>dialog.close();
      document.body.append(dialog);
      render=mount(cs,dialog.querySelector('input'),dialog.querySelector('.note-results'),dialog);
    }
    render();
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('input').focus();
    await MiniOS.syncState();
    window.dispatchEvent(new Event('notes-refreshed'));
  }
  document.querySelector('.notebook-open').onclick=open;
  if(location.hash==='#my-note' && $('note')){
    chapters.then(()=>{
      // A lesson with a separate notes tab mounts after the terminal is ready.
      if((page==='lab'||page==='live')&&typeof Study!=='undefined'&&Study.samples[current]){
        window.addEventListener('reader-ready',showNote,{once:true});
      }else requestAnimationFrame(showNote);
    });
  }
  return {open,home:cs=>mount(cs,$('noteq'),$('notes-box'),null)};
})();
