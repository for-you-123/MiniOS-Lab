#!/usr/bin/env python3
"""
MiniOS Lab 完整版 —— 实验数据（与引擎解耦）。
5 章、35 项。保留旧 ID 作为存储键，显示顺序由 ROUTES 统一确定。
里程碑类型：
  output —— 累计终端输出命中正则（判分时 re.M|re.S）
  file   —— 真实文件内容(content) / 权限(mode) / 硬链接同 inode(inode_equal)
"""
import os

CHAPTERS = {
    1: "操作系统基本知识",
    2: "文件与目录操作",
    3: "进程与线程",
    4: "线程同步和进程间通信",
    5: "综合与扩展",
}

PROJECTS = {
    # ---------------- 第 1 章 ----------------
    "1_1": {"chapter": 1, "lesson": "1.1", "title": "内核与发行版",
            "goal": "区分 Linux 内核名与发行版信息",
            "knowledge": "内核管理硬件、发行版提供用户空间工具",
            "task": "用 uname -s 查内核名称，再 cat /etc/os-release 看发行版。",
            "milestones": [
                {"desc": "uname -s 输出 Linux", "type": "output", "expect": r"^Linux$"},
                {"desc": "os-release 含 NAME=", "type": "output", "expect": r"^NAME="},
            ]},
    "1_3": {"chapter": 1, "lesson": "1.3", "title": "目录与隐藏文件",
            "goal": "看懂当前目录与隐藏条目",
            "knowledge": "点开头是名称约定，不是内核拒绝",
            "task": "pwd 看当前目录；ls -a 看隐藏文件 .hidden。",
            "setup": "fixture",
            "milestones": [
                {"desc": "pwd 输出在会话临时目录", "type": "cwd"},
                {"desc": "ls -a 显示 .hidden", "type": "output", "expect": r"\.hidden"},
            ]},

    # ---------------- 第 2 章 ----------------
    "2_2": {"chapter": 2, "lesson": "2.2", "title": "ELF 文件头",
            "goal": "读可执行文件的 ELF 头",
            "knowledge": "ELF 是文件格式，不是进程",
            "task": "readelf -h /bin/ls 读 ELF 头，看 Class 与 Entry point。",
            "milestones": [
                {"desc": "看到 Class 字段", "type": "output", "expect": r"Class:"},
                {"desc": "看到入口地址", "type": "output", "expect": r"Entry point address:"},
            ]},
    "2_4": {"chapter": 2, "lesson": "2.4", "title": "Make 构建",
            "goal": "预览与执行一次增量构建",
            "knowledge": "Makefile 是依赖图，不是命令清单",
            "task": "make -n app 预览，再 make app 真正构建并核对目标内容。",
            "setup": "make",
            "milestones": [
                {"desc": "make -n 预览出 cat 命令", "type": "output", "expect": r"cat a\.txt b\.txt > app"},
                {"desc": "app 文件内容 = AB（真实文件）", "type": "file", "path": "app", "content": "AB"},
            ]},

    # ---------------- 第 3 章 ----------------
    "3_1": {"chapter": 3, "lesson": "3.1", "title": "普通文件、管道与字符设备",
            "goal": "字符设备、管道与普通文件的接口差异",
            "knowledge": "统一 FD 接口下，不同对象的 read/lseek 行为不同",
            "task": "ls -ld /dev/null 看字符设备；再用观察器验证普通文件可 lseek、管道 ESPIPE、字符设备类型。",
            "milestones": [
                {"desc": "/dev/null 首字符 c", "type": "output", "expect": r"^c"},
                {"desc": "regular_seek=1 且 pipe_seek=ESPIPE 且 device_is_char=1", "type": "output",
                 "expect": r"regular_seek=1.*pipe_seek=ESPIPE.*device_is_char=1"},
            ]},
    "3_2": {"chapter": 3, "lesson": "3.2", "title": "inode 与硬链接",
            "goal": "名称→inode→OFD→FD 四层关系",
            "knowledge": "同一 inode 不代表共享偏移",
            "task": "ls -li sample.txt alias.txt 看硬链接；观察器验证 dup 共享偏移、独立 open 不共享。",
            "setup": "fixture",
            "milestones": [
                {"desc": "两个名字是同一 inode（硬链接）", "type": "file", "path": "sample.txt", "inode_equal": "alias.txt"},
                {"desc": "观察器 shared=2; independent=0", "type": "output", "expect": r"shared=2; independent=0"},
            ]},
    "3_3": {"chapter": 3, "lesson": "3.3", "title": "共享偏移 vs 独立偏移",
            "goal": "read/lseek 改的是 OFD 偏移",
            "knowledge": "dup/fork 共享偏移，重新 open 独立",
            "task": "head -c 2 sample.txt 读前两字节；观察器验证共享偏移=2、独立=0。",
            "setup": "fixture",
            "milestones": [
                {"desc": "head -c 2 输出 AB", "type": "output", "expect": r"^AB$"},
                {"desc": "观察器 shared=2; independent=0", "type": "output", "expect": r"shared=2; independent=0"},
            ]},
    "3_4": {"chapter": 3, "lesson": "3.4", "title": "权限位",
            "goal": "mode 三组八进制位",
            "knowledge": "644 = owner rw、group/other 只读",
            "task": "stat 看 644 5；chmod 600 改权限；再 stat 确认。",
            "setup": "fixture",
            "milestones": [
                {"desc": "stat 输出 644 5", "type": "output", "expect": r"^644 5$"},
                {"desc": "sample.txt 真实权限 = 600", "type": "file", "path": "sample.txt", "mode": "600"},
            ]},
    "3_5": {"chapter": 3, "lesson": "3.5", "title": "目录与隐藏文件",
            "goal": "ls -a 与 find 的区别",
            "knowledge": "目录 r 列举、x 搜索/穿越",
            "task": "ls -a 看 .hidden；find . -maxdepth 1 -type f 只列当前层普通文件。",
            "setup": "fixture",
            "milestones": [
                {"desc": "ls -a 显示 .hidden", "type": "output", "expect": r"\.hidden"},
                {"desc": "find 列出 ./sample.txt", "type": "output", "expect": r"\./sample\.txt"},
            ]},
    "3_6": {"chapter": 3, "lesson": "3.6", "title": "拆读一行 ls -l",
            "goal": "逐个字段读懂 ls -l",
            "knowledge": "ls 组合枚举与属性，长度≠磁盘占用",
            "task": "ls -li sample.txt 看 inode 与类型；stat -c '%F %s' 独立核对。",
            "setup": "fixture",
            "milestones": [
                {"desc": "ls -li 显示 inode 且普通文件(-)", "type": "output", "expect": r"^\s*\d+\s+-"},
                {"desc": "stat 显示 regular file 5", "type": "output", "expect": r"^regular file 5$"},
            ]},

    # ---------------- 第 4 章 ----------------
    "4_3": {"chapter": 4, "lesson": "4.3", "title": "fork 与 exec",
            "goal": "exec 替换映像、不创建新进程",
            "knowledge": "exec 成功不改变 PID",
            "task": "观察器 fork-exec：比较 fork 后与 exec 后的 PID。",
            "milestones": [
                {"desc": "same_pid=1", "type": "output", "expect": r"same_pid=1"},
                {"desc": "exit=0", "type": "output", "expect": r"exit=0"},
            ]},
    "4_4": {"chapter": 4, "lesson": "4.4", "title": "僵尸进程",
            "goal": "观察 Z 态与回收",
            "knowledge": "Z 已退出未回收，不是持续占 CPU",
            "task": "观察器 zombie 制造 Z 态并回收，核对退出码。",
            "milestones": [
                {"desc": "观察到 state=Z", "type": "output", "expect": r"state=Z"},
                {"desc": "回收 reaped=1; code=7", "type": "output", "expect": r"reaped=1; code=7"},
            ]},

    # ---------------- 第 5 章 ----------------
    "5_1": {"chapter": 5, "lesson": "5.1", "title": "重定向",
            "goal": "stdout 重定向到文件",
            "knowledge": "改的是 FD 目标，不是文本内容",
            "task": "观察器 redirect：把 echo 的 stdout 写入文件并核对。",
            "milestones": [
                {"desc": "child_exit=0", "type": "output", "expect": r"child_exit=0"},
                {"desc": "file=hello", "type": "output", "expect": r"file=hello"},
            ]},
    "5_3": {"chapter": 5, "lesson": "5.3", "title": "管道 EOF",
            "goal": "EAGAIN、数据、EOF 的区别",
            "knowledge": "空有写端 EAGAIN；全关写端且读空才 EOF",
            "task": "观察器 pipe-eof 验证三态；再用三段管道把两行 hello 计数。",
            "milestones": [
                {"desc": "EAGAIN→HELLO→读空 return 0", "type": "output", "expect": r"empty_open=EAGAIN.*data=HELLO.*last_writer_closed_read=0"},
                {"desc": "管道计数输出 2", "type": "output", "expect": r"^\s*2\s*$"},
            ]},

    # ---------------- 第 6 章 ----------------
    "6_1": {"chapter": 6, "lesson": "6.1", "title": "信号与挂起",
            "goal": "屏蔽、挂起、接收",
            "knowledge": "被屏蔽信号可挂起，不是丢弃",
            "task": "kill -l 看信号名；观察器 signal-pending 验证挂起→接收。",
            "milestones": [
                {"desc": "kill -l 含 TERM", "type": "output", "expect": r"TERM"},
                {"desc": "pending 1→接收→0", "type": "output", "expect": r"pending_before=1.*received=SIGUSR1.*pending_after=0"},
            ]},
    "6_2": {"chapter": 6, "lesson": "6.2", "title": "信号处理器",
            "goal": "安装处理器、接收、还原",
            "knowledge": "异步处理函数有安全限制",
            "task": "观察器 handler：安装 SIGUSR1 处理器并向自身发送。",
            "milestones": [
                {"desc": "handler_observed=1", "type": "output", "expect": r"handler_observed=1"},
                {"desc": "restored=1", "type": "output", "expect": r"restored=1"},
            ]},

    # ---------------- 第 7 章 ----------------
    "7_4": {"chapter": 7, "lesson": "7.4", "title": "查看 System V IPC",
            "goal": "列出共享内存/消息队列/信号量",
            "knowledge": "System V IPC 对象独立于进程存在",
            "task": "ipcs 列出可见的 System V IPC 对象。",
            "milestones": [
                {"desc": "消息队列标题", "type": "output", "expect": r"(?i)message queues"},
                {"desc": "共享内存标题", "type": "output", "expect": r"(?i)shared memory"},
                {"desc": "信号量标题", "type": "output", "expect": r"(?i)semaphore arrays"},
            ]},
    "7_5": {"chapter": 7, "lesson": "7.5", "title": "消息队列",
            "goal": "按类型接收消息",
            "knowledge": "消息队列支持类型选择，不是无条件 FIFO",
            "task": "观察器 msg：发两条不同类型消息，按类型 2 取出。",
            "milestones": [
                {"desc": "type=2; message=SECOND", "type": "output", "expect": r"type=2; message=SECOND"},
                {"desc": "cleanup=1", "type": "output", "expect": r"cleanup=1"},
            ]},

    # ---------------- 第 8 章 ----------------
    "8_1": {"chapter": 8, "lesson": "8.1", "title": "线程身份",
            "goal": "同 PID、不同 TID",
            "knowledge": "线程在同一进程内执行，TID 独立",
            "task": "观察器 threads：核对主线程与工作线程的 PID/TID。",
            "milestones": [
                {"desc": "same_pid=1", "type": "output", "expect": r"same_pid=1"},
                {"desc": "different_tid=1 且 joined=1", "type": "output", "expect": r"different_tid=1.*joined=1"},
            ]},
    "8_4": {"chapter": 8, "lesson": "8.4", "title": "互斥计数",
            "goal": "防止丢失更新",
            "knowledge": "n++ 要保护整个读改写临界区",
            "task": "观察器 lock：两线程各加 10000 次，应得 20000。",
            "milestones": [
                {"desc": "counter=20000 且 expected=20000", "type": "output", "expect": r"counter=20000; expected=20000"},
            ]},

    # ---------------- 第 9 章 ----------------
    "9_2": {"chapter": 9, "lesson": "9.2", "title": "条件变量与生产者–消费者",
            "goal": "用条件变量传递 1、2、3，核对每次放入和取出后的槽位占用",
            "knowledge": "唤醒后要重查谓词，防虚假唤醒",
            "task": "运行 condition，找出 put 和 take 交替的原因，核对消费总和及空槽状态。",
            "milestones": [
                {"desc": "产消各 3 项，和为 6，槽位已空", "type": "output", "expect": r"produced=3; consumed=3; sum=6; empty=1"},
                {"desc": "predicate=1; observed=1", "type": "output", "expect": r"predicate=1; observed=1"},
                {"desc": "joined=1", "type": "output", "expect": r"joined=1"},
            ]},
    "9_3": {"chapter": 9, "lesson": "9.3", "title": "读写锁",
            "goal": "读共享、写互斥",
            "knowledge": "多读者可并发，写者需排他",
            "task": "观察器 rwlock：已有读锁时，第二个读者成功、写者忙。",
            "milestones": [
                {"desc": "second_reader=1 且 writer_busy=1", "type": "output", "expect": r"second_reader=1; writer_busy=1"},
                {"desc": "writer_after=1", "type": "output", "expect": r"writer_after=1"},
            ]},

    # ---------------- 第 10 章 ----------------
    "10_1": {"chapter": 10, "lesson": "10.1", "title": "TCP 回环",
            "goal": "监听 FD 与连接 FD 不同",
            "knowledge": "TCP 是字节流，不保留消息边界",
            "task": "观察器 tcp：回环建立连接、收发 HELLO、半关闭。",
            "milestones": [
                {"desc": "distinct_fd=1", "type": "output", "expect": r"distinct_fd=1"},
                {"desc": "tcp=HELLO; eof=0", "type": "output", "expect": r"tcp=HELLO; eof=0"},
            ]},
    "10_3": {"chapter": 10, "lesson": "10.3", "title": "字节序",
            "goal": "网络字节序是大端",
            "knowledge": "0x1234 网络序为 12 34",
            "task": "观察器 byteorder：看 16 位数的网络字节序。",
            "milestones": [
                {"desc": "network_hex=1234", "type": "output", "expect": r"network_hex=1234"},
                {"desc": "host_order 为 little/big", "type": "output", "expect": r"host_order=(little|big)"},
            ]},
}


