// Persistent, controlled Linux laboratory. No arbitrary program input.
#include "linux_helpers.hpp"
#include "pipe_diagnosis.hpp"
#include <random>
#include <memory>
#include <sys/ioctl.h>
#include <sys/syscall.h>
#include <sys/stat.h>
#include <array>
using std::unique_ptr;
using std::make_unique;

static string optional_file(const string& path){std::ifstream f(path);string s;std::getline(f,s);return s;}
static string state_of(pid_t p){return field(proc(p)+"/status","State");}
static void set_nonblock(int fd,bool on){int flags=fcntl(fd,F_GETFL);if(flags<0||fcntl(fd,F_SETFL,on?flags|O_NONBLOCK:flags&~O_NONBLOCK)<0)sysfail("fcntl");}
// Interactive children wait for the next user action; supervisor/parent-death handles cancellation.
static char wait_command(int fd){char c;ssize_t r;do{r=read(fd,&c,1);}while(r<0&&errno==EINTR);require(r==1,"control channel closed");return c;}
static void checked_close(int fd){if(close(fd)<0)sysfail("close");}
static void duplicate(int from,int to){if(dup2(from,to)<0)sysfail("dup2");}
struct Sample {
    string path; Fd fd;
    explicit Sample(const string& content){const char* root=getenv("MINIOS_TMP_ROOT");path=string(root?root:"/tmp")+"/minios-live-XXXXXX";int f=mkstemp(path.data());if(f<0)sysfail("mkstemp");fd.v=f;try{send_all(f,content.data(),content.size());if(lseek(f,0,SEEK_SET)<0)sysfail("lseek");}catch(...){unlink(path.c_str());throw;}}
    ~Sample(){unlink(path.c_str());}
};
struct ChildMessage { long long result=0,offset=0; int error=0,fd=-1; char bytes[32]{}; };
static ChildMessage do_read(int fd,int count,bool seekable){ChildMessage m;m.fd=fd;ssize_t r;do{r=read(fd,m.bytes,size_t(count));}while(r<0&&errno==EINTR);m.result=r;m.error=r<0?errno:0;m.offset=seekable?offset_of(fd):-1;return m;}
static string data_of(const ChildMessage& m){return m.result>0?string(m.bytes,size_t(m.result)):"";}
static string message(const ChildMessage& m){return "read="+n(m.result)+(m.error?"; errno="+n(m.error):"")+(m.result>0?"; data="+data_of(m):"");}
static string result_object(const ChildMessage& m){return obj({{"return",n(m.result)},{"errno",n(m.error)},{"data",q(data_of(m))},{"offset",n(m.offset)}});}
static string observe_block(pid_t p,int fd,bool& confirmed,int step){
    string raw,st,wchan;confirmed=false;auto until=Clock::now()+std::chrono::milliseconds(250);
    do {raw=optional_file(proc(p)+"/syscall");st=state_of(p);wchan=optional_file(proc(p)+"/wchan");std::istringstream in(raw);long nr=-1;string arg;in>>nr>>arg;
        if(nr==SYS_read&&!arg.empty()&&!st.empty()&&st[0]=='S'){try{confirmed=std::stoull(arg,nullptr,0)==static_cast<unsigned>(fd);}catch(...){}}
        if(confirmed)break;
        std::this_thread::sleep_for(std::chrono::milliseconds(5));
    }while(Clock::now()<until);
    return obj({{"pid",n(p)},{"observed_step",n(step)},{"observed_us",n(elapsed_us())},{"confirmed",b(confirmed)},{"state",q(st)},{"syscall",q(raw)},{"wchan",q(wchan)},{"expected_read_number",n(SYS_read)},{"expected_fd",n(fd)}});
}
// 受控会话：只有 available() 允许的操作才能执行。
// 每次动作后在同步点采样；下一条指令到达前，真实对象仍然存在。
struct Lab {
    string lesson,phase="ready",notice="",operation="start",detail=""; int seq=0; bool done=false; int exit_code=-1,wait_status=-1,wait_nonblock=-1;
    vector<string> actions,processes,groups; string facts="{}",evidence="{}";
    unique_ptr<Sample> sample; unique_ptr<Pipe> control,ack,data;
    unique_ptr<Child> child; Fd duplicate_fd; int cfd=-1,dup_original=-1; bool independent=false,child_active=false;
    string last_read="null",blocked="null",pipe_target; int capacity=0; long long last_write=0; int write_error=0;
    unique_ptr<Pipe> p1,p2,out,aux; string aux_target; std::array<unique_ptr<Pipe>,3> gates,acks;
    std::array<unique_ptr<Child>,3> pipeline; vector<string> pipe_nodes; int retained=-1; string shell_output; vector<string> exit_codes; bool leak=false,first_timeout=false; bool cat_exited=false;
    bool challenge=false, challenge_repaired=false; int attempts=0;
    string challenge_feedback="", diagnostic_trace="null";
    vector<FdObservation> challenge_fds;
    vector<string> scan_notes;
    vector<PipeCandidate> candidates;
    std::array<bool,3> pipeline_exited{};
    // Test-only override is supplied by the local regression runner, never HTTP.
    int challenge_case(){
        const char* test=getenv("MINIOS_TEST_CHALLENGE_PIPE");
        if(test&&string(test)=="1")return 0;
        if(test&&string(test)=="2")return 1;
        return int(std::random_device{}()%2);
    }
    explicit Lab(string l):lesson(std::move(l)){
        if(lesson=="fd"){sample=make_unique<Sample>("ABCDEFGHIJ");duplicate_fd.v=dup(sample->fd.get());if(duplicate_fd.get()<0)sysfail("dup");dup_original=duplicate_fd.get();notice="已实际创建临时文件并 open/dup。";}
        else if(lesson=="pipe"){data=make_unique<Pipe>();capacity=fcntl(data->r.get(),F_GETPIPE_SZ);require(capacity>0,"F_GETPIPE_SZ");set_nonblock(data->w.get(),true);pipe_target=link_of(getpid(),data->r.get());notice="已创建真实管道，写端设为非阻塞以安全演示满缓冲区。";}
        else require(lesson=="process"||lesson=="shell","invalid lesson");
    }
    // 实验一：控制管道让子进程在两个界面步骤之间保持存活。
    void fork_process(){control=make_unique<Pipe>();ack=make_unique<Pipe>();pid_t parent=getpid(),p=fork();if(p<0)sysfail("fork");if(!p){try{child_setup(parent);control->w.reset();ack->r.reset();send(ack->w.get(),getppid());for(;;){char cmd=wait_command(control->r.get());if(cmd=='x')_exit(7);if(cmd=='t'){int result=0;for(int i=1;i<=100;++i)result+=i;send(ack->w.get(),result);}else _exit(111);}}catch(...){_exit(111);}}
        child=make_unique<Child>(p);control->r.reset();ack->w.reset();auto pp=recv<pid_t>(ack->r.get());require(pp==parent,"PPID mismatch");phase="created";detail="fork 返回 PID "+n(p)+"；子进程 getppid="+n(pp);}
    void process_step(const string& a){if(a=="create"){fork_process();notice="子进程已创建，等待控制指令。";}else if(a=="work"){send(control->w.get(),'t');int v=recv<int>(ack->r.get());require(v==5050,"work result");phase="worked";detail="子进程实际计算 1+...+100 = "+n(v);notice="子进程已完成一次任务，重新等待；这不是连续 CPU 调度轨迹。";}else if(a=="check_wait"){int status=0;auto w=waitpid(child->pid,&status,WNOHANG);if(w==child->pid)child->reaped=true;require(w==0,"child unexpectedly exited");wait_nonblock=static_cast<int>(w);detail="waitpid(WNOHANG) 返回 0";notice="子进程仍未退出，非阻塞等待立即返回。";}else if(a=="exit"){send(control->w.get(),'x');control->w.reset();siginfo_t info{};int rc;do{rc=waitid(P_PID,static_cast<id_t>(child->pid),&info,WEXITED|WNOWAIT);}while(rc<0&&errno==EINTR);if(rc<0)sysfail("waitid");require(info.si_pid==child->pid&&info.si_code==CLD_EXITED&&info.si_status==7,"unexpected exit");require(state_of(child->pid)[0]=='Z',"zombie not observed");exit_code=info.si_status;phase="zombie";detail="waitid(WNOWAIT) si_status=7；/proc State=Z";notice="子进程已退出但尚未回收。下一步执行 waitpid。";}else if(a=="reap"){int s=child->wait();require(WIFEXITED(s)&&WEXITSTATUS(s)==7,"wait status");wait_status=s;exit_code=WEXITSTATUS(s);phase="reaped";done=true;detail="waitpid 返回 "+n(child->pid)+"；退出码 7；原状态字 "+n(s);notice="退出状态已由父进程读取，子进程已回收。";}}
    // 实验二：fork/dup 共享 OFD；子进程重新 open 后创建独立 OFD。
    void fork_fd(){control=make_unique<Pipe>();ack=make_unique<Pipe>();pid_t parent=getpid(),p=fork();if(p<0)sysfail("fork");if(!p){try{child_setup(parent);control->w.reset();ack->r.reset();int f=sample->fd.get();int d=duplicate_fd.get();send(ack->w.get(),f);for(;;){char c=wait_command(control->r.get());if(c=='x')_exit(0);ChildMessage m;if(c=='o'){checked_close(f);if(d>=0){checked_close(d);d=-1;}f=open(sample->path.c_str(),O_RDONLY|O_CLOEXEC);if(f<0)sysfail("open");m.fd=f;m.offset=offset_of(f);}else if(c=='r'||c=='s'){m=do_read(f,c=='r'?1:3,true);}else _exit(111);send(ack->w.get(),m);}}catch(...){_exit(111);}}
        child=make_unique<Child>(p);control->r.reset();ack->w.reset();cfd=recv<int>(ack->r.get());phase="shared";detail="fork；子进程继承 FD "+n(cfd);notice="继承的 FD 和 dup 副本指向同一打开文件描述。";}
    void fd_step(const string& a){if(a=="create"){fork_fd();return;}if(a=="parent_read"||a=="parent_read3"){auto m=do_read(sample->fd.get(),a=="parent_read"?1:3,true);last_read=result_object(m);detail="父进程 "+message(m)+"；当前偏移 "+n(m.offset);notice="请对照父、子和 dup 的真实偏移。";}else if(a=="child_read"||a=="child_read3"){send(control->w.get(),a=="child_read"?'r':'s');auto m=recv<ChildMessage>(ack->r.get());last_read=result_object(m);detail="子进程 "+message(m)+"；当前偏移 "+n(m.offset);notice="请对照父子文件偏移是否一起移动。";}else if(a=="reopen"){send(control->w.get(),'o');auto m=recv<ChildMessage>(ack->r.get());cfd=m.fd;independent=true;phase="independent";detail="子进程 close 原 FD 与 dup，重新 open；FD="+n(cfd)+"；偏移="+n(m.offset);notice="同一文件、不同打开文件描述：新 open 的偏移独立。";}else if(a=="rewind"){auto v=lseek(sample->fd.get(),0,SEEK_SET);require(v==0,"lseek");detail="父进程 lseek(SEEK_SET,0) 返回 0";notice="共享偏移随父进程回到文件开头；独立偏移不受影响。";}else if(a=="finish"){send(control->w.get(),'x');control->w.reset();int s=child->wait();require(WIFEXITED(s)&&WEXITSTATUS(s)==0,"fd child failed");sample->fd.reset();duplicate_fd.reset();phase="finished";done=true;detail="waitpid 完成；关闭父进程实验 FD";notice="本次文件描述符实验已结束。";}}
    // 实验三：直接读取管道未读字节，阻塞读者为单独的真实进程。
    int pending(){int bytes=-1;if(ioctl(data->r.get(),FIONREAD,&bytes)<0)sysfail("FIONREAD");return bytes;}
    void collect_reader(){require(child_active,"reader inactive");auto m=recv<ChildMessage>(ack->r.get());last_read=result_object(m);int s=child->wait();require(WIFEXITED(s)&&WEXITSTATUS(s)==0,"reader failed");child_active=false;detail+="；子进程阻塞 read 返回："+message(m);notice=m.result==0?"实际阻塞 read 已返回 0（EOF）。":"实际阻塞 read 已返回数据；读者已回收。";}
    void start_reader(){ack=make_unique<Pipe>();pid_t parent=getpid(),p=fork();if(p<0)sysfail("fork");if(!p){try{child_setup(parent);data->w.reset();ack->r.reset();send(ack->w.get(),data->r.get());auto m=do_read(data->r.get(),16,false);send(ack->w.get(),m);_exit(0);}catch(...){_exit(111);}}
        child=make_unique<Child>(p);ack->w.reset();int fd=recv<int>(ack->r.get());child_active=true;bool confirmed=false;blocked=observe_block(p,fd,confirmed,seq);require(ready(ack->r.get(),0)==0,"reader returned unexpectedly");detail="子进程 PID "+n(p)+" 已发起 read 实验；尚无返回消息。";notice=confirmed?"/proc/syscall 与 S 状态共同确认：读者正在阻塞式 read。":"读者尚未返回；/proc/syscall 未能确认当前调用，阻塞证据不足（可继续验证唤醒结果）。";}
    void pipe_step(const string& a){if(a=="block_read"){start_reader();return;}if(a=="write"||a=="fill"){last_write=0;write_error=0;std::array<char,4096> buf;buf.fill('X');if(a=="write"){const char msg[]="HELLO";ssize_t r=write(data->w.get(),msg,5);last_write=r;write_error=r<0?errno:0;}else{require(capacity<=1048576,"pipe capacity exceeds teaching bound");for(int i=0;i<capacity/4096+4;++i){auto r=write(data->w.get(),buf.data(),buf.size());if(r<0){write_error=errno;break;}last_write+=r;}}
        detail="非阻塞 write："+n(last_write)+" 字节；errno="+n(write_error);notice=write_error==EAGAIN?"写入遇到 EAGAIN：当前没有足够空间。":"写入实际返回；下方显示当前未读字节数。";if(child_active&&last_write>0)collect_reader();}
        else if(a=="read"){if(pending()==0&&data->w.get()>=0){set_nonblock(data->r.get(),true);auto m=do_read(data->r.get(),16,false);set_nonblock(data->r.get(),false);last_read=result_object(m);detail="非阻塞探测："+message(m);notice="空管道仍有写端，非阻塞 read 返回 EAGAIN，不是 EOF。";}else{auto m=do_read(data->r.get(),16,false);last_read=result_object(m);detail="父进程 "+message(m);notice=m.result==0?"缓冲区已空且所有写端关闭，read 返回 EOF。":"实际读取数据，缓冲区占用下降。";}}
        else if(a=="drain"){long long total=0;std::array<char,4096> buf;while(pending()>0){auto r=read(data->r.get(),buf.data(),buf.size());if(r<0)sysfail("read drain");require(r>0,"unexpected EOF");total+=r;}detail="循环 read，共读取 "+n(total)+" 字节";notice="已读空当前缓冲区。";}
        else if(a=="close_writer"){data->w.reset();detail="close 最后一个实验写端";notice="已关闭最后写端；还需读完已有数据才能获得 EOF。";if(child_active)collect_reader();}
        else if(a=="finish"){data.reset();done=true;phase="finished";detail="关闭实验管道";notice="管道实验已结束。";}}
    // 综合应用：先建立三条管道（两条数据、一条输出捕获），再 fork。
    // 各子进程先 dup2、关闭其余端点，然后等待 exec 指令。
    void prepare_shell(){sample=make_unique<Sample>("hello linux\nworld\nhello os\n");sample->fd.reset();
        // Reserve a few real descriptors before allocation to prevent memorizing FD numbers.
        vector<unique_ptr<Fd>> padding;
        const char* test_pad=getenv("MINIOS_TEST_FD_PADDING");
        unsigned pad=test_pad?unsigned(std::clamp(atoi(test_pad),0,6)):std::random_device{}()%4;
        for(unsigned j=0;j<pad;++j){auto d=make_unique<Fd>(open("/dev/null",O_RDONLY|O_CLOEXEC));require(d->get()>=0,"open padding");padding.push_back(std::move(d));}
        // Independent, unused telemetry channel. Both ends belong to the controller.
        unsigned pos=std::random_device{}()%3;
        if(pos==0)aux=make_unique<Pipe>();
        p1=make_unique<Pipe>();
        if(pos==1)aux=make_unique<Pipe>();
        p2=make_unique<Pipe>();
        if(pos==2)aux=make_unique<Pipe>();
        aux_target=link_of(getpid(),aux->w.get());
        out=make_unique<Pipe>();padding.clear();for(int i=0;i<3;++i){gates[i]=make_unique<Pipe>();acks[i]=make_unique<Pipe>();}pid_t parent=getpid();
        for(int i=0;i<3;++i){pid_t p=fork();if(p<0)sysfail("fork shell");if(!p){try{child_setup(parent);if(i==0){Fd devnull(open("/dev/null",O_RDONLY|O_CLOEXEC));if(devnull.get()<0)sysfail("open /dev/null");duplicate(devnull.get(),STDIN_FILENO);}else duplicate(i==1?p1->r.get():p2->r.get(),STDIN_FILENO);duplicate(i==0?p1->w.get():i==1?p2->w.get():out->w.get(),STDOUT_FILENO);
            aux.reset();p1.reset();p2.reset();out.reset();for(int j=0;j<3;++j){gates[j]->w.reset();acks[j]->r.reset();if(j!=i){gates[j]->r.reset();acks[j]->w.reset();}}send(acks[i]->w.get(),'y');acks[i]->w.reset();wait_command(gates[i]->r.get());gates[i]->r.reset();if(i==0)execl("/bin/cat","cat",sample->path.c_str(),(char*)nullptr);else if(i==1)execl("/bin/grep","grep","hello",(char*)nullptr);else execl("/usr/bin/wc","wc","-l",(char*)nullptr);_exit(127);}catch(...){_exit(111);}}
            pipeline[i]=make_unique<Child>(p);}
        for(int i=0;i<3;++i){gates[i]->r.reset();acks[i]->w.reset();require(recv<char>(acks[i]->r.get())=='y',"shell setup ack");acks[i]->r.reset();}
        pipe_nodes={link_of(getpid(),p1->r.get()),link_of(getpid(),p2->r.get()),link_of(getpid(),out->r.get())};phase="prepared";detail="数据与输出管道 ×3，另有独立通道；fork ×3；子进程 dup2 后等待 exec 指令";notice="观察 stdin/stdout 的实际 /proc 链接。第三条管道只用于捕获 wc 输出。";}
    void collect_shell(){shell_output.clear();for(;;){require(ready(out->r.get(),2000)!=0,"pipeline output timeout");char buf[128];ssize_t r=read(out->r.get(),buf,sizeof(buf));if(r<0)sysfail("pipeline read");if(!r)break;shell_output.append(buf,size_t(r));require(shell_output.size()<1024,"unexpected shell output");}exit_codes.clear();for(auto& c:pipeline){int s=c->wait();int code=WIFEXITED(s)?WEXITSTATUS(s):-1;exit_codes.push_back(n(code));require(code==0,"pipeline command failed");}std::istringstream in(shell_output);int count=-1;string extra;require(bool(in>>count)&&count==2&&!(in>>extra),"wrong pipeline output");phase="finished";done=true;notice="三条真实命令均正常退出；wc 输出 2；所有子进程已回收。";detail+="；wc 输出="+shell_output+"；waitpid ×3 退出码均 0";}
    // Wait for known upstream commands to finish without reaping them yet.
    bool observe_exit(int i, bool wait_for_exit=false) {
        siginfo_t info{};int rc;
        do {rc=waitid(P_PID,static_cast<id_t>(pipeline[i]->pid),&info,
                      WEXITED|WNOWAIT|(wait_for_exit?0:WNOHANG));} while(rc<0&&errno==EINTR);
        if(rc<0)sysfail("waitid pipeline");
        if(info.si_pid==0)return false;
        require(info.si_code==CLD_EXITED&&info.si_status==0,"pipeline upstream failed");
        pipeline_exited[i]=true;
        if(i==0)cat_exited=true;
        return true;
    }

