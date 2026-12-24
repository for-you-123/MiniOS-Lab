'use strict';

const KNOW = {
  1:{title:"操作系统基本知识",points:[
    "Linux 严格说是内核，发行版还包含用户空间工具、库、包管理与服务；uname 看内核，/etc/os-release 看发行版。",
    "应用通过系统调用请求内核服务；部分库函数会封装系统调用，另一些只在用户态计算。程序经 编译→链接→装载 成为进程。",
    "常用命令：ls/cat/pwd/find 管文件目录，ps/kill 管进程，gcc/make/gdb 管编译调试。"]},
  2:{title:"文件与目录操作",points:[]},
  3:{title:"进程与线程",points:[
    "fork 后父得子 PID、子得 0；exec 替换程序映像但不创建新进程（PID 不变）。",
    "wait/waitpid 回收子进程并读取退出状态；僵尸(Z)是已退出但尚未被回收的进程。",
    "pthread_create 创建线程：同进程内共享地址空间、TID 不同；join 回收可连接线程；信号可发到单个线程。"]},
  4:{title:"线程同步和进程间通信",points:[
    "线程同步：互斥锁保护临界区、条件变量配合谓词（唤醒后要重查）、读写锁读共享写排他。",
    "进程间通信：管道是字节流、消息队列保留边界、共享内存不自动同步（要配合同步手段）、信号量是计数同步。",
    "System V IPC 对象独立于进程存在，须显式清理；条件等待返回后要在锁内重查谓词。"]},
  5:{title:"综合与扩展",points:[
    "综合练习把文件、进程、管道、同步等串起来，训练故障诊断与综合编程。",
    "网络套接字：TCP 是可靠字节流、UDP 保留数据报边界；网络字节序是大端。",
    "随机管道排错：根据 PID/FD/管道编号/读写方向判断哪个写端没关，修复后核对输出与资源回收。"]}
};

