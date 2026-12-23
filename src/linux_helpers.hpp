#pragma once
// Shared Linux experiment helpers.
#include <algorithm>
#include <cerrno>
#include <chrono>
#include <csignal>
#include <cstring>
#include <cstdlib>
#include <initializer_list>
#include <utility>
#include <fcntl.h>
#include <dirent.h>
#include <optional>
#include <fstream>
#include <iostream>
#include <poll.h>
#include <sstream>
#include <stdexcept>
#include <string>
#include <sys/prctl.h>
#include <sys/utsname.h>
#include <sys/wait.h>
#include <unistd.h>
#include <vector>
#include <thread>
using std::string; using std::vector;
using Clock = std::chrono::steady_clock;
static const auto epoch = Clock::now();
static inline string q(const string& s) {
    string out="\""; const char* hex="0123456789abcdef";
    for(unsigned char c:s) { if(c=='"'||c=='\\'){out+='\\';out+=char(c);} else if(c<32){out+="\\u00";out+=hex[c>>4];out+=hex[c&15];} else out+=char(c); }
    return out+'"';
}
static inline long long elapsed_us(){return std::chrono::duration_cast<std::chrono::microseconds>(Clock::now()-epoch).count();}
static inline string n(long long x){return std::to_string(x);}
static inline string b(bool x){return x?"true":"false";}
static inline string obj(std::initializer_list<std::pair<string,string>> fields){string s="{";bool first=true;for(const auto& f:fields){if(!first)s+=',';first=false;s+=q(f.first)+":"+f.second;}return s+"}";}
static inline string arr(const vector<string>& xs){string s="[";for(size_t i=0;i<xs.size();++i){if(i)s+=',';s+=xs[i];}return s+"]";}
static inline void fail(const string& msg){throw std::runtime_error(msg);}
static inline void sysfail(const string& what){int e=errno;fail(what+": "+std::strerror(e)+" (errno="+n(e)+")");}
static inline void require(bool yes,const string& what){if(!yes)fail(what);}
// 所有控制通道均有超时；描述符和子进程由 RAII 清理。
struct Fd {
    int v=-1; explicit Fd(int f=-1):v(f){} ~Fd(){reset();}
    Fd(const Fd&)=delete; Fd& operator=(const Fd&)=delete;
    void reset(){if(v>=0){::close(v);v=-1;}}
    int get()const{return v;}
};
struct Pipe { Fd r,w; Pipe(){int f[2];if(pipe2(f,O_CLOEXEC)<0)sysfail("pipe2");r.v=f[0];w.v=f[1];} };
static inline int ready(int fd,int timeout,short events=POLLIN){
    pollfd p{fd,events,0};int rc;do{rc=poll(&p,1,timeout);}while(rc<0&&errno==EINTR);
    if(rc<0)sysfail("poll");
    if(rc==0)return 0;
    if(p.revents&POLLNVAL)fail("poll: invalid fd");
    return p.revents;
}
static inline void send_all(int fd,const void* data,size_t size){
    auto p=static_cast<const char*>(data);while(size){ssize_t r=write(fd,p,size);if(r<0&&errno==EINTR)continue;if(r<0)sysfail("write");require(r>0,"write returned zero");p+=r;size-=size_t(r);}
}
static inline void recv_all(int fd,void* data,size_t size){
    auto p=static_cast<char*>(data);while(size){require(ready(fd,2000)!=0,"control/read timeout");ssize_t r=read(fd,p,size);if(r<0&&errno==EINTR)continue;if(r<0)sysfail("read");require(r>0,"unexpected EOF");p+=r;size-=size_t(r);}
}
template<class T> static inline void send(int fd,const T& value){send_all(fd,&value,sizeof(value));}
template<class T> static T recv(int fd){T value{};recv_all(fd,&value,sizeof(value));return value;}
static inline void child_setup(pid_t expected_parent){if(prctl(PR_SET_PDEATHSIG,SIGKILL)<0)sysfail("prctl");if(getppid()!=expected_parent)_exit(112);}
struct Child {
    pid_t pid; bool reaped=false; explicit Child(pid_t p):pid(p){}
    ~Child(){if(!reaped){kill(pid,SIGKILL);int s;while(waitpid(pid,&s,0)<0&&errno==EINTR){}}}
    int wait(){int s=0;pid_t r;do{r=waitpid(pid,&s,0);}while(r<0&&errno==EINTR);if(r!=pid)sysfail("waitpid");reaped=true;return s;}
};
static inline string proc(pid_t pid){return "/proc/"+n(pid);}
static inline string field(const string& path,const string& key){std::ifstream f(path);if(!f)fail("cannot open "+path);string l;while(std::getline(f,l)){if(l.rfind(key+":",0)==0){auto p=l.find_first_not_of(" \t",key.size()+1);return p==string::npos?"":l.substr(p);}}fail("missing "+key+" in "+path);return "";}
static inline string link_of(pid_t pid,int fd){char buf[4096];string path=proc(pid)+"/fd/"+n(fd);ssize_t r=readlink(path.c_str(),buf,sizeof(buf));if(r<0){if(errno==ENOENT)return "";sysfail("readlink "+path);}require(r<static_cast<ssize_t>(sizeof(buf)),"FD link truncated");return string(buf,size_t(r));}
static inline long long offset_of(int fd){auto x=lseek(fd,0,SEEK_CUR);if(x<0)sysfail("lseek");return x;}
struct Slot { int fd; string label; };

