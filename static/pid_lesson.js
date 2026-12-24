'use strict';
// The two readings come from the same invocation of the Linux fork-exec probe.
// An exercise uses different, labelled example IDs. It never updates the lab grade.
const PidLesson=(()=>{
  const el=MiniOS.create, $=id=>document.getElementById(id);
  const parse=out=>{
    const match=/^fork_pid=(\d+); exec_pid=(\d+); same_pid=1; exit=0\s*$/.exec(out||'');
    if(!match||match[1]!==match[2]||Number(match[1])<=0)return null;
    return {fork:match[1],exec:match[2]};
  };
  let update;
  function review(box,first,choice,recordFirst){
    box.classList.add('pid-review');
    const evidence=el('div','');evidence.id='pid-evidence';
    const append=el('button','ghost','追加观察记录到笔记');append.id='pid-append';
    const verdict=!choice?'未预测':choice==='保持不变'?'预测一致':'与预测不同';
    const readings=el('div','pid-pair');
    const caption=el('div','pid-caption');
    const run=el('b','');
    caption.append(run,el('span','',choice?verdict+' · 原选「'+choice+'」':verdict));
    evidence.append(caption,readings,el('p','pid-why','fork 创建子进程。exec 只替换程序，所以新程序报告的 PID 与父进程记录的子进程 PID 相同。'));
    const previous=el('p','pid-previous');
    previous.hidden=true;
    evidence.append(previous);
    let count=0,last;
    update=pair=>{
      count++;
      run.textContent='本机观测 · 第 '+count+' 次';
      if(last){
        previous.hidden=false;
        previous.textContent='上次 PID 为 '+last+'。'+(last===pair.fork?
          '系统可能复用编号。比较同一次运行的两项来判断 exec 的作用。':
          '重新运行会再次 fork。跨轮编号可以不同，同一轮内 exec 保留编号。');
      }
      last=pair.fork;
      readings.replaceChildren();
      for(const [name,value] of [['fork_pid',pair.fork],['exec_pid',pair.exec]]){
        const cell=el('div','pid-cell');
        cell.append(el('code','',name),el('strong','',value));
        readings.append(cell);
      }
      readings.firstElementChild.after(el('span','pid-equal','='));
      append.disabled=false;
      append.textContent='追加观察记录到笔记';
      append.onclick=()=>{
        const note=$('note');
        const text='【3.1 本机观测】fork_pid='+pair.fork+'，exec_pid='+pair.exec+'，same_pid=1，exit=0。'+
          (choice?'执行前预测「'+choice+'」，'+verdict+'。':'')+'\n我的解释：';
        note.value+=(note.value?'\n\n':'')+text;
        note.dispatchEvent(new Event('input',{bubbles:true}));
        append.disabled=true;
        append.textContent='已追加本次数据';
        $('log-link').click();
        note.setSelectionRange(note.value.length,note.value.length);
      };
      if(count>1)evidence.scrollIntoView({block:'nearest'});
    };
    update(first);
    const challenge=el('form','pid-challenge');
    challenge.id='pid-check';
    const task=el('p','pid-story');
    const title=el('h3','','换个场景 · 模拟推演');
    const row=el('div','pid-row');
    const value=el('input','');value.id='pid-value';
    value.inputMode='numeric';value.autocomplete='off';value.placeholder='填写 PID';
    value.setAttribute('aria-label','新程序的 PID');
    const submit=el('button','primary','核对判断');
    submit.type='submit';
    const feedback=el('div','');feedback.id='pid-feedback';feedback.setAttribute('role','status');
    const note=el('small','','首次判断会记入学习记录。可以重试，不影响实验进度。');
    const another=el('button','ghost','换一题');another.type='button';another.hidden=true;
    row.append(value,submit,another);
    challenge.append(title,task,row,feedback,note);
    let question=0,attempt=0,owner,ids;
    function newQuestion(){
      ids=[];
      while(ids.length<3){
        const pid=String(1000+Math.floor(Math.random()*8000));
        if(!ids.includes(pid)&&pid!==first.fork)ids.push(pid);
      }
      owner=question===0?Math.floor(Math.random()*3):(owner+1+Math.floor(Math.random()*2))%3;
      question++;
      const number=i=>{
        const n=el('b','',ids[i]);n.dataset.pid=String(i);return n;
      };
      task.replaceChildren('父进程 A（',number(0),'）用 fork 创建 B（',number(1),'），B 再用 fork 创建 C（',number(2),'）。',
        '随后 ','ABC'[owner],' 调用 exec 成功加载新程序。新程序的 PID 是多少？');
      value.value='';value.disabled=false;submit.hidden=false;another.hidden=true;
      feedback.textContent='';attempt=0;
      if(question>1)value.focus();
    }
    another.onclick=newQuestion;
    challenge.onsubmit=e=>{
      e.preventDefault();
      if(value.disabled)return;
      const answer=value.value.trim();
      if(!/^[1-9]\d*$/.test(answer)){
        feedback.textContent='请填写一个正整数 PID。';value.focus();return;
      }
      const correct=answer===ids[owner];
      if(question===1 && attempt===0){
        recordFirst(correct);
        note.textContent=correct?'首次判断正确，已记录。':'首次判断已记录为待复习，重试不覆盖首答。';
      }
      attempt++;
      feedback.className=correct?'ok':'bad';
      if(!correct){
        const at=ids.indexOf(answer);
        feedback.textContent=(at===0?'这是父进程 A 的编号。':at>0?'这是进程 '+'ABC'[at]+' 的编号。':'本题只使用上面三个模拟编号。')+
          '找出谁调用了 exec，沿用它自己的编号。';
        value.select();
      }else{
        feedback.textContent=(attempt===1?'答对了。':'重试答对了。')+'执行 exec 的是 '+'ABC'[owner]+'，编号仍为 '+ids[owner]+'。';
        value.disabled=true;submit.hidden=true;another.hidden=false;
      }
      feedback.scrollIntoView({block:'nearest'});
    };
    newQuestion();
    box.append(evidence,append,challenge);
  }
  return {parse,review,repeat:pair=>update?.(pair)};
})();
