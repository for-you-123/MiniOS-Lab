'use strict';
// 通用「我的笔记」：自动绑定到页面里的 <textarea id="note">，按页面/实验持久化。
(() => {
  const note = document.getElementById('note');
  if (!note || !window.MiniOS) return;
  const link=document.getElementById('log-link');
  if(link)link.onclick=()=>{note.parentElement.open=true;note.scrollIntoView({block:'center'});note.focus({preventScroll:true})};
  const key = document.body.dataset.note || new URLSearchParams(location.search).get('exp') || ({lab:'1_1',live:'shell'})[document.body.dataset.page] || document.body.dataset.page || 'home';
  let timer, dirty=false, revision=0;
  const status=note.parentElement.querySelector('.muted');
  const all=MiniOS.create('button','all-notes','查看全部笔记 →');
  all.type='button';
  all.onclick=()=>Notebook.open();
  status.setAttribute('role','status');
  status.after?.(all);
  const apply=()=>{
    if(!revision)note.value=MiniOS.notes()[key]?.t||'';
  };
  function flush(){
    if(!dirty)return;
    clearTimeout(timer);
    const version=revision;
    dirty=false;
    MiniOS.saveNote(key,note.value).then(ok=>{
      if(version===revision)status.textContent=ok?'已保存到本机。':'尚未确认保存，请检查服务或其他页面的新笔记。';
    });
  }
  note.addEventListener('input',()=>{
    revision++;dirty=true;
    status.textContent='正在保存…';
    clearTimeout(timer);timer=setTimeout(flush,600);
  });
  window.addEventListener('pagehide',flush);
  window.addEventListener('notes-before-open',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
  MiniOS.chapters.then(apply,apply);
})();