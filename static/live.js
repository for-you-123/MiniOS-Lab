'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, txt, cls) => { const x = document.createElement(tag); if (txt !== undefined) x.textContent = txt; if (cls) x.className = cls; return x; };
  const exp = new URLSearchParams(location.search).get('exp') || 'shell';
  let sessionId = null, busy = false, meta = null, lessonKey = 'shell';

  const ACTION_LABELS = {
    create: '创建子进程', work: '让子进程干活', check_wait: '非阻塞等待(WNOHANG)',
    exit: '让子进程退出', reap: '回收子进程(waitpid)',
    parent_read: '父读 1 字节', parent_read3: '父读 3 字节',
    child_read: '子读 1 字节', child_read3: '子读 3 字节',
    reopen: '子重新 open', rewind: '父 lseek 回 0', finish: '结束实验',
    block_read: '创建阻塞读者', write: '写 HELLO', fill: '非阻塞填充', read: '读',
    drain: '排空缓冲', close_writer: '关闭写端',
    prepare: '建立管道', run_normal: '正常对照', run_challenge: '开始随机排错',
    run_leak:'引导演示', fix: '关闭泄漏写端', finish_limit: '安全结束',
  };
  const actLabel = a => a.startsWith('choose_') ? '关闭 ' + a.slice(7).replace('_', ' 的 FD ') : (ACTION_LABELS[a] || a);

  const call = async body => {
    const r = await fetch('/api/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) throw Object.assign(Error(d.error || ('HTTP ' + r.status)),{status:r.status});
    return d;
  };

  const key='minios-active-v1';
  const save=v=>{try{if(v)sessionStorage.setItem(key,JSON.stringify(v));else sessionStorage.removeItem(key)}catch{}};
  const get=()=>{try{return JSON.parse(sessionStorage.getItem(key))}catch{return null}};
  let report,history=[];
  function render(r){
    if(!report||report.session_id!==r.session_id){
      Learning.mount(exp,meta);
      LabCases.mount(exp,meta);
    }
    report=r;sessionId=r.done?null:r.session_id;
    save(sessionId?{id:sessionId,exp}:null);
    $('restart').hidden=false;$('stop').hidden=r.done;
    $('source').textContent=(r.done?'历史快照':'Linux '+r.kernel)+' · PID '+r.engine_pid;
    $('phase').dataset.phase=r.passed?'pass':r.phase;
    document.querySelector('.observe-body').scrollTop=0;
    $('phase').textContent=r.passed?'已通过验收':r.done&&r.operation==='run_normal'?'正常对照完成 · 不计通过':r.done?'会话已结束 · 未通过':r.phase==='challenge'?'输出超时 · 等待诊断':'第 '+r.step+' 步 · '+({ready:r.lesson==='pipe'&&r.step>0?'管道观测':'就绪',prepared:'管道已建立',shared:'共享偏移',independent:'独立偏移',zombie:'Z · 等待回收',created:'已创建',worked:'计算完成',leak:'等待修复'}[r.phase]||'观测中');
    $('notice').textContent=r.notice;$('detail').textContent=r.detail.replace(/。；/g,'。').replace(/\n；/g,'；');
    $('facts-panel').hidden=false;$('facts').innerHTML=scene(r);
    $('goals').replaceChildren(el('h2','验收条件'),...r.goals.map(g=>el('div',(g.ok?'✓ ':'○ ')+g.label,'milestone'+(g.ok?' done':''))));
    if(r.detail && !history[0]?.textContent.startsWith(r.step+' · '))history.unshift(el('p',r.step+' · '+r.detail));
    $('evidence-panel').hidden=!history.length;$('evidence').replaceChildren(...history.slice(0,exp==='pipe'?8:6));
    $('actions-panel').hidden=r.done;document.body.dataset.ended=String(r.done);$('actions').replaceChildren();
    let actions=r.actions;
    if(r.phase==='challenge'&&!actions.includes('finish_limit')){
      const writes=r.evidence.diagnostic_trace.descriptors.filter(d=>d.pid===r.engine_pid&&d.access==='write');
      actions=writes.map(d=>'choose_'+d.pid+'_'+d.fd);
      $('actions').append(el('p','哪个写端阻止了下游收到 EOF？'));
    }
    for(const a of actions){
      const label=a.startsWith('choose_')?'关闭 FD '+a.split('_')[2]:actLabel(a);
      const b=el('button',label,['run_normal','run_leak','finish'].includes(a)?'ghost':'primary');
      b.onclick=()=>guard(async()=>render(await call({op:'step',session_id:sessionId,step:r.step,action:a})));
      $('actions').append(b);
    }
    Learning.live(r);
    if(!r.passed)LabFriends.live(r);
    if(exp==='process')ProcessUnit.observe(r);
    if(r.passed && typeof window.dispatchEvent==='function')window.dispatchEvent(new Event('lesson-complete'));
    if(r.passed)window.MiniOS.mark(exp);
    $('status').className='status'+(r.passed?' ok':'');
    $('status').textContent=r.passed?'实验通过 · 已记录':r.done&&r.operation==='run_normal'?'对照完成，请重新开始并选择随机排错。':r.done?'本轮未达成全部条件，请重新开始。':'已达成 '+r.goals.filter(x=>x.ok).length+' / '+r.goals.length+' 项';
  }
  async function guard(fn){
    if(busy)return;busy=true;
    try{await fn()}catch(e){
      if(sessionId && (e.status===409 || !e.status)){
        try{
          const current=await call({op:'resume',session_id:sessionId});
          render(current);
          $('status').textContent='已重新同步到第 '+current.step+' 步，请核对现场后继续。';
          return;
        }catch(syncError){e=syncError}
      }
      if(e.status===410 || (sessionId && e.status===500)){
        save(null);sessionId=null;Learning.stop();
        LabFriends.show('stop','会话已结束。请重新开始，读取新一轮数据。');
        $('life-track')?.remove();
        $('actions-panel').hidden=true;$('stop').hidden=true;
        $('phase').textContent='会话已结束 · 下方为历史记录';$('source').textContent='历史快照';document.body.dataset.ended='true';
      }
      $('status').textContent=e.message;$('status').className='status bad';$('restart').hidden=false
    }
    finally{busy=false}
  }
  async function stop(){
    const old=get();
    if(sessionId||old)await call({op:'stop',session_id:sessionId||old.id});
    Learning.stop();save(null);sessionId=null;
    LabFriends.show('stop','本轮资源已释放。可重新开始实验。');
    $('life-track')?.remove();
    $('actions-panel').hidden=true;$('stop').hidden=true;$('phase').textContent='已结束 · 以下是历史记录';$('source').textContent='历史快照';document.body.dataset.ended='true';$('status').textContent='会话已释放';
  }
  async function start(){
    document.querySelector('.lesson-body').scrollTop=0;
    history=[];render(await call({op:'start',lesson:exp}));
  }
  $('restart').onclick=()=>guard(async()=>{await stop();await start()});
  $('stop').onclick=()=>guard(stop);
  document.addEventListener('click',ev=>{
    const a=ev.target.closest('a[href]');
    if(!a||a.getAttribute('href')?.startsWith('#')||a.target||ev.ctrlKey||ev.metaKey||!sessionId)return;
    ev.preventDefault();if(!busy&&confirm('离开会结束当前实验，未通过的进度不会保存。继续吗？'))guard(async()=>{await stop();location.assign(a.href)});
  });
  guard(async()=>{
    for(const c of await window.MiniOS.chapters)for(const e of c.experiments)if(e.id===exp&&e.type==='live')meta={...e,chapter:c.id};
    if(!meta)throw Error('实验不存在，请返回目录。');
    $('knowledge').textContent=meta.knowledge+'　';
    const a=el('a','查看知识点 ↗');a.href='knowledge.html?ch='+encodeURIComponent(meta.chapter)+'&return='+encodeURIComponent('live.html?exp='+exp);a.target='minios-reading';a.rel='opener';$('knowledge').append(a);
    MiniOS.enableReader();
    const old=get();
    if(old?.exp===exp){
      try{render(await call({op:'resume',session_id:old.id}));return}
      catch(e){if(e.status===410)save(null);throw e}
    }
    else if(old)await stop();
    await start();
  });
})();
