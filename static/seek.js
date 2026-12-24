
'use strict';
const $=id=>document.getElementById(id);
const files=['sample.txt','logs/','/dev/null','/dev/zero'];
const commands=[];
let position=0;
let step=0,seen=new Set(),trail=[],chosen='',mode=0,diagnosed=false;
const go=(s,fn)=>'<button class="go" data-action="'+fn+'">'+s+'　→</button>';
const FULLCODE="<p>将以下完整程序保存为 example.c。它包括第 4 步的修复，专用于本例的 6 字节文本。</p><pre>#define _POSIX_C_SOURCE 200809L\n#include &lt;stdio.h&gt;\n#include &lt;unistd.h&gt;\n#include &lt;errno.h&gt;\n#include &lt;fcntl.h&gt;\n#include &lt;stdlib.h&gt;\n#include &lt;string.h&gt;\n\nstatic void fail(const char *op) {\n    perror(op);\n    exit(EXIT_FAILURE);\n}\n\nstatic void read_three(int fd) {\n    char buf[4] = {0};\n    size_t used = 0;\n    while (used &lt; 3) {\n        ssize_t n = read(fd, buf + used, 3 - used);\n        if (n &lt; 0 &amp;&amp; errno == EINTR) continue;\n        if (n &lt; 0) fail(&quot;read&quot;);\n        if (n == 0) break;\n        used += (size_t)n;\n    }\n    printf(&quot;read = %s\\n&quot;, used ? buf : &quot;EOF&quot;);\n}\n\nint main(int argc, char **argv) {\n    int fd;\n    if (argc == 2 &amp;&amp; strcmp(argv[1], &quot;pipe&quot;) == 0) {\n        int p[2];\n        if (pipe(p) == -1) fail(&quot;pipe&quot;);\n        if (write(p[1], &quot;ABCDEF&quot;, 6) != 6) fail(&quot;write&quot;);\n        if (close(p[1]) == -1) fail(&quot;close&quot;);\n        fd = p[0];\n    } else {\n        fd = open(&quot;sample.txt&quot;, O_RDONLY);\n        if (fd == -1) fail(&quot;open&quot;);\n    }\n\n    read_three(fd);\n    off_t pos = lseek(fd, 0, SEEK_SET);\n    if (pos == -1) {\n        if (errno != ESPIPE) fail(&quot;lseek&quot;);\n        puts(&quot;ESPIPE: 顺序读取&quot;);\n    } else {\n        printf(&quot;offset = %ld\\n&quot;, (long)pos);\n    }\n    read_three(fd);\n    if (close(fd) == -1) fail(&quot;close&quot;);\n    return 0;\n}\n</pre><p>在独立练习目录下运行，第一行会覆盖同名练习文件。</p><pre>printf ABCDEF &gt; sample.txt\ngcc example.c -o example\n./example\n./example pipe</pre><p>普通文件</p><pre>read = ABC\noffset = 0\nread = ABC\n</pre><p>管道</p><pre>read = ABC\nESPIPE: 顺序读取\nread = DEF\n</pre>";
let helpLevel=0,opened=-1,finished=false;
const notes=[
['先看长列表每行的第一位。路径开头有 /dev/ 只能提供线索，类型要以实际输出为准。','ls -l 显示详细信息，-d 让目录显示自身属性。首字符 - 表示普通文件，d 表示目录，c 表示字符设备。','<pre>ls -ld sample.txt logs/ /dev/null /dev/zero</pre><p>从上到下依次选择<b>普通文件、目录、字符设备、字符设备</b>。sample.txt 首字符为 -，logs/ 为 d，最后两个为 c。注意 ls -l logs/ 看的是目录内容。</p>'],
['把文件想成一排座位，第一个字节的编号是 0。选择一个固定起点，就不用计算上一次读了多少字节。','<code>lseek(fd, offset, whence)</code><p>fd 是文件描述符。offset 是相对起点的字节数。SEEK_SET 从开头算，SEEK_CUR 从当前位置算，SEEK_END 从末尾算。</p>','<pre>pos = lseek(fd, 0, SEEK_SET);</pre><p>SEEK_SET 选中文件开头，0 表示不再向后移动。pos 保存返回的新偏移。下一次读取从 A 开始，所以两次都得到 ABC。</p><p>本例也可写 <code>pos = lseek(fd, -3, SEEK_CUR);</code>，但前提是刚才确实读了 3 字节。</p>'],
['定位成功时，返回值可能恰好为零。想一想，哪些值不可能表示普通文件里的有效位置？','<code>lseek</code> 成功返回新偏移，失败返回 -1 并设置 errno。<code>perror</code> 把当前错误原因打印出来。','<pre>if (pos == -1) {\n    perror("lseek");\n    close(fd);\n    return 1;\n}</pre><p>选择 <b>pos == -1</b>。先打印错误，再关闭描述符并退出。管道上会出现 Illegal seek，对应 ESPIPE。旧程序没检查错误，读走 ABC 后便继续读到 DEF。</p>'],
['先看分支里的动作。这里会报错并退出，所以条件应该挑出需要停止的错误。','仅当 lseek 返回 -1 时才检查 errno。ESPIPE 表明无法定位。这个任务允许管道继续顺序读，其他定位错误仍要报告。','<pre>if (pos == -1) {\n    if (errno != ESPIPE) {\n        perror("lseek");\n        close(fd);\n        return 1;\n    }\n}</pre><p>选 <b>errno != ESPIPE</b>。遇到 ESPIPE 就跳过退出分支，继续读取。普通文件第二次读到 ABC，管道读到 DEF。这个修复保住了实时查看功能，无法找回已读走的字节。</p>'],
['先用 3 个位置放 5 行试试。写满后从头覆盖，最早留下的是第 3 行。把同样的规律换成 100 个位置。','环形缓冲区让固定数量的位置反复使用。第 n 行写入下标 (n - 1) % 100。% 表示取余数。行号从 1 开始，数组下标从 0 开始。','<p>三个输入框依次填 <b>3、4、100</b>。</p><p>① 下一个位置是 (104 − 1) % 100 = 3。<br>② 写入 103 行后，最早的 3 行已被覆盖，保留第 4 到 103 行。<br>③ 数组共 100 个位置，最多保留 100 行。</p>']
];
function toolsPanel(){
 opened=-1;
 return '<section class="tutor"><div class="line"><b>操作指导</b><small id="mode">'+['尚未使用','已用提示','已看答案'][helpLevel]+'</small></div><div class="tabs">'+['思路提示','本步知识','完整答案与解析'].map((name,i)=>'<button type="button" id="tab'+i+'" aria-expanded="false" aria-controls="guide" data-action="assist('+i+')">'+name+'</button>').join('')+'</div><div id="guide" hidden></div></section>'
}
function assist(i){
 opened=opened===i?-1:i;
 for(let j=0;j<3;j++)$('tab'+j).setAttribute('aria-expanded',String(j===opened));
 $('guide').hidden=opened<0;
 if(opened<0)return;
 if(!finished&&i!==2)hints++;
 if(!finished)helpLevel=Math.max(helpLevel,i===2?2:1);
 $('mode').textContent=finished?['操作完成','使用提示','查看答案'][helpLevel]:['尚未使用','已用提示','已看答案'][helpLevel];
 $('guide').innerHTML=notes[step][i]+(i===2?'<button class="fill" data-action="applyAnswer()">'+['填入命令','填入定位语句','选中判断条件','选中修复条件','填入计算结果'][step]+'　↗</button><small>填入后仍需自己运行或提交。</small>'+(step>0&&step<4?'<details><summary>完整 C 程序与运行结果</summary><div id="source"></div></details>':''):'');
 if(i===2&&step>0&&step<4)$('source').innerHTML=FULLCODE;
}
function applyAnswer(){
 if(step===0){$('input').value='ls -ld sample.txt logs/ /dev/null /dev/zero';$('input').focus()}
 if(step===1){$('code').value='pos = lseek(fd, 0, SEEK_SET);';$('code').focus()}
 if(step===2)$('condition').selectedIndex=2;
 if(step===3)$('errno').selectedIndex=2;
 if(step===4)[3,4,100].forEach((x,j)=>$('q'+j).value=String(x));
}
function complete(){
 if(finished)return;
 finished=true;
 const label=['操作完成','使用提示','查看答案'][helpLevel];
 $('mode').textContent=label;
 const record={run:started,id:'3_1',title:'普通文件、管道与字符设备',mode:label,seconds:Math.round((Date.now()-started)/1000),steps:5,errors,hints,auto:0,answer:helpLevel===2,review:firstChallenge};
 MiniOS.mark('3_1');
 LabFriends.show('done','如果日志只能顺序读，如何保留最近 100 行供回放？');
 try{localStorage.setItem('minios-review-2',JSON.stringify([record,...MiniOS.reviews()].slice(0,120)))}catch{}
 MiniOS.pushState({reviews:[record]});
 $('advance').innerHTML='<div class="feedback ok">本轮记录 · '+label+'<br>五项任务均已完成。可在首页查看学习记录。</div>'+go('重新独立挑战','location.reload()');
}