    // Fault creation deliberately knows the selected pipe; no case ID is passed
    // to the observer or to diagnose_pipe_writers below.
    void run_shell(bool faulty, bool blind) {
        leak=faulty;challenge=blind;
        const int keep=faulty?(blind?challenge_case():0):-1;
        p1->r.reset();p2->r.reset();out->w.reset();
        if(keep!=0)p1->w.reset();
        if(keep!=1)p2->w.reset();
        if(keep>=0)retained=keep==0?p1->w.get():p2->w.get();
        for(auto& g:gates){send(g->w.get(),'x');g->w.reset();}
        detail="释放三个子进程执行 cat | grep | wc";
        if(!faulty){collect_shell();return;}
        observe_exit(0,true);
        if(keep==1)observe_exit(1,true);
        const int rev=ready(out->r.get(),300);
        first_timeout=rev==0;
        require(first_timeout,"unexpected output readiness with retained writer");
        phase=blind?"challenge":"leak";
        if(blind){
            notice="输出等待超时。请根据进程状态、读写方向和管道对象选择应关闭的 PID / FD；错误选择只记录，不会关闭资源。";
            detail+="；poll 300ms 返回 0；故障位置暂不公开";
            refresh_diagnosis();
        }else{
            notice="输出管道 poll 超时；Shell 父进程仍持有第一条管道写端。请关闭它验证 EOF 因果关系。";
            detail+="；poll 300ms 返回 0；保留 FD "+n(retained)+" → "+pipe_nodes[0];
        }
    }