const chapter2 = `
<section class="learning-intro">
  <span class="eyebrow">CHAPTER 02 · FILE SYSTEM & I/O</span>
  <h2>这一章要学会什么？</h2>
  <p>文件 I/O 不只是记住 <code>open()</code>、<code>read()</code>、<code>write()</code>。关键是理解：程序拿到的文件描述符指向什么、多个描述符是否共享读取位置，以及目录名、inode 和文件内容之间是什么关系。</p>
  <div class="learning-outcomes">
    <div><b>能解释</b><span>FD、OFD、inode 的关系</span></div>
    <div><b>能操作</b><span>打开、读取、写入、定位和关闭文件</span></div>
    <div><b>能判断</b><span>硬链接、权限、目录遍历与文件类型</span></div>
  </div>
  <p class="learning-path"><b>建议顺序：</b>先理解文件对象 → 再学系统调用 → 再看偏移共享 → 最后学习目录与权限。</p>
</section>

<section class="lesson-card" id="k-file-model">
  <div class="lesson-card-head"><span class="lesson-no">01</span><div><h2>文件名、inode、OFD 与 FD：四层关系</h2><p>先弄清楚程序究竟在操作什么。</p></div></div>
  <p>在 Linux 中，文件名不是文件本身。目录项负责把一个名字关联到 inode；inode 保存文件类型、权限、所有者、大小以及数据块等元信息（文件内容本身不存放在文件名里）。进程通过文件描述符访问已经打开的对象。</p>
  <div class="layer-diagram" role="img" aria-label="文件名映射到 inode，打开文件描述表项通过文件描述符引用打开文件描述">
    <div class="layer-node"><b>目录项 / 文件名</b><span>sample.txt</span><small>名字 → inode 编号</small></div><div class="layer-arrow">↓ 查找</div>
    <div class="layer-node"><b>inode</b><span>文件对象的元信息</span><small>类型、权限、大小、链接计数等</small></div><div class="layer-arrow">↓ open() 后建立引用</div>
    <div class="layer-node"><b>打开文件描述（OFD）</b><span>打开状态、当前文件偏移、状态标志</span><small>同一个 OFD 可以被多个 FD 引用</small></div><div class="layer-arrow">↑ 进程通过 FD 访问</div>
    <div class="layer-node layer-node-accent"><b>文件描述符表（FD）</b><span>0 / 1 / 2 / 3 …</span><small>进程内的整数索引</small></div>
  </div>
  <div class="callout"><b>记忆方式：</b>文件名是“称呼”，inode 是“文件对象身份”，OFD 是“一次打开所维护的状态”，FD 是“进程手里的访问编号”。</div>
  <h3>几个容易混淆的概念</h3>
  <ul>
    <li><b>FD（file descriptor，文件描述符）</b>：进程文件描述符表中的非负整数。通常 0 是标准输入、1 是标准输出、2 是标准错误。</li>
    <li><b>OFD（open file description，打开文件描述）</b>：内核维护的一次打开实例，记录当前偏移和文件状态标志等。</li>
    <li><b>inode</b>：文件系统中的对象标识及元信息。硬链接的两个名字可以指向同一个 inode。</li>
  </ul>
  <div class="example"><b>命令观察</b><pre><code>ls -li sample.txt alias.txt
stat sample.txt</code></pre><p>如果两个名字显示相同 inode 编号，且它们确实是硬链接，那么它们指向同一个文件对象。不要仅凭文件名相似就判断它们相同。</p></div>
  <details class="answer-box"><summary>检查理解：同一个 inode 是否意味着读取偏移一定共享？</summary><p><b>答案：不意味着。</b>偏移属于 OFD，不属于 inode。两个独立的 <code>open()</code> 通常创建两个 OFD，即使它们指向同一个 inode，读取偏移仍然独立。</p></details>
</section>

<section class="lesson-card" id="k-syscalls">
  <div class="lesson-card-head"><span class="lesson-no">02</span><div><h2>文件 I/O 的四个基本系统调用</h2><p>open → read/write → close，是最常见的文件访问流程。</p></div></div>
  <h3>函数原型与返回值</h3>
  <div class="api-grid">
    <div><code>int open(const char *path, int flags, ...);</code><p>成功返回 FD；失败返回 -1，并设置 <code>errno</code>。使用 <code>O_CREAT</code> 时还要提供权限参数。</p></div>
    <div><code>ssize_t read(int fd, void *buf, size_t count);</code><p>返回实际读取字节数；0 表示到达 EOF；-1 表示出错。</p></div>
    <div><code>ssize_t write(int fd, const void *buf, size_t count);</code><p>返回实际写入字节数；可能少于请求数量，调用者需要处理部分写入。</p></div>
    <div><code>int close(int fd);</code><p>关闭这个 FD。不要重复关闭同一个已关闭 FD，也不要忽略重要写入路径上的错误。</p></div>
  </div>
  <h3>常见 flags</h3>
  <table class="knowledge-table"><thead><tr><th>标志</th><th>含义</th><th>常见用途</th></tr></thead><tbody>
    <tr><td><code>O_RDONLY</code></td><td>只读打开</td><td>读取已有文件</td></tr>
    <tr><td><code>O_WRONLY</code></td><td>只写打开</td><td>只向文件写入</td></tr>
    <tr><td><code>O_RDWR</code></td><td>读写打开</td><td>需要同时读写</td></tr>
    <tr><td><code>O_CREAT</code></td><td>文件不存在时创建</td><td>通常还要传入 mode 权限参数</td></tr>
    <tr><td><code>O_TRUNC</code></td><td>打开时截断已有普通文件</td><td>谨慎使用，会清空原内容</td></tr>
    <tr><td><code>O_APPEND</code></td><td>每次写入前定位到文件末尾</td><td>追加日志</td></tr>
  </tbody></table>
  <h3>完整示例：读取文件并输出到标准输出</h3>
  <pre class="code-example"><code>#include &lt;fcntl.h&gt;
#include &lt;unistd.h&gt;
#include &lt;stdio.h&gt;
#include &lt;errno.h&gt;

int main(void) {
    int fd = open("sample.txt", O_RDONLY);
    if (fd == -1) {
        perror("open");
        return 1;
    }

    char buf[128];
    ssize_t n;
    while (1) {
        do {
            n = read(fd, buf, sizeof(buf));
        } while (n == -1 && errno == EINTR);
        if (n == 0) break;
        if (n == -1) {
            perror("read");
            close(fd);
            return 1;
        }

        ssize_t sent = 0;
        while (sent &lt; n) {
            ssize_t w = write(STDOUT_FILENO, buf + sent, (size_t)(n - sent));
            if (w == -1 && errno == EINTR) continue;
            if (w <= 0) {
                perror("write");
                close(fd);
                return 1;
            }
            sent += w;
        }
    }

    close(fd);
    return 0;
}</code></pre>
  <h3>代码怎么读？</h3>
  <ol class="line-explain">
    <li><code>open(..., O_RDONLY)</code>：以只读方式打开文件，返回一个 FD。</li>
    <li><code>fd == -1</code>：判断打开是否失败；<code>perror()</code> 根据 <code>errno</code> 输出原因。</li>
    <li><code>read()</code>：每次最多读取缓冲区大小，返回值 <code>n</code> 才是本次实际字节数；被信号中断时用 <code>EINTR</code> 判断并重试。</li>
    <li><code>while (sent &lt; n)</code>：处理 <code>write()</code> 部分写入的情况，不能假设一次写完；同样处理 <code>EINTR</code>。</li>
    <li><code>n == 0</code>：读取到 EOF，循环结束；这不是错误。</li>
    <li><code>close(fd)</code>：释放本进程持有的描述符。</li>
  </ol>
  <div class="callout callout-warn"><b>初学者常见错误：</b><code>read()</code> 不保证一次读满请求的字节数；<code>write()</code> 也不保证一次写完。真实程序必须检查返回值。</div>
  <details class="answer-box"><summary>检查理解：read 返回 0 是不是读取失败？</summary><p><b>答案：不是。</b>对普通文件而言，返回 0 表示当前偏移已经到达文件末尾（EOF）。出错通常返回 -1，并通过 <code>errno</code> 说明原因。</p></details>
</section>

<section class="lesson-card" id="k-offset">
  <div class="lesson-card-head"><span class="lesson-no">03</span><div><h2>文件偏移：为什么 dup 和重新 open 不一样？</h2><p>这是本章最重要的机制之一。</p></div></div>
  <p>对可定位的普通文件，OFD 维护当前文件偏移。成功读取通常会推进偏移；<code>lseek()</code> 可以显式改变偏移。</p>
  <pre><code>off_t lseek(int fd, off_t offset, int whence);</code></pre>
  <ul>
    <li><code>SEEK_SET</code>：从文件开头计算。</li>
    <li><code>SEEK_CUR</code>：从当前偏移计算。</li>
    <li><code>SEEK_END</code>：从文件末尾计算。</li>
  </ul>
  <div class="compare-grid">
    <div class="compare-card"><h3>dup(fd)</h3><b>共享 OFD</b><p>新 FD 和旧 FD 指向同一个 OFD，因此读取任意一个 FD，另一个看到的偏移也随之变化。</p></div>
    <div class="compare-card"><h3>open(path, ...)</h3><b>新的 OFD</b><p>再次打开同一个文件通常创建新的 OFD，两个打开实例的偏移彼此独立。</p></div>
  </div>
  <h3>用 sample.txt（内容 ABCDE）推演</h3>
  <table class="knowledge-table"><thead><tr><th>操作</th><th>共享 OFD 的偏移</th><th>独立 OFD 的偏移</th></tr></thead><tbody>
    <tr><td>初始打开</td><td>0</td><td>—</td></tr>
    <tr><td>共享描述符读取 2 字节</td><td>2</td><td>—</td></tr>
    <tr><td>通过共享 FD 再读 1 字节</td><td>3</td><td>—</td></tr>
    <tr><td>重新 open 后读取 1 字节</td><td>3（不变）</td><td>1</td></tr>
  </tbody></table>
  <p>因此，重新打开的描述符从文件开头读到 <code>A</code>；共享 OFD 的下一次读取会从偏移 3 继续，读到 <code>D</code>。</p>
  <div class="callout"><b>关键结论：</b>偏移属于 OFD。<code>dup()</code> 和 <code>fork()</code> 后继承的描述符会共享原 OFD；独立调用 <code>open()</code> 通常创建新的 OFD。</div>
  <details class="answer-box"><summary>检查理解：同一文件被 open 两次，两个 FD 的偏移会自动同步吗？</summary><p><b>答案：不会。</b>两个独立的 open 调用建立不同的 OFD，各自维护自己的偏移。它们指向同一个 inode，不代表共享打开状态。</p></details>
</section>

<section class="lesson-card" id="k-inode">
  <div class="lesson-card-head"><span class="lesson-no">04</span><div><h2>inode 与硬链接：一个文件可以有多个名字</h2><p>理解文件身份，不要把名字当成文件本身。</p></div></div>
  <p>硬链接是在目录中增加一个名字，让它指向已有 inode。两个硬链接通常具有相同 inode 编号，修改其中一个名字所指向的文件内容，另一个名字看到的也是同一份内容。</p>
  <p><code>stat()</code> 查询文件属性时会跟随符号链接；<code>lstat()</code> 查询链接本身的属性，不跟随最后一级符号链接。需要区分“链接对象”和“链接目标”时，这个差别很重要。</p>
  <pre><code>ls -li sample.txt alias.txt
stat sample.txt
ln sample.txt backup.txt</code></pre>
  <ul>
    <li><code>ls -i</code> 显示 inode 编号。</li>
    <li><code>ln 原文件 新名字</code> 创建硬链接（同一文件系统内）。</li>
    <li><code>rm 一个名字</code> 只移除该目录项；只要还有其他硬链接，文件对象仍可通过其他名字访问。</li>
  </ul>
  <h3>硬链接与符号链接不要混淆</h3>
  <table class="knowledge-table"><thead><tr><th>对比</th><th>硬链接</th><th>符号链接</th></tr></thead><tbody>
    <tr><td>指向</td><td>直接关联同一 inode</td><td>自身是一个独立 inode，内容保存目标路径</td></tr>
    <tr><td>跨文件系统</td><td>通常不允许</td><td>可以指向其他文件系统路径</td></tr>
    <tr><td>目标删除后</td><td>其他硬链接仍可访问文件</td><td>可能成为悬空链接</td></tr>
  </tbody></table>
  <div class="callout callout-warn"><b>重要边界：</b>硬链接通常不能用于目录（特权系统工具和文件系统内部机制除外），以避免目录结构形成任意环。</div>
  <details class="answer-box"><summary>检查理解：删除 sample.txt 后，alias.txt 是否也会立刻消失？</summary><p><b>答案：不会。</b>删除的是 sample.txt 这个目录项。如果 alias.txt 仍指向同一个 inode，文件仍可通过 alias.txt 访问。inode 的链接计数降为 0 且没有进程继续打开该对象时，空间才可回收。</p></details>
</section>

<section class="lesson-card" id="k-dir">
  <div class="lesson-card-head"><span class="lesson-no">05</span><div><h2>目录遍历：目录保存的是名字和对象关联</h2><p>目录也是文件系统对象，但它的内容组织方式不同。</p></div></div>
  <p>目录项把文件名关联到 inode。程序可以使用目录 API 逐项读取目录项，而不是把目录当作普通文本文件处理。</p>
  <pre><code>#include &lt;dirent.h&gt;
#include &lt;stdio.h&gt;

int main(void) {
    DIR *dir = opendir(".");
    if (dir == NULL) {
        perror("opendir");
        return 1;
    }

    struct dirent *entry;
    while ((entry = readdir(dir)) != NULL) {
        printf("%s\\n", entry-&gt;d_name);
    }

    closedir(dir);
    return 0;
}</code></pre>
  <ul>
    <li><code>opendir()</code>：打开目录流，成功返回 <code>DIR *</code>。</li>
    <li><code>readdir()</code>：每次返回一个目录项；读完返回 NULL。若要区分读完与错误，应在循环前清零 <code>errno</code> 并在返回 NULL 后检查。</li>
    <li><code>entry-&gt;d_name</code>：目录项名称。<code>.</code> 和 <code>..</code> 也可能出现。</li>
    <li><code>closedir()</code>：关闭目录流。</li>
  </ul>
  <p>需要可靠判断文件类型或属性时，不要完全依赖 <code>d_type</code>：某些文件系统可能不提供有效类型信息，应结合 <code>fstatat()</code> 或 <code>stat()</code> 查询。</p>
  <div class="example"><b>命令对照</b><pre><code>pwd
ls -la
find . -maxdepth 1 -type f</code></pre><p><code>ls -a</code> 显示隐藏名称；<code>find</code> 可以按深度和类型筛选。点开头只是名称约定，不代表文件类型不同。</p></div>
</section>

<section class="lesson-card" id="k-permission">
  <div class="lesson-card-head"><span class="lesson-no">06</span><div><h2>文件权限：读、写、执行分别控制什么？</h2><p>权限分为所有者、所属组和其他用户三组。</p></div></div>
  <p>权限常用八进制表示：读 <code>r=4</code>、写 <code>w=2</code>、执行 <code>x=1</code>。每组三位相加得到一个数字。</p>
  <table class="knowledge-table"><thead><tr><th>权限</th><th>数字</th><th>含义</th></tr></thead><tbody>
    <tr><td><code>rwx</code></td><td>7</td><td>读、写、执行</td></tr><tr><td><code>rw-</code></td><td>6</td><td>读、写</td></tr><tr><td><code>r-x</code></td><td>5</td><td>读、执行</td></tr><tr><td><code>r--</code></td><td>4</td><td>只读</td></tr><tr><td><code>---</code></td><td>0</td><td>无权限</td></tr>
  </tbody></table>
  <div class="example"><b>示例：0644</b><p>所有者 <code>6=rw-</code>；所属组 <code>4=r--</code>；其他用户 <code>4=r--</code>。</p><pre><code>stat -c '%a %A %U %G' sample.txt
chmod 600 sample.txt
stat -c '%a %A' sample.txt</code></pre></div>
  <h3>目录权限有特别含义</h3>
  <ul><li>目录 <code>r</code>：读取目录项名称列表。</li><li>目录 <code>x</code>：搜索/穿越目录，按名称访问其中对象通常需要它。</li><li>目录 <code>w</code>：允许修改目录项；通常还需要 <code>x</code> 才能创建、删除或重命名其中条目。</li></ul>
  <details class="answer-box"><summary>检查理解：权限 640 中，所属组成员能否写文件？</summary><p><b>答案：不能。</b>中间一位是 4，即 <code>r--</code>，只有读取权限，没有写权限。</p></details>
</section>

<section class="lesson-card" id="k-types">
  <div class="lesson-card-head"><span class="lesson-no">07</span><div><h2>文件类型与 lseek：不是所有 FD 都能定位</h2><p>统一的 FD 接口不代表所有对象行为完全相同。</p></div></div>
  <p>普通文件通常支持 <code>lseek()</code>；管道和 FIFO、套接字不支持按偏移定位。对不支持定位的对象调用 <code>lseek()</code>，通常失败并设置 <code>errno=ESPIPE</code>。</p>
  <pre><code>ls -ld /dev/null
stat -c '%F %s' sample.txt
python3 tools/lab_probe.py fd-types</code></pre>
  <p><code>/dev/null</code> 是字符设备：读取立即得到 EOF，写入的数据被丢弃。它不是普通文件，也不是管道。</p>
  <div class="callout"><b>诊断方法：</b>先识别 FD 对应的对象类型，再判断它支持哪些操作。看到 <code>ESPIPE</code> 时，不要盲目反复调用 <code>lseek()</code>，先确认对象是否可定位。</div>
</section>

<section class="lesson-card" id="k-practice">
  <div class="lesson-card-head"><span class="lesson-no">08</span><div><h2>综合练习：用证据解释文件行为</h2><p>先独立作答，再展开参考答案核对。</p></div></div>
  <div class="practice-question"><b>题目 1 · inode</b><p>执行 <code>ls -li sample.txt alias.txt</code>，两个名字 inode 相同。能否据此断定两个独立 <code>open()</code> 得到的偏移共享？</p><details class="answer-box"><summary>查看参考答案</summary><p><b>不能。</b>inode 相同说明两个名字指向同一文件对象；偏移保存在 OFD 中。独立 open 通常建立不同 OFD，偏移独立。</p></details></div>
  <div class="practice-question"><b>题目 2 · read</b><p>文件只有 5 字节，程序调用 <code>read(fd, buf, 128)</code>。返回值是否一定为 128？</p><details class="answer-box"><summary>查看参考答案</summary><p><b>不一定。</b>read 返回实际读取字节数。普通文件到达末尾时可能只返回 5；下一次读取返回 0 表示 EOF。</p></details></div>
  <div class="practice-question"><b>题目 3 · 偏移</b><p>通过 <code>dup(fd)</code> 得到 fd2。先从 fd 读取 2 字节，再从 fd2 读取 1 字节，第二次从哪里开始？</p><details class="answer-box"><summary>查看参考答案</summary><p><b>从偏移 2 开始。</b>fd 和 fd2 共享同一个 OFD，因此共享当前偏移。</p></details></div>
  <div class="practice-question"><b>题目 4 · 权限</b><p>文件权限为 640，所属组成员能否修改文件内容？</p><details class="answer-box"><summary>查看参考答案</summary><p><b>不能。</b>所属组权限位为 4（只读），没有写权限。</p></details></div>
  <div class="practice-question"><b>题目 5 · 定位</b><p>对管道读端调用 <code>lseek()</code>，出现 <code>ESPIPE</code>。这意味着文件损坏了吗？</p><details class="answer-box"><summary>查看参考答案</summary><p><b>不是。</b>管道是字节流，不支持通过文件偏移随机定位；ESPIPE 表示该对象不支持 seek。</p></details></div>
</section>

<section class="lesson-card" id="k-experiments">
  <div class="lesson-card-head"><span class="lesson-no">09</span><div><h2>回到本章实验</h2><p>把刚才学到的概念放进真实操作中验证。</p></div></div>
  <div class="experiment-links">
    <a href="lab.html?exp=1_3"><b>目录与隐藏文件</b><span>认识目录项与隐藏名称</span></a>
    <a href="lab.html?exp=1_4"><b>隐藏文件的查找与读取</b><span>用命令定位并读取文件</span></a>
    <a href="lab.html?exp=3_1"><b>普通文件、管道与字符设备</b><span>比较文件类型与 lseek 行为</span></a>
    <a href="lab.html?exp=3_2"><b>inode 与硬链接</b><span>比较两个名字对应的 inode</span></a>
    <a href="lab.html?exp=3_3"><b>dup 与 open 的文件偏移差异</b><span>验证共享 OFD 与独立 OFD</span></a>
    <a href="live.html?exp=fd"><b>文件描述符与共享偏移（实时）</b><span>观察真实进程的读取位置变化</span></a>
    <a href="lab.html?exp=3_4"><b>文件权限与八进制表示</b><span>修改权限并核对结果</span></a>
    <a href="lab.html?exp=3_5"><b>目录遍历与文件类型筛选</b><span>使用 find 筛选目录项</span></a>
    <a href="lab.html?exp=3_6"><b>拆读一行 ls -l</b><span>结合 stat 核对输出字段</span></a>
  </div>
</section>
`;