function msg(text,ok=false){
 if(!ok)errors++;
 $('msg').className='feedback'+(ok?' ok':'');$('msg').textContent=text;
 LabFriends.show(ok?'observe':'help',text);
}
function log(t){$('log').textContent=t;$('log').scrollTop=$('log').scrollHeight}
function info(s){$('info').innerHTML=s}
function task(t,s){$('task').innerHTML='<small>任务 0'+(step+1)+' / 05</small><h2>'+t+'</h2>'+s+'<div id="msg" role="status"></div><div id="advance"></div>'+toolsPanel()}
function pass(s){msg(s,true);$('advance').innerHTML=go('继续下一步','page('+(step+1)+')')}
async function page(i){
 if(i===0)LabFriends.mount('3_1');
 else LabFriends.show('ask',['','想回到文件开头，该从哪个基准位置计算偏移？','定位返回 0，一定表示操作失败吗？','遇到 ESPIPE 后，日志还能顺序读取吗？','写满后再来一行，最早的哪条记录会被覆盖？'][i]);
 $('task').parentElement?.scrollTo(0,0);
 $('clear-output').hidden=i!==0;
 step=i;$('steps').innerHTML=['调查对象','补全代码','定位故障','修复读取','独立挑战'].map((s,j)=>'<span class="'+(i===j?'on':i>j?'past':'')+'">0'+(j+1)+'　'+s+'</span>').join('');
 $('form').hidden=i!==0;$('title').textContent=i===0?'Linux 实验终端':i===4?'设计约束':'C 代码工作区';$('editor').innerHTML='';log('');info('');
 if(i===0){
 task('先查清四个对象的类型','<p>日志工具可能遇到普通文件、目录和字符设备。用终端调查下面四个路径，再根据输出逐项分类。</p>'+files.map((f,j)=>'<label class="line"><code>'+f+'</code><select id="f'+j+'"><option value="">选择类型</option><option>普通文件</option><option>字符设备</option><option>目录</option></select></label>').join('')+go('核对分类','classify()'));
 log('工作目录中有 sample.txt 和 logs/。\n可一次输入多个路径，按 Enter 执行。');update()
 }else if(i===1){
 task('让两次读取都得到 ABC','<p>文件内容为 <code>ABCDEF</code>。第一次 read 已把偏移移到 3。补全右侧代码，让下一次 read 从文件开头开始。</p><p>输入完整的定位语句，并把返回值赋给已有变量 <code>pos</code>。</p>'+go('运行文件用例','testFile()'));
 $('editor').innerHTML='char buf[4] = {0};<br>read(fd, buf, 3);<br>off_t pos;<input aria-label="补全定位语句" id="code" placeholder="pos = … ;" spellcheck="false">if (pos == -1) { /* 报错并退出 */ }<br>read(fd, buf, 3);';
 log('等待测试　·　预期 ABC → ABC');info('支持偏移量 −3、0、1、3。实验文件长度固定为 6 字节。')
 }else if(i===2){
 task('为什么第二次读到了 DEF？','<p>换成管道后，旧程序忽略了定位结果。第一次读到 ABC，第二次读到 DEF。请补全错误检查，找到直接证据。</p><p>在右侧选择判断条件，然后运行管道用例。</p>'+go('检查管道返回值','diagnose()'));
 $('editor').innerHTML=chosen+'<br>if (<select id="condition" aria-label="判断条件"><option>选择判断条件</option><option>pos == 0</option><option>pos == -1</option><option>pos &gt; 0</option></select>) {<br>　perror("lseek");<br>　close(fd); return 1;<br>}<br>read(fd, buf, 3);';
 await runCase('pipe',0);info('旧程序的输出如上。这里的管道也依次写入了 ABCDEF。')
 }else if(i===3){
 task('修好实时查看模式','<p>现在允许管道继续顺序读。普通文件仍要从头读。只有遇到 <code>ESPIPE</code> 才能降级，其他定位错误必须报告并停止。</p><p>补全右侧条件，让两个用例都符合预期。</p>'+go('核对两组结果','repair()'));
 $('editor').innerHTML=chosen+'<br>if (pos == -1) {<br>　if (<select aria-label="错误处理条件" id="errno"><option>选择条件</option><option>errno == ESPIPE</option><option>errno != ESPIPE</option><option>0</option></select>) {<br>　　perror("lseek");<br>　　close(fd); return 1;<br>　}<br>　/* 继续顺序读取 */<br>}<br>read(fd, buf, 3);';
 log('预期输出\n普通文件　ABC → ABC\n实时管道　ABC → DEF，且识别 ESPIPE');info('只检查两个输入的运行结果还不够。这里还会检查是否错误地忽略了其他故障。')
 }else{
 task('让最近 100 行可以回看','<p>现在要求不写磁盘，只保存最近 100 行。每行长度有上限，允许重启后丢失。用一个从 0 编号的数组循环保存日志。</p><p>第 1 行写入下标 0，第 100 行写入下标 99。请填写写完第 103 行后的状态。</p>'+['第 104 行应写入的数组下标','最早还保留的行号','最多保留的行数'].map((v,j)=>'<label>'+v+'<input type="text" inputmode="numeric" id="q'+j+'"></label>').join('')+go('提交设计','finish()'));
 $('editor').innerHTML='// 行号从 1 开始，数组下标从 0 开始<br>slot = (line_no - 1) % 100;';log('输入　连续到达 103 行\n容量　100 个位置\n约束　不允许回退管道或写入磁盘');info('这是独立推演题。你需要设计保存方式，此步不运行 C 程序。')
 }
}
function update(){info('<b>已取得类型证据　'+seen.size+' / 4</b><p>可用形式：ls -ld、ls -l、ls -F、stat -c %F。ls -l logs/ 只列目录内容。</p>')}

