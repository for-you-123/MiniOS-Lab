const Guide={
  "1_1": {
    "hint1": "名称不是内核版本",
    "hint2": "uname 的 -s 与 -r 不同，再查看 os-release",
    "quiz": "两台机器都显示 Linux，发行版一定相同吗？",
    "correct": "不一定，Linux 是内核名",
    "wrong": "一定相同",
    "steps": "uname -s\ncat /etc/os-release"
  },
  "1_3": {
    "hint1": "先定位，再列出隐藏项",
    "hint2": "pwd 打印路径，ls 的 -a 包含点文件",
    "quiz": "隐藏文件需要管理员才能看见吗？",
    "correct": "不需要，隐藏不代表权限限制",
    "wrong": "需要",
    "steps": "pwd\nls -a"
  },
  "1_4": {
    "hint1": "隐藏文件的名字每轮不同",
    "hint2": "用 ls 的全部条目模式找 .ticket，再 cat 原名",
    "quiz": "换一轮还能直接用旧文件名吗？",
    "correct": "不能保证，需要重新列目录",
    "wrong": "可以",
    "steps": "ls -a\ncat .ticket-本轮编号"
  },
  "2_2": {
    "hint1": "不运行程序也能看头部",
    "hint2": "readelf 的 -h 查看文件头，目标 /bin/ls",
    "quiz": "查看 ELF 头会执行 ls 吗？",
    "correct": "不会，只读取文件结构",
    "wrong": "会",
    "steps": "readelf -h /bin/ls"
  },
  "2_4": {
    "hint1": "先预览，再构建",
    "hint2": "make 的 -n 只打印计划，目标是 app",
    "quiz": "依赖没变化，再 make 必定重建吗？",
    "correct": "不一定，目标可能已是最新",
    "wrong": "一定",
    "steps": "make -n app\nmake app\ncat app"
  },
  "2_5": {
    "hint1": "第一次构建失败是线索",
    "hint2": "检查 Makefile，printf 不会自动附加换行",
    "quiz": "改成 echo B 会多什么？",
    "correct": "默认附加换行",
    "wrong": "没有区别",
    "steps": "make app\ncat Makefile\nprintf B > b.txt\nmake app\nwc -c app\ncat app"
  },
  "3_1": {
    "hint1": "看长列表第一个字符",
    "hint2": "ls 用 -ld 观察 /dev/null，再运行观察器",
    "quiz": "程序要重新读取管道中已消费的日志，应该怎么改？",
    "correct": "读取时同步保存到普通文件，再从文件定位回放。",
    "wrong": "复制管道读端，再对副本调用 lseek()。",
    "steps": "ls -ld /dev/null\npython3 tools/lab_probe.py fd-types"
  },
  "3_2": {
    "hint1": "别只比较文件名",
    "hint2": "ls 的 -i 显示 inode，比较 sample.txt 和 alias.txt，再用观察器",
    "quiz": "删掉一个硬链接另一个还在吗？",
    "correct": "在，只移除一个目录项",
    "wrong": "不在",
    "steps": "ls -li sample.txt alias.txt\npython3 tools/lab_probe.py fd-io"
  },
  "3_3": {
    "hint1": "先读取开头两个字节",
    "hint2": "head 的 -c 限制字节数，再观察 dup",
    "quiz": "dup 出的描述符独立计位吗？",
    "correct": "不，共享打开文件描述",
    "wrong": "是",
    "steps": "head -c 2 sample.txt\npython3 tools/lab_probe.py fd-io"
  },
  "3_4": {
    "hint1": "先检查权限，再去掉组与其他人权限",
    "hint2": "stat 的 %a 是八进制权限，chmod 每位对应一类用户",
    "quiz": "640 中同组能写吗？",
    "correct": "不能，4 只有读",
    "wrong": "能",
    "steps": "stat -c '%a %s' sample.txt\nchmod 600 sample.txt\nstat -c '%a %s' sample.txt"
  },
  "3_5": {
    "hint1": "隐藏项和普通文件是两个维度",
    "hint2": "ls 显示全部，find 同时限制深度为 1 和类型为 f",
    "quiz": "普通隐藏文件符合 -type f 吗？",
    "correct": "符合，点前缀不改变类型",
    "wrong": "不符合",
    "steps": "ls -a\nfind . -maxdepth 1 -type f"
  },
  "3_6": {
    "hint1": "区分大小和 inode 编号",
    "hint2": "ls -li 对照 stat 的 %F 与 %s",
    "quiz": "另一份文件的 ls -li 输出为 8021 -rw-r--r-- 1 li dev 12 Dec 24 10:00 log，文件有多长？",
    "correct": "12 字节。长度在组名 dev 后面",
    "wrong": "8021 字节，取第一个数字",
    "steps": "ls -li sample.txt\nstat -c '%F %s' sample.txt"
  },
  "4_3": {
    "hint1": "关注执行新程序前后的身份",
    "hint2": "用观察器对照 fork 和 exec 前后的 PID",
    "quiz": "子进程里的 fork 返回 0，说明它的 PID 是 0 吗？",
    "correct": "不，0 表示正在执行子进程分支",
    "wrong": "是，返回值就是自己的 PID",
    "steps": "python3 tools/lab_probe.py fork-exec"
  },
  "4_4": {
    "hint1": "退出与回收是两个事件",
    "hint2": "对照观察器中的 Z 和 wait 后状态",
    "quiz": "Z 状态还在运行用户代码吗？",
    "correct": "不在，已退出待回收",
    "wrong": "在",
    "steps": "python3 tools/lab_probe.py zombie"
  },
  "5_1": {
    "hint1": "注意标准输出的去向",
    "hint2": "观察器会把标准输出映射到文件",
    "quiz": "只重定向 stdout 会同时改变 stderr 吗？",
    "correct": "不会，它们是不同描述符",
    "wrong": "会",
    "steps": "python3 tools/lab_probe.py redirect"
  },
  "5_3": {
    "hint1": "先看 EOF，再统计匹配行",
    "hint2": "观察器之后，用 printf 输出两行 hello 和一行 world，grep 筛选，wc 计行",
    "quiz": "最后一行不带换行，wc -l 会计入吗？",
    "correct": "不会，它数换行符",
    "wrong": "会",
    "steps": "python3 tools/lab_probe.py pipe-eof\nprintf 'hello\\nhello\\nworld\\n' | grep hello | wc -l"
  },
  "6_1": {
    "hint1": "区分阻塞与挂起",
    "hint2": "用 kill 列信号，再比较观察器前后状态",
    "quiz": "屏蔽信号就等于忽略吗？",
    "correct": "不，信号可能挂起",
    "wrong": "是",
    "steps": "kill -l\npython3 tools/lab_probe.py signal-pending"
  },
  "6_2": {
    "hint1": "检查处理函数是否被调用",
    "hint2": "观察器发送信号，找 handler 标记",
    "quiz": "安装处理器本身就意味着已调用吗？",
    "correct": "不，安装和触发不同",
    "wrong": "是",
    "steps": "python3 tools/lab_probe.py handler"
  },
  "6_3": {
    "hint1": "比较处理前后掩码",
    "hint2": "核对 extra_mask 和 restored",
    "quiz": "处理期间附加屏蔽会永久生效吗？",
    "correct": "正常返回后恢复原掩码",
    "wrong": "会",
    "steps": "python3 tools/lab_probe.py sigaction"
  },
  "7_4": {
    "hint1": "查看系统中的 IPC 对象",
    "hint2": "ipcs 默认列出三类对象",
    "quiz": "空表能证明内核不支持 IPC 吗？",
    "correct": "不能，可能没有对象",
    "wrong": "能",
    "steps": "ipcs"
  },
  "7_5": {
    "hint1": "看发送和接收的消息",
    "hint2": "对照收到的值和 cleanup",
    "quiz": "消息队列是否像普通管道一样是字节流？",
    "correct": "否，有消息边界",
    "wrong": "是",
    "steps": "python3 tools/lab_probe.py msg"
  },
  "7_6": {
    "hint1": "检查共享值，再确认释放",
    "hint2": "查找 shared_value 与 cleanup",
    "quiz": "共享内存自动保证计数更新互斥吗？",
    "correct": "不保证，需要同步",
    "wrong": "保证",
    "steps": "python3 tools/lab_probe.py shm"
  },
  "8_1": {
    "hint1": "区分进程号和线程号",
    "hint2": "对照主线程和工作线程标识",
    "quiz": "不同线程可以共用进程号吗？",
    "correct": "可以，同属一个进程",
    "wrong": "不能",
    "steps": "python3 tools/lab_probe.py threads"
  },
  "8_4": {
    "hint1": "关注计数是否丢失",
    "hint2": "对照受保护区和分步更新",
    "quiz": "只保护写回就能避免丢失更新吗？",
    "correct": "不一定，读取也要纳入保护",
    "wrong": "能",
    "steps": "python3 tools/lab_probe.py lock"
  },
  "8_5": {
    "hint1": "分别查看两个线程",
    "hint2": "比较 worker_blocked 和 main_unchanged",
    "quiz": "工作线程修改自己的掩码会直接改主线程吗？",
    "correct": "不会，掩码按线程维护",
    "wrong": "会",
    "steps": "python3 tools/lab_probe.py thread-mask"
  },
  "9_2": {
    "hint1": "一个槽只能放一项。先预测连续两次 put 能否发生。",
    "hint2": "[1] 表示槽满，[0] 表示槽空。对照 put、take、sum 和 empty。",
    "quiz": "消费者从等待中醒来，取值前应做什么？",
    "correct": "循环重查条件",
    "wrong": "直接取数据",
    "steps": "python3 tools/lab_probe.py condition"
  },
  "9_3": {
    "hint1": "分别考虑读读和读写",
    "hint2": "观察多个读者与写者能否同时进入",
    "quiz": "已有读锁，写者可以直接进入吗？",
    "correct": "不能，写锁排他",
    "wrong": "可以",
    "steps": "python3 tools/lab_probe.py rwlock"
  },
  "9_4": {
    "hint1": "查看可用许可如何变化",
    "hint2": "先取再还，比较三个计数",
    "quiz": "初值为 2，取走一个还剩几个？",
    "correct": "1 个",
    "wrong": "0 个",
    "steps": "python3 tools/lab_probe.py sem"
  },
  "10_1": {
    "hint1": "先看连接，再看收发",
    "hint2": "对比 listen_fd 和 connected_fd，核对收到的内容和最后一次 recv 返回值",
    "quiz": "又有一位客户端接入。要继续给原客户端回复，用哪个描述符？",
    "correct": "原客户端的已连接描述符",
    "wrong": "监听描述符",
    "steps": "python3 tools/lab_probe.py tcp"
  },
  "10_3": {
    "hint1": "比较字节排列",
    "hint2": "对照主机序和网络序",
    "quiz": "网络字节序是什么？",
    "correct": "大端，最高有效字节在前",
    "wrong": "小端",
    "steps": "python3 tools/lab_probe.py byteorder"
  },
  "10_4": {
    "hint1": "观察数据报边界",
    "hint2": "核对 PING 和 bytes",
    "quiz": "一次成功能证明 UDP 保证送达吗？",
    "correct": "不能，UDP 不保证可靠送达",
    "wrong": "能",
    "steps": "python3 tools/lab_probe.py udp"
  },
  "fd": {
    "hint1": "父进程读过的字节会被跳过吗？",
    "hint2": "比较子进程重新打开前后，两个偏移是否一起变",
    "quiz": "同一文件独立 open 两次，偏移共享吗？",
    "correct": "不共享，各自有打开文件描述",
    "wrong": "共享",
    "steps": "创建子进程 → 父读 3 字节 → 子读 1 字节 → 子重新 open → 子读 1 字节 → 结束实验"
  },
  "process": {
    "hint1": "分别观察退出和回收",
    "hint2": "在两步之间找到状态 Z，再检查退出码",
    "quiz": "父进程长时间没回收，子进程会一直占 CPU 吗？",
    "correct": "不会，僵尸已停止执行",
    "wrong": "会",
    "steps": "创建子进程 → 退出 → 回收"
  },
  "pipe": {
    "hint1": "把没有数据和没有写端分开",
    "hint2": "先空读，再让阻塞读者等待。第一次写唤醒它，第二次写后确认有 5 B 未读。关闭写端，连续读取到 EOF",
    "quiz": "写端都关了但还有数据，下一次读一定返回 0 吗？",
    "correct": "不，会先读剩余数据",
    "wrong": "是",
    "steps": "读 → 创建阻塞读者 → 写 HELLO → 写 HELLO → 关闭写端 → 读 → 读 → 结束实验"
  },
  "shell": {
    "hint1": "先确定哪个下游还在等",
    "hint2": "比对控制进程写端和下游读端的 pipe 编号，不要只看 FD 数字",
    "quiz": "如果还有另一个写端副本，空管道会返回 EOF 吗？",
    "correct": "不会，所有写端都要关闭",
    "wrong": "会",
    "steps": "建立管道 → 开始随机排错 → 关闭与下游读端指向同一管道的控制进程写端"
  }
};