// A failed observation is not proof of closure. Preserve the uncertainty.
struct FdObservation {
    pid_t pid; int fd; string status="unavailable", target, flags, access, inode;
    long long offset=0;
    bool observed() const { return status=="observed"; }
    string json(const string& label) const {
        if (!observed()) return obj({{"fd",n(fd)},{"label",q(label)},
            {"present",status=="closed"?"false":"null"},{"observation",q(status)}});
        return obj({{"fd",n(fd)},{"label",q(label)},{"present","true"},
            {"observation",q(status)},{"target",q(target)},{"offset",n(offset)},
            {"flags",q(flags)},{"access",q(access)},{"inode",q(inode)}});
    }
};

static inline string read_link_sample(const string& path, int& error) {
    char buf[4096];
    ssize_t r=readlink(path.c_str(),buf,sizeof(buf));
    if(r<0){error=errno;return "";}
    if(r==static_cast<ssize_t>(sizeof(buf))){error=EOVERFLOW;return "";}
    error=0; return string(buf,size_t(r));
}
static inline FdObservation observe_fd(pid_t pid,int fd) {
    FdObservation o{};o.pid=pid;o.fd=fd;
    const string base=proc(pid), link=base+"/fd/"+n(fd), info=base+"/fdinfo/"+n(fd);
    int error=0;
    o.target=read_link_sample(link,error);
    if(error){
        if(error==EACCES||error==EPERM)o.status="denied";
        else if(error==ENOENT){
            try { const auto st=field(base+"/status","State");
                o.status=(!st.empty()&&st[0]=='Z')?"exited":"closed";
            } catch(...) {o.status="unavailable";}
        }
        return o;
    }
    try {
        o.offset=std::stoll(field(info,"pos"));o.flags=field(info,"flags");
        o.inode=field(info,"ino");
        int mode=std::stoi(o.flags,nullptr,8)&O_ACCMODE;
        o.access=mode==O_RDONLY?"read":mode==O_WRONLY?"write":"read/write";
        // Verify the target did not disappear or change during the fdinfo sample.
        const auto second=read_link_sample(link,error);
        if(!error&&second==o.target)o.status="observed";
        else if(error==EACCES||error==EPERM)o.status="denied";
    } catch(...) {o.status="unavailable";}
    return o;
}
static inline string fd_record(pid_t pid,const Slot& slot){return observe_fd(pid,slot.fd).json(slot.label);}

static inline string process_record(pid_t pid,const string& role,const vector<Slot>& slots){
    string path=proc(pid)+"/status",name,st;long long pp=-1;
    vector<string> fds;string quality="sampled";
    try {name=field(path,"Name");pp=std::stoll(field(path,"PPid"));st=field(path,"State");}
    catch(...) {return obj({{"pid",n(pid)},{"role",q(role)},{"comm",q("")},{"ppid","null"},{"state",q("unknown")},{"fds","[]"},{"fd_observation",q("unavailable")}});}
    if(!st.empty()&&st[0]=='Z')quality="exited_not_applicable";
    else {
        for(const auto& slot:slots){auto o=observe_fd(pid,slot.fd);if(!o.observed()&&o.status!="closed")quality="partial";fds.push_back(o.json(slot.label));}
        try {
            const auto after=field(path,"State");
            if(!after.empty()&&after[0]=='Z'){st=after;fds.clear();quality="exited_not_applicable";}
        }catch(...){quality="partial";}
    }
    return obj({{"pid",n(pid)},{"role",q(role)},{"comm",q(name)},{"ppid",n(pp)},
        {"state",q(st)},{"fds",arr(fds)},{"fd_observation",q(quality)}});
}