def fixture(sess_dir):
    """复刻原工程 setup:fixture。"""
    p = os.path.join(sess_dir, "sample.txt")
    with open(p, "w", encoding="utf-8") as f:
        f.write("ABCDE")
    os.chmod(p, 0o644)
    try:
        os.link(p, os.path.join(sess_dir, "alias.txt"))
    except OSError:
        pass
    with open(os.path.join(sess_dir, ".hidden"), "w") as f:
        pass


def make_fixture(sess_dir):
    """复刻原工程 setup:make。"""
    with open(os.path.join(sess_dir, "a.txt"), "w") as f:
        f.write("A")
    with open(os.path.join(sess_dir, "b.txt"), "w") as f:
        f.write("B")
    with open(os.path.join(sess_dir, "Makefile"), "w") as f:
        f.write("app: a.txt b.txt\n\tcat a.txt b.txt > app\n")


# 实时 OS 实验：内容全部是 OS/Linux 机制（进程/文件描述符/管道），
# 由真实系统调用引擎驱动、逐步操作并回显 /proc 证据。
DEEP_PROJECTS = {
    "fd": {
        "chapter": 3, "lesson": "3.3", "type": "live", "lesson_key": "fd",
        "title": "文件描述符共享偏移（实时）",
        "goal": "亲手读 / 重新 open，观察 FD↔OFD 的真实偏移联动",
        "knowledge": "dup/fork 继承同一 OFD → 偏移联动；重新 open → 独立偏移",
    },
    "process": {
        "chapter": 4, "lesson": "4.4", "type": "live", "lesson_key": "process",
        "title": "进程生命周期（实时）",
        "goal": "fork → 观察 → 退出 → Z 态 → 回收，看真实 /proc 状态",
        "knowledge": "waitid(WNOWAIT) 只看不回收；waitpid 才读取退出码并回收",
    },
    "pipe": {
        "chapter": 5, "lesson": "5.3", "type": "live", "lesson_key": "pipe",
        "title": "管道阻塞与 EOF（实时）",
        "goal": "真实阻塞 read / EAGAIN / 满缓冲 / 关写端后 EOF",
        "knowledge": "空管道仍有写端 → 阻塞或 EAGAIN；全关写端且读空才返回 0",
    },
    "shell": {
        "chapter": 5, "lesson": "5.3", "type": "live", "lesson_key": "shell",
        "title": "管道残留写端排错（实时）",
        "goal": "在真实 cat|grep|wc 里定位并修复被父进程误留的写端",
        "knowledge": "Shell 管道 = fork+dup2+exec+close；父进程漏关写端会让下游收不到 EOF",
    },
}


