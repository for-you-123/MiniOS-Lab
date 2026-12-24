'use strict';
// One display preference for the home page and every lesson. All coaching is local.
const LabFriends=(()=>{
  const el=MiniOS.create, $=id=>document.getElementById(id);
  const setting='minios-mascots-hidden-v1';
  let hidden=false;
  try{hidden=localStorage.getItem(setting)==='1'}catch{}
  function face(idx){
    const icon=el('span','friend-face face-'+idx);
    icon.setAttribute('aria-hidden','true');
    return icon;
  }
  function switcher(){
    const button=el('button','unit-toggle');
    button.type='button';
    function draw(){
      document.body.classList.toggle('friends-off',hidden);
      button.textContent=hidden?'显示伙伴':'隐藏伙伴';
    }
    button.onclick=()=>{
      hidden=!hidden;
      try{localStorage.setItem(setting,hidden?'1':'0')}catch{}
      draw();
    };
    window.addEventListener('storage',ev=>{
      if(ev.key===setting){hidden=ev.newValue==='1';draw()}
    });
    draw();
    return button;
  }
  const names=['小米','角角','星仔'];
  const roles={ask:[0,'先想想'],observe:[1,'看现象'],diagnose:[2,'排查现场'],help:[2,'找线索'],stuck:[2,'换个思路'],
    done:[1,'实验通过'],review:[2,'再核对'],stop:[1,'会话结束'],right:[0,'回答正确']};
  function reading(map,chapter){
    const leads=[
      '如何只看系统信息和构建输出，就判断程序在哪个环境运行、为什么构建失败？',
      '两个名字指向同一份文件时，读取位置也一定共享吗？',
      '怎样根据 PID、TID 和状态，区分进程、线程以及已经退出的任务？',
      '一个任务在等待时，应该先查锁、缓冲区，还是通信对象？',
      '程序正在等待数据。哪些证据能区分管道未关闭、连接结束和数据报未到达？'
    ];
    const box=el('section','reading-coach unit-0');
    const caption=el('div',''),label=el('strong',''),question=el('p','');
    caption.setAttribute('aria-live','polite');
    caption.append(label,question);
    box.append(face(0),caption,switcher());
    const entries=[...map.querySelectorAll('.map-entry')];
    let current;
    function focus(entry){
      current=entry;
      const lesson=chapter.experiments.find(x=>x.id===entry?.dataset.lesson);
      label.replaceChildren(el('span','friend-name','小米 · '),document.createTextNode(lesson?lesson.lesson+' 阅读问题':'本章导读'));
      question.textContent=lesson?LabCases.get(lesson.id)[4]:leads[Number(chapter.id)-1];
    }
    focus(entries.find(d=>d.open));
    for(const d of entries)d.addEventListener('toggle',()=>{
      if(d.open)focus(d);
      else if(d===current)focus(entries.find(x=>x.open));
    });
    return box;
  }
  let root,icon,person,stage,copy,help,key,mobile,stalls=0;
  function mount(id){
    const head=document.querySelector('.lesson-head');
    if(!head?.isConnected)return;
    key=id;
    const intro=$('scenario')||head.querySelector('p');
    if(!root){
      root=head.firstElementChild;
      root.id='coach';
      const title=root.querySelector('h1');
      const titleRow=el('div','coach-title');
      title.before(titleRow);
      titleRow.append(title,switcher());
      intro.hidden=true;
      icon=face(0);
      const line=el('div','coach-line');
      const phrase=el('span','coach-phrase');
      phrase.setAttribute('role','status');
      phrase.setAttribute('aria-atomic','true');
      person=el('b','friend-name');
      stage=el('b','coach-stage');
      copy=el('span','coach-text');
      help=el('button','coach-help','看提示');
      help.id='coach-help';help.type='button';
      help.onclick=openHint;
      const form=$('form');
      if(form&&$('terminal')){
        mobile=el('button','terminal-coach');
        mobile.type='button';
        mobile.hidden=true;
        mobile.onclick=openHint;
        mobile.append(face(2),el('span',''),el('b','','看提示 ›'));
        form.before(mobile);
      }
      phrase.append(person,stage,copy);
      line.append(phrase,help);
      root.prepend(icon);
      intro.before(line);
    }
    const unit=typeof ProcessUnit!=='undefined'&&ProcessUnit.welcome(id);
    show(unit?unit[0]:'ask',unit?unit[1]:intro.textContent);
  }
  function openHint(){
    const tab=$('tab0'),details=$('instructions')||document.querySelector('#help details');
    if(tab){
      if(tab.getAttribute('aria-expanded')!=='true')tab.click();
      tab.scrollIntoView({block:'center'});
      tab.focus({preventScroll:true});
    }else if(details){
      const body=details.closest('.lesson-body');
      const reveal=()=>{
        details.open=true;
        const first=details.querySelector('details.tier');
        if(first)first.open=true;
        details.scrollIntoView({block:'center'});
        details.querySelector('summary')?.focus({preventScroll:true});
      };
      if(body?.hidden){
        window.addEventListener('popstate',()=>requestAnimationFrame(reveal),{once:true});
        document.querySelector('.reading-switch button')?.click();
      }else reveal();
    }
  }
  let lastTip='';
  function show(state,text,alternative){
    if(!root)return;
    stalls=state==='help'?(text===lastTip?stalls+1:1):0;
    lastTip=stalls?text:'';
    if(stalls>1)text=alternative||'试着先看思路提示，再回到刚才出错的那一步。';
    if(stalls>1)state='stuck';
    const [i,tag]=roles[state];
    root.dataset.state=state;
    root.className='coach unit-'+i;
    icon.className='friend-face face-'+i;
    person.textContent=names[i];
    stage.textContent=tag;
    copy.textContent=text;
    help.hidden=!stalls||!($('instructions')||$('tab0')||document.querySelector('#help details'));
    help.textContent=stalls>1?'展开思路提示':'看提示';
    if(mobile){
      mobile.hidden=help.hidden;
      mobile.children[1].textContent=text;
    }
  }
  function done(){
    if(!root)return;
    show('done',LabCases.get(key)[3]);
  }
  function command(r,prior,msg,needsHelp,alternative){
    if(!root)return;
    const count=r.milestones.filter(x=>x.ok).length;
    const next=r.milestones.find(x=>!x.ok);
    if(key==='2_5'&&r.exit&&count>prior)
      return show('observe','这次失败符合预期。找出报错里的文件名，再对照 Makefile 的依赖列表。');
    if(needsHelp){
      // Rejected commands may have no milestone array entries. Retain the last validated checks.
      const checks=document.querySelectorAll('#milestones .milestone');
      const reached=i=>r.milestones[i]?.ok??checks[i]?.classList.contains('done');
      if(key==='1_1')alternative=reached(0)?'用 cat 打开 /etc/os-release，找出 NAME 所在行。':'把命令拆开检查。uname 查询系统信息，-s 只取内核名。';
      else if(key==='2_5'&&reached(0)&&!reached(1))alternative='查看 Makefile 中 app 那一行，冒号右边列着哪些文件？';
      else if(document.querySelector('.fill-command')&&count===0&&checks.length===1)
        alternative='点「填入观察命令」后按 Enter。'+alternative;
      return show('help',msg,alternative);
    }
    if(count>prior&&next)return show('observe','已完成 '+count+' 项。接下来核对「'+next.desc+'」。');
    show('observe',msg);
  }
  function live(r){
    if(!root)return;
    if(r.done)return show('stop',r.operation==='run_normal'?'正常运行可作对照。重新开始，进入随机排错试试。':'这轮还没有满足全部条件。对照验收列表再试一次。');
    if(!r.step)return;
    const f=r.facts;
    if(key==='shell'){
      if(r.operation?.startsWith('choose_'))return show('help','刚才选的写端未解除阻塞。把下游读端的 pipe 编号与控制进程的写端逐个配对。','先找控制进程的 PID，再沿着同一条 pipe 查找它持有的写端。');
      return show('observe',r.phase==='challenge'?'先找到仍在等数据的读端。哪一个写端指向同一条管道？':'比较正常输出和超时现场，留意是否仍有进程持有写端。');
    }
    if(key==='pipe'){
      const read=f.last_read;
      if(r.operation==='read'&&read){
        if(read.return===0)return show('observe','这次 read 返回 0。核对缓冲区剩余字节数和写端状态。');
        if(read.return<0&&read.errno===11)return show('observe','EAGAIN 表示暂时读不到数据。再看写端是否还开着。');
        if(read.return>0)return show('observe','本次读到 '+read.return+' 字节。再看缓冲区剩余量和写端状态。');
      }
      if(r.operation==='close_writer')return show('observe','写端已关闭。还有 '+f.unread+' 字节未读，下一次读取会返回什么？');
      return show('observe',r.operation==='write'?'检查读者是否被唤醒，再看缓冲区还有多少字节。':'看看读者在等什么，尝试写入一条消息。');
    }
    if(key==='process')return show('observe',r.phase==='zombie'?'子进程已经退出。记下 PID 和退出码，再执行回收。':'核对本轮子 PID，比较退出前后等待操作的返回值。');
    if(key==='fd')show('observe',f.relationship==='shared'?'比较两条轨道，读一次会移动几个位置标记？':'分别记下两个偏移，检查下次读取从哪里开始。');
  }
  function quiz(ok){
    if(root)show(ok?'right':'review',ok?LabCases.get(key)[4]:LabCases.get(key)[3]);
  }
  return {face,switcher,mount,show,command,done,live,quiz,reading};
})();
