const KNOW = {
1:{title:"操作系统基本知识",points:[
  "Linux 严格说是内核，发行版还包含用户空间工具、库、包管理与服务；uname 看内核，/etc/os-release 看发行版。",
  "应用通过系统调用请求内核服务；部分库函数会封装系统调用，另一些只在用户态计算。程序经 编译→链接→装载 成为进程。",
  "常用命令：ls/cat/pwd/find 管文件目录，ps/kill 管进程，useradd/userdel/chmod/chown 管用户与权限，gcc/make/gdb 管编译调试。"]},
2:{title:"文件与目录操作",points:[
  "文件 I/O 用 open/read/write/close 与文件描述符 FD 打交道；read 返回 0 表示读到 EOF。",
  "FD 是进程内索引、OFD 保存偏移与打开状态、inode 标识文件对象：dup/fork 共享 OFD（偏移联动），重新 open 则独立。lseek 移动偏移。",
  "stat 读属性，chmod/chown 改权限与属主；目录用 opendir/readdir 遍历，目录项只是名字到 inode 的映射。"]},
3:{title:"进程与线程",points:[
  "fork 后父得子 PID、子得 0；exec 替换程序映像但不创建新进程（PID 不变）。",
  "wait/waitpid 回收子进程并读取退出状态；僵尸(Z)是已退出但尚未被回收的进程。",
  "pthread_create 创建线程：同进程内共享地址空间、TID 不同；join 回收可连接线程；信号可发到单个线程。"]},
4:{title:"线程同步和进程间通信",points:[
  "线程同步：互斥锁保护临界区、条件变量配合谓词（唤醒后要重查）、读写锁读共享写排他。",
  "进程间通信：管道是字节流、消息队列保留边界、共享内存不自动同步（要配合同步手段）、信号量是计数同步。",
  "System V IPC 对象独立于进程存在，须显式清理；在单槽生产者–消费者实验中，生产者等槽空，消费者等槽满。每次从条件等待返回时都要在锁内重查谓词。"]},
5:{title:"综合与扩展",points:[
  "综合练习把文件、进程、管道、同步等串起来，训练故障诊断与综合编程。",
  "网络套接字：TCP 是可靠字节流、UDP 保留数据报边界；网络字节序是大端（0x1234 → 12 34）。",
  "随机管道排错：根据 PID/FD/管道编号/读写方向判断哪个写端没关，修复后核对输出与资源回收。"]}
};
const requested = new URLSearchParams(location.search).get('ch');
const ch = Object.hasOwn(KNOW,requested)?requested:'1';
const k = KNOW[ch] || KNOW[1];
document.getElementById('ktitle').textContent = '第 ' + ch + ' 章 · ' + k.title;
document.getElementById('body').innerHTML = k.points.map(p => '<p>· ' + p + '</p>').join('');
const back = document.getElementById('return-experiment');
if(history.length<=1)back.textContent='返回课程首页';
back.addEventListener('click',()=>{if(history.length>1) history.back(); else location.href='index.html';});