// 实验预测、操作参考、错误反馈和学习记录。保留原有存储键。
const Learning=(()=>{
  const $=id=>document.getElementById(id), E=MiniOS.create, key='minios-review-2';
  const read=()=>{try{return JSON.parse(localStorage.getItem(key))||[]}catch{return []}};
  let k,L,m,active=false;
  const friends=typeof LabFriends==='undefined'?null:LabFriends;
  function store(){try{const list=[m,...read().filter(x=>x.run!==m.run)].slice(0,120);localStorage.setItem(key,JSON.stringify(list));if(typeof MiniOS!=='undefined'&&MiniOS.pushState)MiniOS.pushState({reviews:[m]})}catch{}}
  // A prediction is a private self-check. Compare only with the actual next result.
  let prediction=null;
  function predict(id,box){
    prediction=null;
    const prompts={
      '4_3':['子进程调用 exec 加载新程序后，它的 PID 会怎样？',['保持不变','换一个 PID']],
      '4_4':['采样时发现状态 Z，这个进程还在执行吗？',['还在执行','已退出']],
      fd:['创建子进程，父读 3 字节后子读 1 字节。子进程会读到什么？',['A','D']],
      pipe:['在管道仍有写端且没有数据时，先点“读”。非阻塞 read 会返回什么？',['0','-1']],
      '9_2':['单槽已放入第一项，下一次槽位操作会是什么？',['put 2','take 1']]
    };
    if(!prompts[id] || typeof box.append!=='function')return;
    const [prompt,choices]=prompts[id];
    const node=E('section','prediction'),buttons=E('div','buttons'),result=E('p','muted');
    node.id='prediction';
    node.append(E('b','','先预测 · 选做'),E('p','',prompt),buttons,result);
    const data={result,buttons,choice:null,done:false,ops:[]};
    for(const value of choices){
      const b=E('button','ghost',value);
      b.onclick=()=>{
        data.choice=value;
        for(const other of buttons.children)other.disabled=true;
        result.textContent='已选 '+value+'，运行后对照本轮结果。';
      };
      buttons.append(b);
    }
    prediction=data;
    const anchor=['4_3','4_4'].includes(id) ? $('task')||box : box;
    anchor.after(node);
  }
  function compare(actual,why){
    if(!prediction||prediction.done)return;
    const d=prediction;d.done=true;
    for(const b of d.buttons.children)b.disabled=true;
    const verdict=d.choice===null?'':d.choice===actual?'预测一致。':'与预测不同。';
    d.result.textContent=actual===null?why:verdict+'本轮观测到 '+actual+'。'+why;
  }
  function mount(id,meta){
    k=id;L=Guide[k];active=true;
    m={run:Date.now(),id,title:lessonCatalog[id][0],hints:0,preset:false,answer:false,seconds:0,errors:0,steps:0,review:null};
    $('prediction')?.remove();$('review')?.remove();
    const ref=$('instructions');
    $('steps-text').textContent=L.steps;
    $('tips').textContent=L.hint1+'。'+L.hint2;
    ref.open=false;
    ref.ontoggle=()=>{if(active&&ref.open)m.hints++};
    $('solution').open=false;
    $('solution').ontoggle=()=>{if(active&&$('solution').open)m.answer=true};
    predict(k,ref);
  }
  function record(err){
    m.steps++;if(err)m.errors++;
  }
  // 常见错误规则：按实验归类；命中且未推进目标时给出针对性反馈。
  // 每条为 [正则(匹配命令文本), 反馈文案]，未命中走下方通用提示。
  const MISTAKES={
    '1_1':[[/^uname\s+-r/,'-r 查到的是版本号，题目要内核名称（uname -s）。'],
           [/^uname\s+-a/,'-a 是全部信息，题目只要内核名称。'],
           [/^uname\s+--all/,'--all 是全部信息，题目只要内核名称。'],
           [/^cat\s+\/etc\/(issue|issue\.net|motd)/,'发行版信息在 /etc/os-release，不是 /etc/issue。']],
    '1_3':[[/^ls(\s*)$/,'普通 ls 略过点开头的文件，加 -a 显示全部。']],
    '1_4':[[/^ls(\s*)$/,'加 -a 才能看到 .ticket 开头的隐藏文件，再用 cat 读取它。'],
           [/^cat\s+\.?ticket/,'文件名每轮随机。先用 ls -a 确认 .ticket- 后面的完整编号。']],
    '2_2':[[/^readelf\s+\/bin\/ls(\s*)$/,'readelf 还需要 -h 才读得到 ELF 文件头。'],
           [/^(file|cat|head)\s+/,'读 ELF 文件头用 readelf -h，不是 file/cat。']],
    '2_4':[[/^make(\s+app)?$/,'先 make -n app 预览构建计划，看清要执行的命令，再 make app。']],
    '2_5':[[/^echo\b/,'echo 默认在末尾加换行，产物会多一个换行符；这里用 printf 输出不带换行的 B。']],
    '3_4':[[/^stat\s+/,'stat 默认不直接给八进制数字权限，用 stat -c 自定义格式（如 "%a %s"）。']],
    '3_5':[[/^find\s+\.(\s+-type\s+f)?$/,'用 -maxdepth 1 限制只找当前层，别递归进子目录。']],
    '7_4':[[/^ipcs\s+-/,'ipcs 不带参数就直接列出三类对象，直接敲 ipcs。']],
  };
  function nextMilestone(r){const m=(r.milestones||[]).find(x=>!x.ok);return m?('「'+m.desc+'」'):'未完成的目标';}
  function term(cmd,r,prior){
    function respond(err,msg,stalled=false){
      record(err);
      $('output').append(E('div',err?'err':'sys',msg));
      friends?.command(r,prior,msg,err||stalled,L.hint2);
    }
    if(k==='4_4' && active && r.done && /state=Z\b/.test(r.stdout||'')){
      compare('已退出','采样后观察器已执行回收。');
    }
    if(k==='4_3' && r.done && typeof PidLesson!=='undefined'){
      const pair=PidLesson.parse(r.stdout);
      if(pair && active){
        compare('保持不变','对照下方两次编号。');
        record(false);finish(pair);
        return;
      }
      if(pair && !active){PidLesson.repeat(pair);return}
    }
    if(!active)return;
    if(k==='9_2' && r.done){
      const trace=r.stdout?.match(/put 1 \[1\]\s+(take 1|put 2)/);
      if(trace)compare(trace[1],'槽满时生产者等待，消费者取出后槽位才重新可用。');
    }
    const count=r.milestones.filter(x=>x.ok).length;
    const ticket=r.stdout?.match(/\.ticket-[a-f0-9]{6}/)?.[0];
    if(k==='1_4'&&ticket)$('steps-text').textContent=L.steps.replace('.ticket-本轮编号',ticket);
    if(r.done){record(false);finish();return}
    if(k==='2_5'){
      if(r.exit===0 && /^wc\s+-c\s+app$/.test(cmd)){
        const n=Number.parseInt(r.stdout,10);
        respond(false,'app 长度为 '+n+' 字节。'+(n===2?'长度符合要求，再用 cat app 核对内容。':'目标是 2 字节。用 cat app 检查内容及末尾的转义字符。'));
        return;
      }
      if(r.exit===0 && /^printf\b.*>\s*b\.txt$/.test(cmd)){
        respond(false,'已写入 b.txt。输入文件已改变，需要重新构建 app，再读取结果。');
        return;
      }
      if(r.exit===0 && cmd==='cat app' && r.stdout!=='AB'){
        respond(true,'先修正依赖文件，再重新构建。只修改输入文件不会自动更新 app。');
        return;
      }
      if(r.exit===0 && cmd==='cat Makefile' && r.milestones[0]?.ok && !r.milestones[2]?.ok){
        respond(false,'对照冒号右侧的两个文件名与第一次报错。补齐缺少的文件后再构建。');
        return;
      }
    }
    if(k==='3_6' && r.exit===0 && /^ls\b/.test(cmd) && !r.milestones[1]?.ok){
      respond(false,r.milestones[0]?.ok?'组名后的数字是内容长度。先记下它，再用 stat 核对类型和字节数。':'需要同时显示编号和详细属性。请对照 -i 与 -l 两个选项。',!r.milestones[0]?.ok);
      return;
    }
    if(count>prior){respond(false,r.exit?'已复现预期故障！看看报错里缺哪个依赖。':'已完成 '+count+' 项，继续：'+nextMilestone(r));return}
    let msg='';
    if(k==='1_1'&&/^(unmae|uanme|unam)\b/.test(cmd))msg='想输入 uname 吗？检查字母顺序。';
    else if(r.exit===null)msg='当前练习不支持这个写法，不一定是 Linux 语法错误。';
    else if(k==='2_4' && /up to date/.test(r.stdout) && !r.milestones[0]?.ok)msg='产物已生成，当前没有待执行的计划。刷新页面重建环境，先预览再构建。';
    else if(/No such file/.test(r.stderr))msg='先列出目录，检查大小写、点号和文件名。';
    else{const rules=MISTAKES[k]||[];for(const re of rules){if(re[0].test(cmd)){msg=re[1];break;}}}
    if(!msg&&r.exit!==0)msg='检查终端报错和参数，可展开操作指导。';
    respond(!!msg,msg||('命令执行了，但没推进目标。下一步：'+nextMilestone(r)),true);
  }
  function live(r){
    if(!active)return;
    if(prediction && !prediction.done && r.step>0){
      const d=prediction;
      if(r.step===d.ops.length+1)d.ops.push(r.operation);
      const path=d.ops.join(' ');
      if(k==='fd' && path==='create parent_read3 child_read' && r.facts.last_read?.return===1)
        compare(r.facts.last_read.data,'fork 继承同一打开文件描述，父进程已把共享偏移移到第 4 个字符。');
      else if(k==='pipe' && path==='read' && r.facts.last_read)
        compare(String(r.facts.last_read.return),'本轮 errno 为 '+r.facts.last_read.errno+'，空缓冲区仍有写端。');
      else if(r.step!==d.ops.length || k==='pipe' || !['create','create parent_read3'].includes(path))
        compare(null,'操作顺序不同，本轮跳过预测对照，不影响实验验收。');
    }
    const t=r.evidence.diagnostic_trace;
    if(r.phase==='challenge'&&t){
      const f=t.descriptors.find(d=>d.pid===r.engine_pid&&d.access==='write'&&t.readers.some(x=>x.target===d.target));
      if(f)$('steps-text').textContent=L.steps+'（本轮 FD '+f.fd+'）';
    }
    if(r.step>m.steps){record(r.operation?.startsWith('choose_')&&!r.passed);m.steps=r.step}
    if(r.passed)finish();else if(r.done)stop();
  }
  function stop(){if(prediction&&!prediction.done)compare(null,'预测已结束。');active=false}
  function concept(box,onAnswer){
    box.append(E('h3','',L.quiz));
    const feedback=E('p',''),options=[];
    for(const idx of Math.random()<.5?['correct','wrong']:['wrong','correct']){
      const b=E('button','ghost',L[idx]);b.onclick=()=>{
        onAnswer(idx==='correct');
        friends?.quiz(idx==='correct');
        feedback.textContent=(idx==='correct'?'正确。':'再想一想：')+L.correct;
        options.forEach(x=>x.disabled=true);
      };options.push(b);box.append(b);
    }
    box.append(feedback);
  }
  function finish(pair){
    friends?.done();
    stop();m.mode=pair?'观察完成':k==='4_4'?'已核对快照':'操作完成';store();
    const box=E('section','learning');box.id='review';
    if(pair){
      PidLesson.review(box,pair,prediction?.choice,correct=>{
        if(m.review===null){m.review=correct;store()}
      });
      const check=E('section','pid-concept');
      check.append(E('small','','概念自测 · 不计入推演首答'));
      concept(check,()=>{});
      box.append(check);
      $('prediction').hidden=true;
      $('instructions').after(box);
      if(!document.getElementById('task').closest('[hidden]'))box.scrollIntoView({block:'start'});
      return;
    }
    const title=E('h2','','本轮复盘 · '+m.mode);
    const state=E('strong','review-state','复盘未答');
    state.setAttribute('aria-live','polite');
    box.append(title,E('p','muted',summary(m)),state);
    concept(box,correct=>{
      if(m.review!==null)return;
      m.review=correct;
      state.textContent=correct?'复盘正确':'复盘待复习';
      state.className='review-state '+(correct?'correct':'retry');
      store();
    });
    if(typeof LabCases!=='undefined')LabCases.review(k,box);$('instructions').after(box);box.scrollIntoView({block:typeof matchMedia==='function'&&matchMedia('(max-width:1030px)').matches?'center':'nearest'});
  }
  const summary=x=>x.seconds+' 秒 · '+x.steps+' 次操作 · '+x.errors+' 次识别错误 · 展开提示 '+x.hints+' 次'+(x.preset?' · 已使用预置命令':'')+(x.answer?' · 已看参考步骤':'');
  function log(){
    const list=read().filter(x=>Object.hasOwn(lessonCatalog,x.id)),box=E('details','learning');
    box.append(E('summary','','学习记录 · '+list.length+' 轮已通过'));
    for(const x of list){
      const label=x.mode==='观察完成'?'推演首答':'复盘';
      box.append(E('p','',new Date(x.run).toLocaleString()+'　'+x.title+' · '+(x.mode==='独立完成'?'操作完成（旧记录）':x.mode)+' · '+summary(x)+' · '+label+(x.review===null?'未答':x.review?'正确':'待复习')));
    }
    $('notes-box').before(box);
  }
  setInterval(()=>{if(active&&!document.hidden&&document.hasFocus())m.seconds++},1000);
  return {mount,term,live,log,stop,preset(){if(active)m.preset=true}};
})();