    // Enumerate the actual FD directory, not a hard-coded descriptor index.
    void scan_fds(pid_t pid) {
        DIR* raw=opendir((proc(pid)+"/fd").c_str());
        if(!raw){scan_notes.push_back(obj({{"pid",n(pid)},{"status",q(errno==EACCES||errno==EPERM?"denied":"unavailable")}}));return;}
        const int scan_fd=dirfd(raw);bool partial=false;
        vector<int> numbers;
        while(auto* item=readdir(raw)){
            char* end=nullptr;long fd=strtol(item->d_name,&end,10);
            if(end!=item->d_name&&*end==0&&fd>=0&&fd<=1048576&&!(pid==getpid()&&fd==scan_fd))numbers.push_back(int(fd));
        }
        closedir(raw);
        std::sort(numbers.begin(),numbers.end());
        for(int fd:numbers){
            auto o=observe_fd(pid,fd);
            if(!o.observed())partial=true;
            if(o.observed()&&(o.target==aux_target||std::find(pipe_nodes.begin(),pipe_nodes.end(),o.target)!=pipe_nodes.end()))
                challenge_fds.push_back(std::move(o));
        }
        scan_notes.push_back(obj({{"pid",n(pid)},{"status",q(partial?"partial":"observed")}}));
    }

    void refresh_diagnosis() {
        challenge_fds.clear();scan_notes.clear();scan_fds(getpid());
        vector<PipeReaderEvidence> readers;
        for(int i=0;i<3;++i){
            if(observe_exit(i)){scan_notes.push_back(obj({{"pid",n(pipeline[i]->pid)},{"status",q("exited")}}));continue;}
            pid_t pid=pipeline[i]->pid;
            scan_fds(pid);
            // All currently observed pipeline read endpoints are considered.
            for(const auto& f:challenge_fds){
                if(f.pid!=pid||f.access!="read")continue;
                string st;try{st=state_of(pid);}catch(...){st="unknown";}
                PipeReaderEvidence r{pid,f.fd,f.target,st,optional_file(proc(pid)+"/syscall"),false};
                std::istringstream in(r.syscall);long nr=-1;string arg;in>>nr>>arg;
                if(nr==SYS_read&&!arg.empty()&&!r.state.empty()&&r.state[0]=='S'){
                    try {r.confirmed=std::stoull(arg,nullptr,0)==static_cast<unsigned>(f.fd);}catch(...){}
                }
                readers.push_back(std::move(r));
            }
        }
        vector<std::pair<string,bool>> upstream={{pipe_nodes[0],pipeline_exited[0]},{pipe_nodes[1],pipeline_exited[1]}};
        candidates=diagnose_pipe_writers(getpid(),first_timeout,challenge_fds,readers,upstream);
        vector<string> rs,fs;
        for(const auto& r:readers)rs.push_back(r.json());
        for(const auto& f:challenge_fds)fs.push_back(obj({{"pid",n(f.pid)},{"fd",n(f.fd)},{"access",q(f.access)},{"target",q(f.target)}}));
        // Raw observation is deliberately public, but candidate answer is not.
        diagnostic_trace=obj({{"observed_step",n(seq)},{"observed_us",n(elapsed_us())},
            {"readers",arr(rs)},{"descriptors",arr(fs)},{"scan_status",arr(scan_notes)},
            {"upstream_exits",arr({b(pipeline_exited[0]),b(pipeline_exited[1])})},
            {"rule",q("输出超时 + 上游已退出 + 同一管道的控制进程写端与下游读端；syscall 不可读时仅为候选。")}});
    }

