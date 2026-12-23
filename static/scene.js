'use strict';
// Render only escaped values from the local engine.
function scene(r){
 const f=r.facts, e=r.evidence, p=r.processes;
 const esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const node=(name,value,note)=>'<div class="tile"><small>'+esc(name)+'</small><strong>'+esc(value)+'</strong><span>'+esc(note)+'</span></div>';
 const flow=items=>'<div class="flow">'+items.join('<b aria-hidden="true">→</b>')+'</div>';
 const table=(headers,rows)=>'<div class="scroll"><table class="ev-table"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const title=t=>'<h3>'+esc(t)+'</h3>';
 const text=t=>'<p>'+esc(t)+'</p>';
 const proof=(heading,body)=>'<details class="proof"><summary>'+esc(heading)+'</summary><pre>'+esc(body)+'</pre></details>';
 const limited=r.phase==='step_limit';
 const historical=r.done;
 let html=limited?text('操作已达上限。以下为结束前的历史状态，尚未完成实验验收。'):'';

 if(r.lesson==='shell'){
   const trace=e.diagnostic_trace, t=trace?.before_repair||trace;
   const names=['cat','grep','wc'];
   html+='<div class="shell-v3">';
   html+='<div class="shell-v3-flow">'+names.map((n,i)=>{
     const proc=p[i+1];
     const state=f.exit_codes?.length===3?'退出 '+f.exit_codes[i]:proc?'PID '+proc.pid:'待创建';
     const note=f.exit_codes?.length===3?'已回收':proc?proc.state:['读文件','筛选 hello','统计行数'][i];
     return '<div class="shell-v3-node"><b>'+esc(n)+'</b><small>'+esc(state)+'</small><span>'+esc(note)+'</span></div>';
   }).join('<i aria-hidden="true">→</i>')+'</div>';
   if(t){
     const own=t.descriptors.filter(d=>d.pid===r.engine_pid);
     const readers=t.readers||[];
     html+=title((e.challenge_repaired?'修复前快照':limited?'终止前快照':'现场快照')+' · PID '+r.engine_pid);
     html+='<div class="shell-v3-evidence"><div><b>控制进程持有</b>'+table(['FD','方向','管道对象'],own.map(d=>[d.fd,d.access==='write'?'写端':'读端',d.target]))+'</div>';
     html+='<div><b>下游读端</b>'+table(['PID / FD','管道对象','采样'],readers.map(d=>[d.pid+' / '+d.fd,d.target,d.confirmed?'确认阻塞':'未确认']))+'</div></div>';
     html+=proof('展开原始 /proc 采样',readers.map(x=>'PID '+x.pid+' / FD '+x.fd+' · '+x.state+
       '\n'+(x.syscall||'syscall 未取得')+'\n'+(x.confirmed?'符合阻塞 read 条件':'未直接确认阻塞')).join('\n\n'));
     if(t.scan_status?.some(x=>!['observed','exited'].includes(x.status)))
       html+=text('部分 FD 采样不完整；缺少记录不能证明写端已经关闭。');
     html+=text('上游退出：'+t.upstream_exits.map((x,i)=>names[i]+(x?' 已退出':' 未观察到退出')).join(' · '));
   }
   if(e.challenge_repaired){
     const c=trace.verified_candidate;
     html+=title('为什么关闭这个写端？')+
       text('关闭控制进程 '+c.pid+' 的 FD '+c.fd+'，它与读者 '+c.reader_pid+' 的 FD '+c.reader_fd+' 指向同一管道 '+c.target+'。')+
       table(['核对项','结果'],[
         ['输出',f.output.trim()],
         ['退出码',f.exit_codes.join(' / ')],
         ['资源清理',r.cleanup?.verified?'已核验':'待核验']
       ]);
     html+=text('最后一个写端关闭后，读端在缓冲数据读完时收到 EOF。');
   }
   if(f.exit_codes?.length)
     html+=flow([node('wc 输出',f.output.trim(),'匹配行数'),node('退出码',f.exit_codes.join(' / '),'cat · grep · wc'),node('资源清理',r.cleanup?.verified?'已核验':'待核验','本次实验')]);
   html+='</div>';
 }else if(r.lesson==='fd'){
   const saved=e.last_open_snapshot, rows=saved?.processes||p;
   if(saved)html+=text('历史快照 · 第 '+saved.step+' 步，关闭前最后一次观测。');
   html+=title('谁在共用读取位置？')+text('最近读到：'+(f.last_read?.return===0?'EOF':f.last_read?.data||'暂无数据')+'　·　深色格表示下次读取位置');
   html+=table(['进程','FD','打开关系','当前偏移'],rows.flatMap(x=>x.fds.map(d=>[x.role+' '+x.pid,d.fd,d.label,d.offset])));
   for(const proc of rows)for(const d of proc.fds){
     const cells=[...f.sample,'EOF'].map((c,i)=>'<span class="'+(i===d.offset?'cursor':'')+'">'+esc(c)+'</span>').join('');
     html+='<div class="byte-row"><b>'+esc(proc.role)+' FD '+esc(d.fd)+'</b><div class="cells">'+cells+'</div></div>';
   }
   html+=text(e.ofd_basis);
 }else if(r.lesson==='process'){
   html+=flow([node('父进程',r.engine_pid,'负责回收'),node('子进程',f.child_pid||'待创建',f.reaped?'已回收':p[1]?p[1].state+' · PPID '+(p[1].ppid??'—'):'尚未启动')]);
   const explanation=f.reaped
     ? 'waitpid 回收了 PID '+f.child_pid+'。状态字 '+f.wait_status+' 包含退出方式和退出码。先用 WIFEXITED 确认正常退出，再用 WEXITSTATUS 取出退出码 '+f.exit_code+'。'
     : f.exit_code!=null
     ? 'Z 表示子进程已退出。waitid 配合 WNOWAIT 查到了退出码 '+f.exit_code+'，仍保留退出记录。执行 waitpid 后再看子进程。'
     : f.wait_nonblock===0
     ? 'waitpid 配合 WNOHANG 返回 0，表示此时没有可回收的子进程。这个 0 不是退出码。'
     : f.child_pid?'记录子进程 PID，比较它退出前、退出后和回收后的状态。':'创建子进程，观察父进程何时能取到退出码。';
   html+=title('退出与回收')+text(explanation);
 }else{
   const eof=f.last_read?.return===0;
   const state=f.reader_active?'等待读取':eof?'已读到 EOF':f.unread==null?'已关闭':f.unread>0?'有数据':f.writers?'暂无数据':'待读取 EOF';
   html+=flow([node('写端',f.writers?'开放':'已关闭','写入数据'),node('缓冲区',f.unread==null?'已释放':f.unread+' B','容量 '+f.capacity+' B'),node('读端',state,'最近 read 返回 '+(f.last_read?.return??'—'))]);
   const obs=e.blocking_observation;
   if(obs){
     const scope=obs.historical||historical?'历史采样':'本步采样';
     html+=title('读者证据 · '+scope)+text('PID '+obs.pid+' / FD '+obs.expected_fd+' · '+
       (obs.confirmed?'采样确认阻塞 read':'未直接确认阻塞，请结合返回值判断'));
     html+=proof('查看 /proc 原始证据','第 '+obs.observed_step+' 步 · '+obs.observed_us+
       ' μs\nState = '+obs.state+'\nsyscall = '+(obs.syscall||'未取得')+
       '\nwchan = '+(obs.wchan||'未取得')+'\n本机 SYS_read = '+obs.expected_read_number);
   }
   if(f.last_read)html+=text('最近一次读取 · 返回 '+f.last_read.return+'，errno '+f.last_read.errno+
     (f.last_read.data?'，数据 '+f.last_read.data:''));
   if(f.last_write!==undefined && (f.last_write||f.write_errno))
     html+=text('最近一次写操作 · '+f.last_write+' 字节，errno '+f.write_errno);
   html+=text(e.buffer_source);
   const why=eof?'read 返回 0。最后一个写端已关闭，缓冲区也已读空。'
     :f.unread==null?'会话已结束，未观察到 read 返回 0。'
     :f.unread>0?(f.writers?'还有数据可读。':'写端已关闭，仍有 '+f.unread+' 字节可读。读完后再读一次，检查返回值。')
     :!f.writers?'写端已关闭，缓冲区已空。再读一次，验证 EOF。'
     :'写端仍开着。此时阻塞读取会等待，非阻塞读取会返回 -1 并设置 errno 为 EAGAIN。';
   html+=text('管道对象：'+f.pipe)+text(why);
 }
 if(r.cleanup)html+=proof('查看引擎回收与目录清理',JSON.stringify(r.cleanup,null,2));
 return html;
}