// The experiment reader and the standalone chapter share the same lesson cards.
if(['lab','live'].includes(document.body?.dataset?.page)){
  window.MiniOS.chapter2=chapter2;
}else{
  renderChapter();
}

function renderChapter(){
const requested = new URLSearchParams(location.search).get('ch');
const ch = Object.hasOwn(KNOW,requested) ? requested : '1';
const k = KNOW[ch] || KNOW[1];
document.getElementById('ktitle').textContent = '第 ' + ch + ' 章 · ' + k.title;
const body = document.getElementById('body');
if (ch === '2') {
  body.innerHTML = chapter2;
} else {
  body.innerHTML = '<div class="learning-intro"><span class="eyebrow">CHAPTER ' + String(ch).padStart(2,'0') + '</span><h2>本章关键概念</h2><p>先按实验查阅操作方法，再对照下方概念梳理本章内容。</p></div>' +
    '<div class="lesson-card"><ul class="summary-points">' + k.points.map(p => '<li>' + p + '</li>').join('') + '</ul></div>';
}

const back = document.getElementById('return-experiment');
const requestedReturn = new URLSearchParams(location.search).get('return') || '';
const allowedReturn = /^(?:lab|live|fd|seek)\.html(?:\?[a-zA-Z0-9_=&%-]*)?$/.test(requestedReturn)
  ? requestedReturn : 'index.html';
back.textContent = allowedReturn === 'index.html' ? '返回课程首页' : '返回当前实验';
back.addEventListener('click', () => {
  if (window.opener && !window.opener.closed) {
    try { window.opener.focus(); return; } catch (_) {}
  }
  location.href = allowedReturn;
});

const menu = document.createElement('nav');
menu.className = 'knowledge-toc';
menu.setAttribute('aria-label','本章内容导航');
menu.innerHTML = '<b>本章导航</b><a href="#k-file-model">文件对象</a><a href="#k-syscalls">基本 I/O</a><a href="#k-offset">文件偏移</a><a href="#k-inode">inode 与链接</a><a href="#k-dir">目录遍历</a><a href="#k-permission">文件权限</a><a href="#k-types">文件类型</a><a href="#k-practice">综合练习</a><a href="#k-experiments">本章实验</a>';
if (ch === '2') body.prepend(menu);
if(window.MiniOS){
  MiniOS.chapters.then(chapters=>{
    const chapter=chapters.find(c=>String(c.id)===ch);
    const active=new URLSearchParams(allowedReturn.split('?')[1]||'').get('exp') ||
      ({'fd.html':'fd','seek.html':'3_1'})[allowedReturn];
    const map=Study.map(chapter.experiments,active);
    body.prepend(LabFriends.reading(map,chapter),map);
  });
}
}