def setup_for(sess_dir, kind):
    if kind == "fixture":
        fixture(sess_dir)
    elif kind == "make":
        make_fixture(sess_dir)
# 唯一课程目录：按知识体系归类，而不是沿用实验最初开发时的编号。
# 旧实验 ID 保持不变，确保本地进度、笔记和测试记录仍可关联。
ROUTES=[
 # 第一章：操作系统基本知识
 '1_1 2_2 2_4 2_5',
 # 第二章：文件与目录操作
 '1_3 1_4 3_1 3_2 3_3 fd 3_4 3_5 3_6',
 # 第三章：进程与线程（信号处理属于进程控制/线程行为）
 '4_3 4_4 process 8_1 8_5 6_1 6_2 6_3',
 # 第四章：线程同步和进程间通信
 '8_4 5_1 5_3 pipe 7_4 7_5 7_6 9_2 9_3 9_4',
 # 第五章：综合与扩展
 'shell 10_3 10_1 10_4',
]
def lesson(k,title,goal,tip,checks,setup=''):
    PROJECTS[k]=dict(chapter=int(k.split('_')[0]),lesson=k.replace('_','.'),title=title,goal=goal,task=goal,knowledge=tip,setup=setup,
        milestones=[dict(desc=d,type='output',expect=e) for d,e in checks])
