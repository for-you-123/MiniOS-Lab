// Bounded mechanism probes. No user-provided executable, path or PID.
#include <atomic>
#include <cerrno>
#include <condition_variable>
#include <cstring>
#include <iostream>
#include <mutex>
#include <pthread.h>
#include <signal.h>
#include <stdexcept>
#include <string>
#include <thread>
#include <unistd.h>
static void ck(bool b,const char* s){if(!b)throw std::runtime_error(s);}
static volatile sig_atomic_t seen=0,mask_seen=0;
static void handler(int n){sigset_t m; if(sigprocmask(SIG_SETMASK,nullptr,&m)==0)mask_seen=sigismember(&m,SIGUSR2);seen=n;}
int main(int argc,char**argv){try{
 ck(argc==2,"mode");std::string mode=argv[1];
 if(mode=="signal-pending"){
  sigset_t set,old,pending;
  sigemptyset(&set);sigaddset(&set,SIGUSR1);
  ck(pthread_sigmask(SIG_BLOCK,&set,&old)==0,"block SIGUSR1");
  ck(kill(getpid(),SIGUSR1)==0,"signal self");
  ck(sigpending(&pending)==0&&sigismember(&pending,SIGUSR1)==1,"pending");
  timespec timeout{1,0};
  ck(sigtimedwait(&set,nullptr,&timeout)==SIGUSR1,"receive SIGUSR1");
  ck(sigpending(&pending)==0&&sigismember(&pending,SIGUSR1)==0,"pending cleared");
  ck(pthread_sigmask(SIG_SETMASK,&old,nullptr)==0,"restore signal mask");
  std::cout<<"pending_before=1\nreceived=SIGUSR1\npending_after=0\n";
 }else if(mode=="handler"){
  auto old=signal(SIGUSR1,handler);ck(old!=SIG_ERR,"signal handler");
  ck(raise(SIGUSR1)==0,"raise SIGUSR1");
  ck(signal(SIGUSR1,old)!=SIG_ERR,"restore handler");
  std::cout<<"handler_observed="<<(seen==SIGUSR1)<<"\nrestored=1\n";
 }else if(mode=="alarm"){
  sigset_t set,old;sigemptyset(&set);sigaddset(&set,SIGALRM);
  ck(pthread_sigmask(SIG_BLOCK,&set,&old)==0,"block SIGALRM");alarm(1);
  timespec timeout{3,0};int received=sigtimedwait(&set,nullptr,&timeout);alarm(0);
  ck(received==SIGALRM,"receive SIGALRM");
  ck(pthread_sigmask(SIG_SETMASK,&old,nullptr)==0,"restore mask");
  std::cout<<"received=SIGALRM\n";
 }else if(mode=="sigaction"){
  struct sigaction a{},old{};a.sa_handler=handler;sigemptyset(&a.sa_mask);sigaddset(&a.sa_mask,SIGUSR2);a.sa_flags=SA_RESTART;
  ck(sigaction(SIGUSR1,&a,&old)==0,"sigaction");ck(raise(SIGUSR1)==0,"raise");ck(sigaction(SIGUSR1,&old,nullptr)==0,"restore");
  std::cout<<"handler="<<(seen==SIGUSR1)<<"; extra_mask="<<(mask_seen==1)<<"; restored=1\n";
 }else if(mode=="rwlock"){
  pthread_rwlock_t lock;ck(pthread_rwlock_init(&lock,nullptr)==0,"init");ck(pthread_rwlock_rdlock(&lock)==0,"reader1");int reader2=-1,writer=-1;
  std::thread a([&]{reader2=pthread_rwlock_tryrdlock(&lock);if(reader2==0)pthread_rwlock_unlock(&lock);});a.join();
  std::thread b([&]{writer=pthread_rwlock_trywrlock(&lock);if(writer==0)pthread_rwlock_unlock(&lock);});b.join();
  ck(pthread_rwlock_unlock(&lock)==0,"unlock reader");int after=pthread_rwlock_trywrlock(&lock);if(after==0)pthread_rwlock_unlock(&lock);ck(pthread_rwlock_destroy(&lock)==0,"destroy");
  std::cout<<"second_reader="<<(reader2==0)<<"; writer_busy="<<(writer==EBUSY)<<"; writer_after="<<(after==0)<<"\n";
 }else if(mode=="mutex"){
  std::mutex m;int n=0;auto f=[&]{for(int i=0;i<10000;++i){std::lock_guard<std::mutex> g(m);++n;}};std::thread a(f),b(f);a.join();b.join();std::cout<<"counter="<<n<<"; expected=20000\n";
 }else if(mode=="condition"){
  // Single-slot bounded buffer. All state transitions and trace writes hold m.
  std::mutex m;
  std::condition_variable cv;
  int slot = 0, produced = 0, consumed = 0, total = 0;
  bool full = false, ordered = true;
  std::string trace;
  std::thread consumer([&] {
      for(int expected=1; expected<=3; ++expected) {
          std::unique_lock<std::mutex> lock(m);
          cv.wait(lock, [&] { return full; });
          ordered = ordered && slot == expected;
          total += slot;
          ++consumed;
          trace += "take " + std::to_string(slot) + " [0]  ";
          full = false;
          lock.unlock();
          cv.notify_one();
      }
  });
  for(int value=1; value<=3; ++value) {
      std::unique_lock<std::mutex> lock(m);
      cv.wait(lock, [&] { return !full; });
      slot = value;
      ++produced;
      full = true;
      trace += "put " + std::to_string(slot) + " [1]  ";
      lock.unlock();
      cv.notify_one();
  }
  consumer.join();
  std::cout << trace << "\nproduced=" << produced << "; consumed=" << consumed
            << "; sum=" << total << "; empty=" << !full << "\n"
            << "predicate=" << (produced == 3) << "; observed=" << (ordered && consumed == 3)
            << "; joined=" << !consumer.joinable() << "\n";
 }else if(mode=="thread-stack"){
  pthread_attr_t attr;ck(pthread_attr_init(&attr)==0,"attr init");size_t before=0,after=0;ck(pthread_attr_getstacksize(&attr,&before)==0,"get");ck(pthread_attr_setstacksize(&attr,1024*1024)==0,"set");ck(pthread_attr_getstacksize(&attr,&after)==0,"get");ck(pthread_attr_destroy(&attr)==0,"destroy");std::cout<<"default_attribute="<<before<<"; requested_attribute="<<after<<"\n";
 }else throw std::runtime_error("unknown mode");return 0;
 }catch(const std::exception&e){std::cerr<<e.what()<<'\n';return 1;}}
