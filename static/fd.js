'use strict';
const $=id=>document.getElementById(id);
let stage=0,guess='',attempts=0;
const action=(t,n)=>'<button class="go" data-do="show('+n+')">'+t+'　→</button>';
const option=(t,n)=>'<button data-do="choose('+n+')">'+t+'</button>';
function draw(r,history=false){
$('task').parentElement?.scrollTo(0,0);
const n=stage=r.step-1,f=r.facts,ps=r.processes;
const a=ps[0]?.fds[0]?.offset,b=ps[1]?.fds[0]?.offset;
if(!Number.isInteger(a)||!Number.isInteger(b))throw Error('未取得本轮偏移，请检查 /proc 访问条件。');
const shared=f.relationship==='shared';
const prompts=['对照两条轨道，父进程读取后，子进程的偏移会怎么变？','父进程已经读走 3 字节。子进程下次会读到哪个字母？','子进程实际读到 '+f.last_read?.data+'。怎样让它单独从头开始？','现在父进程偏移为 '+a+'，子进程偏移为 '+b+'。下一次读取会影响谁？','根据回收前的快照，分别跟踪两个独立的读取位置。'];
LabFriends.show(n===1||n===4?'ask':'observe',prompts[n]);
$('steps').innerHTML=['读取日志','预测结果','修复代码','验证偏移','独立判断'].map((t,i)=>'<span class="'+(i===n?'on':i<n?'past':'')+'">0'+(i+1)+'　'+t+'</span>').join('');
const bar=(name,x,k)=>'<div class="track"><div class="line"><strong>'+name+'</strong><span class="num">偏移 '+x+'</span></div><div class="cells">'+[...f.sample].map((v,i)=>'<b class="'+(i===x?k:'')+'">'+v+'</b>').join('')+'</div><div class="cells idx">'+[...f.sample].map((v,i)=>'<i>'+i+'</i>').join('')+'</div></div>';
$('screen').innerHTML='<div class="line"><strong>文件读取位置</strong><span class="tag">'+(history?'历史快照':'Linux 实时采样')+'</span></div><div class="line meta"><small>同一文件 · inode '+ps[0].fds[0].inode+'</small><small>快照 0'+(n+1)+' / 05</small></div>'+bar('父进程 · OFD A',a,'cur')+bar('子进程 · OFD '+(shared?'A':'B'),b,'kid')+'<div class="key">高亮格是下一次读取的位置，下方数字是字节偏移。</div>';
const facts=['父子进程都指向文件开头。','父进程读到 '+f.last_read?.data+'。子进程还没读，偏移也到了 '+b+'。','子进程读到 '+f.last_read?.data+'，父进程的偏移也变成了 '+a+'。','子进程重新打开同一文件，偏移回到 0。父进程仍停在 '+a+'。','子进程读到 '+f.last_read?.data+'，偏移变为 '+b+'。父进程的偏移仍为 '+a+'。'];
$('info').innerHTML='<b>'+['创建子进程','父进程读取 3 字节','子进程读取 1 字节','子进程重新打开文件','子进程再次读取 1 字节'][n]+'</b><p>'+facts[n]+'</p><details><summary>查看本轮 PID、FD 和偏移量</summary><table><tr><th>进程</th><th>PID</th><th>FD</th><th>打开描述</th><th>偏移</th></tr>'+ps.flatMap(p=>p.fds.map(d=>'<tr><td>'+p.role+'</td><td>'+p.pid+'</td><td>'+d.fd+'</td><td>'+d.label.slice(0,5)+'</td><td>'+d.offset+'</td></tr>')).join('')+'</table><p>PID、FD 和偏移来自采样。OFD A、B 是按实验操作标注的关系。</p></details>';
const screens=[
'<small>实验目标　/　日志复核</small><h2>观察父子进程的读取位置</h2><p>父进程检查日志的前 3 个字节。子进程拿到继承的文件描述符后，需要从第一个字节开始复核。</p><pre>int fd = open(path, O_RDONLY);\npid_t pid = fork();</pre><p>文件描述符（FD）是进程用来访问文件的编号。读取位置保存在内核的打开文件描述（OFD）中。先观察一次读取会移动哪几个位置。</p>'+action('父进程读取 3 字节',1),
'<small>先预测，再对照</small><h2>子进程会读到哪个字节？</h2><p>父进程已经读完 ABC。现在才轮到子进程第一次调用 read。</p><pre>read(fd, &amp;ch, 1);</pre>'+option('A　子进程还没有读过',0)+option('D　从偏移 3 继续读取',1),
'<small>故障定位　/　选择一行修复代码</small><h2>怎样让两边互不干扰？</h2><p>'+(guess===f.last_read?.data?'预测正确。':guess?'你选了 '+guess+'，实际读到 '+f.last_read?.data+'。':'')+'fork 后，两个进程继承和使用的描述符指向同一个 OFD。子进程需要一个独立的读取位置。</p><pre>int review_fd = /* 选一行 */;\nread(review_fd, &amp;ch, 1);</pre>'+option('<code>dup(fd)</code>',0)+option('<code>open(path, O_RDONLY)</code>',1)+option('<code>lseek(fd, 0, SEEK_SET)</code>',2),
'<small>修复验证</small><h2>同一个文件，两个读取位置</h2><p>重新 open 创建了独立的 OFD。注意两边的 inode 没变。即使 FD 数字相同，也不能据此判断是否共享偏移。</p><pre>int review_fd = open(path, O_RDONLY);\nread(review_fd, &amp;ch, 1);</pre><p>验证标准：子进程读到 A，父进程的下次读取位置仍然是 E。</p>'+action('子进程再读 1 字节',4),
'<small>操作通过　/　独立推演</small><h2>换一个条件再试一次</h2><p>如果文件保持不变，两个读取位置仍然独立，现在父进程再读 2 个字节，随后子进程读 1 个字节。子进程会读到什么？</p>'+option('B　从自己的偏移 1 开始',0)+option('G　跟随父进程移动到偏移 6',1)+option('A　每次 read 都从头开始',2)];
$('task').innerHTML=screens[n]+'<div id="feedback" role="status"></div>';
}
async function choose(i){
if(stage===1){guess=i?'D':'A';await advance(2);return}
if(stage===2&&i===1){await advance(3);return}
if(stage===4&&first===null)first=i===0;
if(stage===4&&i===0){record();$('task').innerHTML='<small>本轮完成</small><h2>你已经区分了两种读取方式</h2><p>按题设推演，子进程会从偏移 1 读到 B。父进程读走 E、F，只会改变自己的偏移。</p><div class="feedback ok">共享读取进度用 dup 或 fork 继承的描述符。需要各自从头读取时，分别 open 同一个普通文件。</div><p>首次预测'+(guess==='D'?'正确':'与观测不同')+' · 修复尝试 '+(attempts+1)+' 次</p><button data-do="restart">重新开始</button>';return}
if(stage===2)attempts++;persist();
$('feedback').className='feedback';
LabFriends.show('help',stage===2?(i===0?'dup 只增加一个编号。找一行能创建独立 OFD 的代码。':'移动共享偏移会同时影响父进程。哪种操作能让偏移独立？'):'只看子进程自己的偏移，再找出它的下一个字节。');
$('feedback').textContent=stage===2?(i===0?'dup 只复制描述符，仍然共用同一个 OFD，偏移不会归零。':'lseek 返回的是偏移量，不能当作新 FD。它还会把父进程共用的位置一起移回开头。'):(i===1?'父进程移动的是 OFD A。再看子进程所在的 OFD B。':'read 会从当前位置继续。子进程已经读过 A。');
}