$('form').onsubmit=e=>{
 e.preventDefault();
 const command=$('input').value.trim();
 if(!command||busy)return;
 guard(async()=>{
  commands.push(command);position=commands.length;
  const r=await request({command});
  $('input').value='';
  for(const f of r.seen)seen.add(f);
  LabFriends.show(seen.size?'observe':'help',seen.size===4?'已收集四项证据。根据文件类型或权限串的首字符逐项分类。':'已查到 '+seen.size+' 个对象。还需查看 '+files.filter(f=>!seen.has(f)).join('、')+'。');
  trail.push('$ '+command+'\n'+r.text.trim());
  log(trail.join('\n'));update();$('msg').textContent='';$('msg').className='';
 });
};
$('input').onkeydown=e=>{
 if(!['ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();
 position=Math.max(0,Math.min(commands.length,position+(e.key==='ArrowUp'?-1:1)));
 $('input').value=commands[position]||'';
};
$('clear-output').onclick=()=>{trail=[];log('');$('input').focus()};
function classify(){$('advance').innerHTML='';if(seen.size<4)return msg('还缺少类型证据：'+files.filter(f=>!seen.has(f)).join('、')+'。请查看长列表或 stat 输出。');const bad=files.filter((f,j)=>$('f'+j).selectedIndex!==[1,3,2,2][j]);if(bad.length)return msg('请再检查 '+bad.join('、')+' 的类型。注意长列表的第一位。');pass('分类正确。/dev/null 和 /dev/zero 都是字符设备。类型信息本身不能证明它们能否定位。')}

async function runCase(src,m){
 const r=await request({key:src+'/'+mode+'/'+m});
 log(r.text+'\nexit = '+r.rc);
 return r.text;
}
async function testFile(){
 const v=$('code').value.trim(),m=v.match(/^pos\s*=\s*lseek\s*\(\s*fd\s*,\s*(-3|0|1|3)\s*,\s*SEEK_(SET|CUR|END)\s*\)\s*;$/);
 $('advance').innerHTML='';
 if(!m)return msg('请输入 pos = lseek(fd, 偏移量, 起点); 请检查拼写和分号，偏移量范围见右侧。');
 mode=m[1]+'/'+['SET','CUR','END'].indexOf(m[2]);chosen=v;const out=await runCase('file',1);
 if(!out.includes('offset = 0\n'))return msg(out.includes('Invalid')?'目标偏移不能小于 0。':'第二次没有读到 ABC。检查位置是从哪里开始计算的。');
 pass('两次都读到了 ABC。'+(m[2]==='CUR'?'相对回退 3 字节依赖第一次正好读到 3 字节。':'从文件开头定位不依赖上次读取长度。'))}
async function diagnose(){$('advance').innerHTML='';if($('condition').selectedIndex!==2)return msg('该条件无法捕获本次失败。0 和正数都可能是成功返回的偏移。');if(!(await runCase('pipe',1)).includes('Illegal seek'))return msg('未取得预期的管道错误，请检查终端输出。');info('<b>errno = ESPIPE</b><p>Illegal seek 表示管道不支持定位。read 本身仍能继续取走后续字节。</p>');pass('你捕获了定位失败。旧程序忽略错误后继续读取，才会得到 DEF。')}
async function repair(){$('advance').innerHTML='';let i=$('errno').selectedIndex;if(i!==2)return msg(['请先选择条件。','这会在遇到 ESPIPE 时退出，无法继续读管道。','','这样会忽略所有定位错误，可能掩盖真正的故障。'][i]);const a=await runCase('file',2),b=await runCase('pipe',2);
 log('普通文件\n'+a+'\n\n管道\n'+b);
 if(!a.endsWith('offset = 0\nread = ABC')||!b.endsWith('ESPIPE: 顺序读取\nread = DEF'))return msg('输出与预期不符，请核对定位和错误处理。');
 pass('两个用例都符合要求。顺序读取恢复了，但已读走的字节仍不能找回。')}
function finish(){const v=[0,1,2].map(i=>$('q'+i).value.trim());const bad=v.findIndex((x,i)=>!/^\d+$/.test(x)||Number(x)!==[3,4,100][i]);if(firstChallenge===null)firstChallenge=bad<0;if(bad>=0)return msg(['把下一行的行号 104 代入公式。','前 3 行已经被覆盖。留意行号从 1 开始。','数组长度决定最多可保留的行数。'][bad]);msg('正确。第 4 至 103 行仍在内存中，第 104 行将覆盖下标 3 的第 4 行。',true);log('设计推演通过\n保留范围　4 … 103\n下一次写入　slot[3]');info('<b>本轮完成</b><p>能定位的普通文件可以重读。管道只能顺序消费，要回看就必须在读取时另存数据。</p>');$('steps').lastElementChild.className='past';complete()}

let busy=false,session,errors=0,hints=0,firstChallenge=null;
const started=Date.now();
async function post(url,body){
 const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await res.json();
 if(!res.ok)throw Error(data.error||'请求失败');
 return data;
}
async function request(data){
 if(!session)session=(await post('/api/start',{exp:'3_1'})).session_id;
 return post('/api/seek',{session_id:session,...data});
}
async function guard(fn){
 if(busy)return;
 busy=true;
 try{await fn()}catch(e){msg(e.message)}finally{busy=false}
}
document.addEventListener('click',e=>{
 const action=e.target.closest('[data-action]')?.dataset.action;
 if(!action)return;
 const links={'classify()':classify,'testFile()':testFile,'diagnose()':diagnose,'repair()':repair,'finish()':finish,'applyAnswer()':applyAnswer,'location.reload()':()=>location.reload()};
 if(links[action])return guard(links[action]);
 const match=action.match(/^(page|assist)\(([0-4])\)$/);
 if(match)guard(()=>match[1]==='page'?page(+match[2]):assist(+match[2]));
});
page(0);