    string selection_action(const FdObservation& f) const {return "choose_"+n(f.pid)+"_"+n(f.fd);}
    void choose_repair(const string& a) {
        ++attempts;refresh_diagnosis();
        const auto candidate=std::find_if(candidates.begin(),candidates.end(),[&](const auto& c){return selection_action(c.writer)==a;});
        if(candidate==candidates.end()){
            challenge_feedback=candidates.empty()?"当前观测不足以确认候选。可结束实验或重新尝试，未关闭任何 FD。":"这项选择与证据规则不匹配；没有关闭任何 FD。请比较管道对象、读写方向和上游退出状态。";
            notice=challenge_feedback;detail="排错尝试 "+n(attempts)+"：未执行 close";return;
        }
        // Only the known controlled data-pipe handles may be closed, with a fresh
        // target check. No arbitrary PID or FD is ever passed to close().
        auto c=*candidate;Fd* handle=nullptr;
        for(Fd* f:{&p1->w,&p2->w})if(f->get()==c.writer.fd)handle=f;
        require(handle&&c.writer.pid==getpid()&&link_of(getpid(),handle->get())==c.writer.target,"candidate no longer matches controlled handle");
        challenge_feedback="证据匹配：PID "+n(c.writer.pid)+" FD "+n(c.writer.fd)+" → "+c.writer.target+
            (c.reader.confirmed?"；已观察下游阻塞 read。":"；下游读端存在，但系统调用采样未确认阻塞。");
        challenge_feedback+=" 关闭后用真实输出和 waitpid 验证因果关系。";
        detail=challenge_feedback;handle->reset();
        collect_shell();challenge_repaired=true;
        // Preserve the pre-repair observation and disclose the candidate only now.
        diagnostic_trace=obj({{"historical",b(true)},{"before_repair",diagnostic_trace},{"verified_candidate",c.json()}});
    }
    void shell_step(const string& a){
        if(a=="prepare")prepare_shell();
        else if(a=="run_normal")run_shell(false,false);
        else if(a=="run_leak")run_shell(true,false);
        else if(a=="run_challenge")run_shell(true,true);
        else if(a=="fix"){
            require(link_of(getpid(),retained)==pipe_nodes[0],"retained descriptor changed");
            p1->w.reset();detail="close Shell 父进程遗留写端 FD "+n(retained);collect_shell();
        }else if(a.rfind("choose_",0)==0)choose_repair(a);
    }
    // 限制每个状态可执行的操作，防止用户点击非法步骤而破坏资源关系。
    void available() {
        actions.clear();
        if (done) return;
        if (seq >= 80) { actions = {"finish_limit"}; return; }
        if (lesson == "process") {
            if (phase == "ready") actions = {"create"};
            else if (phase == "zombie") actions = {"reap"};
            else actions = {"work", "check_wait", "exit"};
        } else if (lesson == "fd") {
            if (phase == "ready") actions = {"create", "parent_read", "parent_read3", "rewind"};
            else {
                actions = {"parent_read", "parent_read3", "child_read", "child_read3", "rewind", "finish"};
                if (!independent) actions.insert(actions.begin()+4, "reopen");
            }
        } else if (lesson == "pipe") {
            if (child_active) actions = {"write", "close_writer"};
            else {
                if (data->w.get() >= 0) {
                    actions = {"write", "fill", "close_writer"};
                    if (pending() == 0) actions.push_back("block_read");
                }
                actions.push_back("read");
                if (pending() > 0) actions.push_back("drain");
                actions.push_back("finish");
            }
        } else if (phase == "ready") actions = {"prepare"};
        else if (phase == "prepared") actions = {"run_normal", "run_leak", "run_challenge"};
        else if (phase == "leak") actions = {"fix"};
        else if (phase == "challenge") {
            for (const auto& f : challenge_fds) actions.push_back(selection_action(f));
        }
    }
    // 记录真实 /proc 快照、结构化系统调用结果和可执行的后续操作。
    string snapshot(){available();processes.clear();groups.clear();facts="{}";evidence="{}";pid_t parent=getpid();
        if(lesson=="process"){processes.push_back(process_record(parent,"父进程",{}));if(child&&!child->reaped)processes.push_back(process_record(child->pid,"子进程",{}));facts=obj({{"child_pid",child?n(child->pid):"null"},{"reaped",b(child&&child->reaped)},{"exit_code",exit_code<0?"null":n(exit_code)},{"wait_status",wait_status<0?"null":n(wait_status)},{"wait_nonblock",wait_nonblock<0?"null":n(wait_nonblock)}});}
        else if(lesson=="fd"){vector<Slot> parent_slots;if(sample->fd.get()>=0)parent_slots={{sample->fd.get(),"OFD A 原 FD"},{duplicate_fd.get(),"OFD A dup"}};processes.push_back(process_record(parent,"父进程",parent_slots));if(child&&!child->reaped){vector<Slot> cs={{cfd,independent?"OFD B 独立 open":"OFD A 继承"}};if(!independent)cs.push_back({dup_original,"OFD A 继承 dup"});processes.push_back(process_record(child->pid,"子进程",cs));}facts=obj({{"sample",q("ABCDEFGHIJ")},{"relationship",q(independent?"independent":"shared")},{"last_read",last_read},{"file",q(sample->path)}});evidence=obj({{"ofd_basis",q("受控 open/dup/fork 操作与真实 fdinfo 偏移；不是直接读取内核 OFD 表。")}});}
        else if(lesson=="pipe"){if(data){vector<Slot> ps={{data->r.get(),"读端"}};if(data->w.get()>=0)ps.push_back({data->w.get(),"写端"});processes.push_back(process_record(parent,"控制进程",ps));if(child_active)processes.push_back(process_record(child->pid,"阻塞读者",{{data->r.get(),"读端"}}));facts=obj({{"capacity",n(capacity)},{"unread",n(pending())},{"writers",n(data->w.get()>=0?1:0)},{"pipe",q(pipe_target)},{"last_read",last_read},{"last_write",n(last_write)},{"write_errno",n(write_error)},{"reader_active",b(child_active)}});}else facts=obj({{"capacity",n(capacity)},{"unread","null"},{"writers",n(0)},{"pipe",q(pipe_target)},{"last_read",last_read},{"reader_active",b(false)}});const bool historical=!child_active||done;string block_sample=blocked;if(block_sample!="null")block_sample=block_sample.substr(0,block_sample.size()-1)+",\"historical\":"+b(historical)+"}";evidence=obj({{"blocking_observation",block_sample},{"blocking_observation_scope",q(historical?"historical":"current_step_sample")},{"blocking_observation_historical",b(historical)},{"buffer_source",q("F_GETPIPE_SZ / FIONREAD；当前同步点采样。")}});}
        else {vector<Slot> slots;if(p1&&p1->r.get()>=0)slots.push_back({p1->r.get(),"P1 读"});if(p1&&p1->w.get()>=0)slots.push_back({p1->w.get(),"P1 写"});if(p2&&p2->r.get()>=0)slots.push_back({p2->r.get(),"P2 读"});if(p2&&p2->w.get()>=0)slots.push_back({p2->w.get(),"P2 写"});if(out&&out->r.get()>=0)slots.push_back({out->r.get(),"结果读端"});if(out&&out->w.get()>=0)slots.push_back({out->w.get(),"结果写端"});processes.push_back(process_record(parent,"Shell 控制进程",slots));for(int i=0;i<3;++i)if(pipeline[i]&&!pipeline[i]->reaped){
            const pid_t pid=pipeline[i]->pid;const string role=std::array<string,3>{"cat","grep","wc"}[i];
            processes.push_back(process_record(pid,role,{{0,"stdin"},{1,"stdout"}}));
        }for(auto& p:pipe_nodes)groups.push_back(q(p));facts=obj({{"pipes",arr(groups)},{"retained_fd",phase=="leak"?n(retained):"null"},{"poll_timeout",b(first_timeout)},{"output",q(shell_output)},{"exit_codes",arr(exit_codes)},{"command",q("cat sample.txt | grep hello | wc -l")}});evidence=obj({{"leak_repaired",b(leak&&phase=="finished")},{"cat_exit_observed",b(cat_exited)},{"challenge",b(challenge)},{"challenge_repaired",b(challenge_repaired)},{"attempts",n(attempts)},{"feedback",q(challenge_feedback)},{"diagnostic_trace",diagnostic_trace},{"setup",q("pipe2 在 fork 前；dup2 在 exec 前；控制管道只用于同步。")}});}
        vector<string> act;for(auto& a:actions)act.push_back(q(a));utsname u{};uname(&u);return obj({{"schema",n(1)},{"live_engine",q("2.0.0")},{"lesson",q(lesson)},{"step",n(seq)},{"phase",q(phase)},{"operation",q(operation)},{"detail",q(detail)},{"notice",q(notice)},{"observed_us",n(elapsed_us())},{"snapshot_kind",q(done?"final_historical":"synchronized_sample")},{"remaining_steps",n(std::max(0,80-seq))},{"kernel",q(u.release)},{"engine_pid",n(parent)},{"actions",arr(act)},{"processes",arr(processes)},{"facts",facts},{"evidence",evidence},{"done",b(done)}});
    }
    void step(const string& a){available();require(std::find(actions.begin(),actions.end(),a)!=actions.end(),"action unavailable");++seq;operation=a;detail.clear();if(a=="finish_limit"){done=true;phase="step_limit";notice="达到操作上限，安全结束；资源将在引擎退出时释放。";detail="正常结束路径，不再接受普通操作";return;}if(lesson=="process")process_step(a);else if(lesson=="fd")fd_step(a);else if(lesson=="pipe")pipe_step(a);else shell_step(a);}
};
int main(int argc, char** argv) {
    try {
        signal(SIGPIPE, SIG_IGN);
        if (argc != 2) return 2;
        Lab lab(argv[1]);
        std::cout << lab.snapshot() << std::endl;
        string a;
        while (!lab.done) {
            // The Python supervisor owns the idle deadline, including resume.
            if (!getenv("MINIOS_MANAGED") && !ready(STDIN_FILENO, 180000)) break;
            if (!std::getline(std::cin, a) || a == "stop") break;
            lab.step(a);
            std::cout << lab.snapshot() << std::endl;
        }
        return 0;
    } catch (const std::exception& e) {
        std::cerr << e.what() << std::endl;
        return 2;
    }
}