const key='minios-active-v1',memo='minios-fd-guide-1';
const route=['create','parent_read3','child_read','reopen','child_read','finish'];
const hints=[
 ['读之前先比较两条轨道。','FD 是进程内的编号，OFD 保存当前偏移。','让父进程读 3 字节。偏移将从 0 移到 3，子进程继承了同一个 OFD。'],
 ['看父进程读取后子进程的高亮格。','fork 复制描述符表，继承的描述符仍指向原来的 OFD。','选择 D。ABC 占据偏移 0、1、2，下一个字节位于偏移 3。'],
 ['既要回到开头，又不能改变父进程的读取位置。','dup 产生新 FD，lseek 改变当前 OFD 的偏移，open 会创建新的 OFD。','选择 open(path, O_RDONLY)。重新打开同一个普通文件后，子进程获得独立偏移。dup 仍然共享位置，lseek 则会影响原来的读取者。'],
 ['检查两边的起始偏移再读取。','同一文件可以有多个独立的打开文件描述。','让子进程读 1 字节。它会读到 A，偏移变为 1，父进程仍为 4。'],
 ['只追踪子进程自己的轨道。','独立打开后，父进程的 read 只改变自己的 OFD。','选 B。子进程刚读完 A，偏移是 1。父进程再读 2 字节不会改变这个位置。']
];
let report=null,first=null,level=0,hintCount=0,started=0,busy=false,closed=false;
function status(t,bad=false){$('status').textContent=t;$('status').className=bad?'bad':''}
function readStore(k){try{return JSON.parse(sessionStorage.getItem(k))}catch{return null}}
function store(k,x){try{if(x)sessionStorage.setItem(k,JSON.stringify(x));else sessionStorage.removeItem(k)}catch{}}
function persist(){
 if(!report)return;
 store(memo,{id:report.session_id,started,guess,attempts,first,level,hintCount,snapshot:closed?report:null});
}
function help(){
 $('help').innerHTML=hints[stage].map((text,i)=>'<details><summary>'+['思路提示','相关知识','完整答案与解析'][i]+'</summary><p>'+text+'</p></details>').join('');
 [...$('help').querySelectorAll('details')].forEach((box,i)=>box.ontoggle=()=>{
  if(!box.open||!report)return;
  level=Math.max(level,i===2?2:1);if(i!==2)hintCount++;persist()
 });
}
async function call(body){
 const res=await fetch('/api/live',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const d=await res.json();
 if(!res.ok)throw Object.assign(Error(d.error||'实验服务不可用'),{code:res.status});
 return d;
}
async function move(action){
 return call({op:'step',session_id:report.session_id,step:report.step,action});
}
function present(){
 draw(report,closed);help();persist();
 $('stop').hidden=closed;
 status(closed?'操作验收通过 · 资源已回收。下方保留关闭前的快照，请完成推演。':'本机 Linux · 已采样第 '+report.step+' 步 · 空闲 '+report.idle_seconds+' 秒后释放')
}
async function finishRun(){
 const end=await move('finish');
 store(key,null);$('stop').hidden=true;
 if(!end.passed||!end.cleanup?.verified){store(memo,null);report=null;throw Error('操作或清理未通过验收，请重新开始。')}
 closed=true;present()
}
async function advance(n){
 if(!report||closed||n!==report.step)return;
 persist();report=await move(route[n]);
 if(report.step===5)return finishRun();
 present()
}
function record(){
 if(!closed||!report)return;
 const mode=['操作完成','使用提示','查看答案'][level];
 const m={id:'fd',title:'文件描述符与共享文件偏移',run:started,seconds:Math.round((Date.now()-started)/1000),steps:5,hints:hintCount,auto:0,errors:attempts+Number(!first),answer:level===2,mode,review:first};
 MiniOS.mark('fd');
 LabFriends.show('done','换一份日志，如何让两个进程从不同位置开始读？');
 try{localStorage.setItem('minios-review-2',JSON.stringify([m,...MiniOS.reviews()].slice(0,120)))}catch{}
 MiniOS.pushState({reviews:[m]});store(memo,null);report=null;$('help').innerHTML='';
 status('实验已完成 · '+mode+' · 右侧为历史快照');
 $('steps').lastElementChild.className='past'
}
function ready(){
 LabFriends.mount('fd');
 report=null;closed=false;stage=-1;first=null;level=hintCount=attempts=0;guess='';started=Date.now();
 $('steps').innerHTML='';$('help').innerHTML='';$('stop').hidden=true;
 $('task').innerHTML='<small>实验目标　/　日志复核</small><h2>两个进程，各自从哪里开始读？</h2><p>先创建一个真实的子进程。接下来会依次读取日志、检查共享偏移，再让子进程独立打开文件。</p><div id="actions"><button class="go" data-do="create">创建子进程</button></div>';
 $('screen').innerHTML='<b>文件读取位置</b><p class="key">创建子进程后显示两条读取轨道。</p>';
 $('info').textContent='点击创建后，查看本轮 PID、FD 和偏移量。';
}
async function stop(){
 if(report&&!closed)await call({op:'stop',session_id:report.session_id});
 if(readStore(key)?.id===report?.session_id)store(key,null);
 store(memo,null);ready();status('会话已释放')
}
async function create(){
 const active=readStore(key);
 if(active)throw Error('请先在原页面结束正在运行的会话。');
 started=Date.now();
 report=await call({op:'start',lesson:'fd'});
 store(key,{id:report.session_id,exp:'fd'});persist();
 $('stop').hidden=false;
 await advance(0);
}
async function boot(){
 ready();await MiniOS.chapters;
 const old=readStore(key),saved=readStore(memo);
 if(old?.exp==='fd'&&saved?.id!==old.id){
  status('自由操作模式有未结束的实验，请先进入自由操作模式结束会话。',true);return;
 }
 if(!old&&!saved?.snapshot)return;
 if(old&&old.exp!=='fd'){
  await call({op:'stop',session_id:old.id});store(key,null);return;
 }
 if(!saved)return;
 ({started,guess,attempts,first,level,hintCount}=saved);
 if(!old){report=saved.snapshot;closed=true;present();return}
 report=await call({op:'resume',session_id:old.id});
 $('stop').hidden=false;
 if(!report.step)return advance(0);
 if(report.step===5)return finishRun();
 present();
}
async function guard(fn){
 if(busy)return;busy=true;
 try{await fn()}catch(e){
  if(e.code===410){store(key,null);store(memo,null);ready()}
  status(e.message+' 请刷新同步或重新开始。',true)
 }finally{busy=false}
}
$('stop').onclick=()=>guard(stop);
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href]');
 if(link&&!link.target&&!e.ctrlKey&&!e.metaKey&&(busy||report)){
  e.preventDefault();
  if(!busy&&confirm('离开将结束本轮练习，未完成的进度不会保存。'))guard(async()=>{await stop();location.assign(link.href)});
  return;
 }
 const op=e.target.closest('[data-do]')?.dataset.do;
 if(!op)return;
 guard(async()=>{
  if(op==='restart'){await stop();return}
  if(op==='create')return create();
  const match=op.match(/^(show|choose)\(([0-4])\)$/);
  if(match)return match[1]==='show'?advance(+match[2]):choose(+match[2]);
 });
});
guard(boot);
