'use strict';
// A common learning path across three separate Linux experiments.
const ProcessUnit=(()=>{
  const el=MiniOS.create, $=id=>document.getElementById(id);
  const team=[
    ['4_3','小米','创建与替换','换了程序，PID 会变吗？','先看父进程记下的子进程编号，再看新程序报告的编号。'],
    ['4_4','角角','退出与观察','退出了，为什么还看得到？','这次用新进程拍两张快照。留意状态 Z 出现在哪一步。'],
    ['process','星仔','回收与排错','谁来回收这个子进程？','这次由你控制新进程。看到 Z 时先停一下，核对父进程和子进程的编号。']
  ];
  const {face,switcher}=LabFriends;
  function links(current){
    const nav=el('nav',current?'unit-nav':'unit-cards');
    nav.setAttribute('aria-label','进程生命周期');
    team.forEach(([key,name,title,question],i)=>{
      const a=el('a','unit-item unit-'+i);
      a.href=MiniOS.href({id:key,type:key==='process'?'live':'lab'});
      if(key===current)a.setAttribute('aria-current','page');
      if(!current){
        const info=el('span','unit-info');
        info.append(el('b','','3.'+(i+1)+'  '+title),el('span','',question));
        a.append(face(i),info,el('span','unit-go','›'));
      }else{
        a.textContent='3.'+(i+1)+' '+['创建','退出','回收'][i];
      }
      nav.append(a);
    });
    return nav;
  }
  const home=document.querySelector('.unit-entry');
  if(home?.isConnected){
    const head=el('div','unit-heading');
    head.append(el('h2','','进程生命周期'),el('span','','第三章 · 连续实验'),switcher());
    home.append(head,links());
  }
  function decorate(key){
    const i=team.findIndex(t=>t[0]===key);
    if(i<0)return;
    const brief=$('brief');
    const head=el('div','unit-heading in-lesson');
    head.append(links(key));
    $('scenario').after(head);
    brief.hidden=true;
    if(key==='process'&&$('actions-panel'))$('actions-panel').classList.add('unit-actions');
  }
  function addNote(button,text){
    button.type='button';
    button.onclick=()=>{
      const n=$('note');
      n.value+=(n.value?'\n\n':'')+text+'\n我的解释：';
      n.dispatchEvent(new Event('input',{bubbles:true}));
      button.disabled=true;
      button.textContent='已追加本轮记录';
      $('log-link').click();
      n.setSelectionRange(n.value.length,n.value.length);
    };
  }
  function snapshot(out){
    const m=/^child=(\d+); state=(Z); exit_status=(\d+)\s+reaped=1; code=(\d+)\s*$/.exec(out||'');
    if(!m||!$('review'))return;
    const [,pid,state,before,after]=m;
    const box=el('section','exit-snapshot');box.id='exit-snapshot';
    const diagram=el('div','zone-pair');
    function block(title,value,detail){
      const b=el('div','');
      b.append(el('small','',title),el('strong','',value),el('span','',detail));
      return b;
    }
    diagram.append(block('回收前','状态 '+state,'退出码 '+before),el('span','life-next','→'),block('waitpid 后','已回收','退出码 '+after));
    const save=el('button','save-observation','追加退出记录到笔记');
    addNote(save,'【3.2 历史快照】child='+pid+'，state='+state+'，exit_status='+before+'。回收后 reaped=1，code='+after+'。');
    box.append(el('b','','历史快照 · 子进程 '+pid),diagram,el('p','','Z 表示已经退出。命令结束时，父进程已经读走退出状态，完成回收。'),save);
    $('exit-snapshot')?.remove();
    $('review').prepend(box);
    const pred=$('prediction');
    if(pred){
      const result=pred.querySelector('.muted');
      if(result?.textContent)diagram.after(el('p','snapshot-result',result.textContent));
      pred.hidden=true;
    }
    if(!box.closest('[hidden]'))box.scrollIntoView({block:'start'});
  }
  let session;
  function observe(r){
    if(session!==r.session_id){
      if(document.querySelector('.reading-switch'))window.dispatchEvent(new Event('process-restart'));
      session=r.session_id;
      $('diagnosis')?.remove();
    }
    let track=$('life-track');
    if(!track){
      track=el('section','life-track');
      track.id='life-track';
      track.setAttribute('aria-label','本轮进程状态');
      $('phase').after(track);
    }
    const f=r.facts;
    const child=r.processes.find(p=>p.pid===f.child_pid);
    const z=child?.state==='Z'||r.phase==='zombie';
    const done=!!f.reaped;
    const stage=done?3:z?2:f.child_pid?1:0;
    const header=el('div','life-heading');
    header.append(el('b','',r.done?'本轮记录':'本轮进程'),el('span','',f.child_pid?'子 PID '+f.child_pid:'等待创建'));
    const path=el('ol','life-path');
    ['创建','退出 · Z','已回收'].forEach((name,i)=>{
      const item=el('li',stage>i?'reached':'',stage<=i&&i===2?'待回收':name);
      if(stage===i+1)item.setAttribute('aria-current','step');
      path.append(item);
    });
    const detail=el('p','life-result',done?'waitpid 已回收子进程，退出码 '+f.exit_code+'。':z?'当前状态 Z，退出码 '+f.exit_code+'。父进程尚未回收。':
      f.wait_nonblock===0?'WNOHANG 返回 0，子进程还没有退出。':
      child?'当前状态 '+child.state+'，父进程 PID '+r.engine_pid+'。':'先在实验任务中创建子进程。');
    track.replaceChildren(header,path,detail);
    if(r.passed){
      const bar=el('div','life-tools');
      const practice=el('button','primary','独立排错');
      practice.onclick=openCase;
      const note=el('button','ghost','记录到笔记');
      addNote(note,'【3.3 本机观测】父 PID '+r.engine_pid+'，子 PID '+f.child_pid+'。'+
        (f.wait_nonblock===0?'WNOHANG 返回 0。':'')+'观察到 Z，waitpid 回收后退出码为 '+f.exit_code+'，状态字为 '+f.wait_status+'。');
      bar.append(practice,note);
      track.append(bar);
    }
  }
  // This offline exercise operates on invented data. It never makes a command request.
  function openCase(){
    if($('diagnosis')){$('diagnosis').showModal();return}
    const modal=el('dialog','diagnosis');
    modal.id='diagnosis';
    modal.setAttribute('aria-labelledby','diagnosis-title');
    modal.innerHTML='<header><div><small>第三章 · 模拟现场</small><h2 id="diagnosis-title">谁在等待回收？</h2></div><button type="button" class="ghost">返回实验</button></header>'+
      '<form><div class="diagnosis-intro"><p>你负责父进程 <b id="case-parent"></b>。找出它已退出、尚未回收的直接子进程，再选择父进程的处理方式。</p></div>'+
      '<table><thead><tr><th>选择</th><th>PID</th><th>PPID</th><th>状态</th></tr></thead><tbody></tbody></table>'+
      '<label>下一步操作<select required><option value="">请选择</option><option value="signal">再向选中的进程发送终止信号</option><option value="wait">对选中的子进程调用 waitpid</option><option value="ignore">等待它继续执行用户代码</option></select></label>'+
      '<div id="diagnosis-result" role="status"></div><footer><button class="primary" type="submit">验证方案</button><button type="button" class="ghost" hidden>换一个现场</button></footer>'+
      '<small>编号与状态均为模拟数据。不会操作系统进程，也不计入课程进度。</small></form>';
    document.body.append(modal);
    modal.querySelector('header button').onclick=()=>modal.close();
    modal.querySelector('.diagnosis-intro').prepend(face(2));
    const form=modal.querySelector('form'),body=modal.querySelector('tbody');
    const result=$('diagnosis-result'),again=modal.querySelector('footer .ghost');
    const submit=modal.querySelector('button[type=submit]');
    let owner,rows;
    function reset(){
      form.reset();
      result.textContent='';result.className='';
      again.hidden=true;submit.hidden=false;body.replaceChildren();
      form.querySelector('select').disabled=false;
      const nums=new Set();
      while(nums.size<6)nums.add(1000+Math.floor(Math.random()*8000));
      const [a,b,x,y,z,v]=nums;
      owner=a;$('case-parent').textContent=a;
      rows=[[x,a,'Z'],[y,b,'Z'],[z,a,'S'],[v,a,'R']];
      for(let i=rows.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [rows[i],rows[j]]=[rows[j],rows[i]];
      }
      rows.forEach(([id,parent,state],i)=>{
        const tr=el('tr',''),td=el('td',''),choice=el('input','');
        choice.type='radio';choice.value=i;choice.name='child';choice.required=true;
        choice.setAttribute('aria-label','选择 PID '+id);
        td.append(choice);
        tr.append(td,el('td','',String(id)),el('td','',String(parent)),el('td','',state));
        tr.onclick=()=>{if(!choice.disabled)choice.checked=true};
        body.append(tr);
      });
    }
    form.onsubmit=ev=>{
      ev.preventDefault();
      const picked=body.querySelector('input:checked');
      if(!picked)return;
      const [id,parent,state]=rows[Number(picked.value)];
      const action=form.querySelector('select');
      result.className='bad';
      if(parent!==owner)result.textContent='这个进程的 PPID 为 '+parent+'，应由它自己的父进程处理。再比较 PPID。';
      else if(state!=='Z')result.textContent=state==='S'?'S 表示正在睡眠等待。找一行已经退出的记录。':'R 表示正在运行或可运行。先确认进程是否已经退出。';
      else if(action.value==='signal')result.textContent='它已经退出。再次发送信号不能回收退出记录，想想父进程该怎么做。';
      else if(action.value!=='wait')result.textContent='它已经停止执行，退出记录需要父进程读取。';
      else{
        result.className='ok';
        result.textContent='诊断正确。PID '+id+' 的 PPID 是 '+owner+'，状态为 Z。由父进程执行 waitpid('+id+', &status, 0) 读取退出状态并回收。';
        submit.hidden=true;again.hidden=false;action.disabled=true;
        body.querySelectorAll('input').forEach(x=>x.disabled=true);
      }
      result.scrollIntoView({block:'nearest'});
    };
    again.onclick=()=>{reset();body.querySelector('input').focus()};
    reset();modal.showModal();
  }
  function welcome(key){
    const i=team.findIndex(t=>t[0]===key);
    if(i>=0)return [['ask','observe','diagnose'][i],team[i][4]];
  }
  return {decorate,snapshot,observe,welcome};
})();