lesson('1_4','找回交接单','找出随机命名的隐藏交接单并读取交班口令。','以点开头的文件需要显示隐藏项。',[('找到 .ticket- 开头的文件',r'\.ticket-[a-f0-9]{6}'),('读取交接单','SHIFT-OK')])
lesson('2_5','修好损坏的构建','构建 app，复现失败并检查构建规则。补齐只含 B 的依赖，再构建并读取产物。','规则冒号右边列出了必需文件。',[('复现依赖缺失','b.txt'),('读取构建规则','app: a.txt b.txt'),('重新构建','cat a.txt b.txt'),('核对产物为两个字节 AB，无换行',r'\AAB\Z')],'make')
for k,t,g,h,e in [
 ('6_3','处理期间的信号屏蔽','核对处理器运行期间的附加屏蔽与恢复','附加掩码只在处理期间生效。','handler=1; extra_mask=1; restored=1'),
 ('7_6','共享内存','观察子进程写入后的共享值和清理结果','共享区域不是普通局部变量。','shared_value=9.*cleanup=1'),
 ('8_5','线程信号掩码','验证工作线程屏蔽信号后主线程是否改变','一个进程中的不同线程可有不同掩码。','worker_blocked=1; main_unchanged=1'),
 ('9_4','信号量归还','追踪获取与归还前后的可用数量','每次成功获取都会消耗一个许可。','count=1->0->1.*cleanup=1'),
 ('10_4','UDP 回环','确认收到的数据报内容和字节数','接收端绑定回环地址后等待数据报。','udp=PING; bytes=4')]:
    lesson(k,t,g,h,[(g,e)])


# —— 按中国大学 MOOC《Linux 操作系统编程》大纲重排章节与练习编号 ——
# ROUTES 每行对应一章，行内顺序即该章的练习顺序。
for _ci, _line in enumerate(ROUTES, 1):
    _line = _line.strip()
    if not _line:
        continue
    for _seq, _pid in enumerate(_line.split(), 1):
        if _pid in PROJECTS:
            PROJECTS[_pid]["chapter"] = _ci
            PROJECTS[_pid]["lesson"] = f"{_ci}.{_seq}"
        if _pid in DEEP_PROJECTS:
            DEEP_PROJECTS[_pid]["chapter"] = _ci
            DEEP_PROJECTS[_pid]["lesson"] = f"{_ci}.{_seq}"
