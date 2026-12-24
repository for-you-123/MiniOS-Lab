#!/usr/bin/env python3
"""Small bounded Linux observations. Run only the named, built-in exercises.
No input paths/PIDs/commands, no third-party network, no C language tutorial.
"""
import ctypes as C
import errno
import os
import signal
import socket
import stat
import struct
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path


def fd_io():
    fd = os.open('sample.txt', os.O_RDWR)
    other = os.open('sample.txt', os.O_RDONLY)
    alias = os.dup(fd)
    try:
        data = os.read(alias, 2)
        print(f'read={data.decode()}; shared={os.lseek(fd,0,os.SEEK_CUR)}; independent={os.lseek(other,0,os.SEEK_CUR)}')
    finally:
        for f in (fd, other, alias): os.close(f)


def fd_types():
    r,w=os.pipe()
    f=os.open('sample.txt',os.O_RDONLY)
    try:
        print('regular_seek='+str(os.lseek(f,1,os.SEEK_SET)))
        try: os.lseek(r,0,os.SEEK_SET)
        except OSError as e: print('pipe_seek='+errno.errorcode[e.errno])
        print('device_is_char='+str(int(stat.S_ISCHR(os.stat('/dev/null').st_mode))))
    finally:
        for x in (r,w,f): os.close(x)


def zombie():
    child=os.fork()
    if child==0: os._exit(7)
    try:
        info=os.waitid(os.P_PID,child,os.WEXITED|os.WNOWAIT)
        state=next(x for x in Path(f'/proc/{child}/status').read_text().splitlines() if x.startswith('State:'))
        print(f'child={child}; state={state.split()[1]}; exit_status={info.si_status}')
    finally:
        _,status=os.waitpid(child,0)
    print(f'reaped={int(os.WIFEXITED(status))}; code={os.WEXITSTATUS(status)}')


def fork_exec():
    r,w=os.pipe();child=os.fork()
    if child==0:
        try:
            os.close(r);os.dup2(w,1);os.close(w)
            os.execl('/bin/sh','sh','-c','printf "%s\\n" "$$"')
        finally: os._exit(127)
    os.close(w)
    try:
        with os.fdopen(r,'rb') as f: observed=int(f.read().strip())
    finally:
        _,status=os.waitpid(child,0)
    print(f'fork_pid={child}; exec_pid={observed}; same_pid={int(child==observed)}; exit={os.WEXITSTATUS(status)}')


def redirect():
    with open('out.txt','wb') as f:
        p=subprocess.run(['/bin/echo','hello'],stdout=f,check=True,timeout=2)
    print(f'child_exit={p.returncode}; file={Path("out.txt").read_text().strip()}')


def pipe_eof():
    r,w=os.pipe(); os.set_blocking(r,False)
    try:
        try: os.read(r,5)
        except OSError as e: print('empty_open='+errno.errorcode[e.errno])
        os.write(w,b'HELLO');print('data='+os.read(r,5).decode());os.close(w);w=-1
        print('last_writer_closed_read='+str(len(os.read(r,5))))
    finally:
        os.close(r)
        if w>=0: os.close(w)


def ipc(kind):
    lib=C.CDLL(None,use_errno=True)
    def check(v):
        if v==-1: raise OSError(C.get_errno(),os.strerror(C.get_errno()))
        return v
    # Linux IPC_PRIVATE = 0; IPC_CREAT = 01000; IPC_RMID = 0.
    if kind=='shm':
        lib.shmat.restype=C.c_void_p
        ident=check(lib.shmget(0,C.sizeof(C.c_int),0o1600))
        addr=None
        try:
            addr=lib.shmat(ident,None,0)
            if addr==C.c_void_p(-1).value: addr=None;check(-1)
            # Mark immediately for removal once attachments are gone.
            check(lib.shmctl(ident,0,None));ident=-1
            value=C.c_int.from_address(addr);value.value=3
            p=os.fork()
            if p==0: value.value=9;os._exit(0)
            os.waitpid(p,0)
            print('shared_value='+str(value.value))
        finally:
            if addr is not None: check(lib.shmdt(C.c_void_p(addr)))
            if ident>=0: check(lib.shmctl(ident,0,None))
        print('cleanup=1')
    elif kind=='sem':
        class Op(C.Structure): _fields_=[('num',C.c_ushort),('op',C.c_short),('flags',C.c_short)]
        ident=check(lib.semget(0,1,0o1600))
        try:
            check(lib.semctl(ident,0,16,C.c_int(1))) # SETVAL
            a=check(lib.semctl(ident,0,12)) # GETVAL
            check(lib.semop(ident,C.byref(Op(0,-1,0o4000)),1));b=check(lib.semctl(ident,0,12))
            check(lib.semop(ident,C.byref(Op(0,1,0o4000)),1));c=check(lib.semctl(ident,0,12))
            print(f'count={a}->{b}->{c}')
        finally: check(lib.semctl(ident,0,0))
        print('cleanup=1')
    else:
        class Msg(C.Structure): _fields_=[('typ',C.c_long),('data',C.c_char*8)]
        lib.msgrcv.restype=C.c_ssize_t
        ident=check(lib.msgget(0,0o1600))
        try:
            for t,s in [(1,b'FIRST'),(2,b'SECOND')]: check(lib.msgsnd(ident,C.byref(Msg(t,s)),8,0o4000))
            result=Msg();check(lib.msgrcv(ident,C.byref(result),8,C.c_long(2),0o4000))
            print(f'type={result.typ}; message={result.data.decode()}')
        finally: check(lib.msgctl(ident,0,None))
        print('cleanup=1')


def threads():
    result=[];ready=threading.Event();release=threading.Event()
    def worker():
        result.extend([os.getpid(),threading.get_native_id()]);ready.set();release.wait(2)
    t=threading.Thread(target=worker);t.start()
    try:
        if not ready.wait(2): raise RuntimeError('worker not ready')
        print('thread      PID      TID')
        print(f'main   {os.getpid():8d} {threading.get_native_id():8d}')
        print(f'worker {result[0]:8d} {result[1]:8d}')
        print(f'same_pid={int(result[0]==os.getpid())}; different_tid={int(result[1]!=threading.get_native_id())}; task_seen={int(Path(f"/proc/self/task/{result[1]}").exists())}')
    finally: release.set();t.join(2)
    print('joined='+str(int(not t.is_alive())))


def lock():
    guard=threading.Lock();value=[0]
    def worker():
        for _ in range(10000):
            with guard: value[0]+=1
    ts=[threading.Thread(target=worker) for _ in range(2)]
    for t in ts:t.start()
    for t in ts:t.join()
    print(f'counter={value[0]}; expected=20000')


def cond():
    cv=threading.Condition(); ready=threading.Event();state={'predicate':False,'observed':False}
    def consumer():
        with cv:
            ready.set();state['observed']=cv.wait_for(lambda:state['predicate'],timeout=2)
    t=threading.Thread(target=consumer);t.start()
    if not ready.wait(2): raise RuntimeError('consumer not ready')
    with cv: state['predicate']=True;cv.notify()
    t.join(2);print(f'predicate={int(state["predicate"])}; observed={int(state["observed"])}; joined={int(not t.is_alive())}')


def thread_mask():
    result=[];before=signal.pthread_sigmask(signal.SIG_BLOCK,set())
    def worker():
        old=signal.pthread_sigmask(signal.SIG_BLOCK,{signal.SIGUSR1})
        try: result.append(signal.SIGUSR1 in signal.pthread_sigmask(signal.SIG_BLOCK,set()))
        finally: signal.pthread_sigmask(signal.SIG_SETMASK,old)
    t=threading.Thread(target=worker);t.start();t.join()
    print(f'worker_blocked={int(result[0])}; main_unchanged={int(before==signal.pthread_sigmask(signal.SIG_BLOCK,set()))}')


def network(mode):
    if mode=='tcp':
        with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as listener,socket.socket(socket.AF_INET,socket.SOCK_STREAM) as client:
            listener.settimeout(2);client.settimeout(2);listener.bind(('127.0.0.1',0));listener.listen(1);client.connect(listener.getsockname())
            conn,_=listener.accept()
            with conn:
                conn.settimeout(2);client.sendall(b'HELLO');client.shutdown(socket.SHUT_WR);data=b''
                while True:
                    b=conn.recv(16)
                    if not b: break
                    data+=b
                print(f'listen_fd={listener.fileno()}; connected_fd={conn.fileno()}')
                print(f'distinct_fd={int(listener.fileno()!=conn.fileno())}; tcp={data.decode()}; eof={len(b)}')
    else:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as r,socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as w:
            r.settimeout(2);r.bind(('127.0.0.1',0));w.sendto(b'PING',r.getsockname());data,_=r.recvfrom(16);print(f'udp={data.decode()}; bytes={len(data)}')


def byteorder(): print('network_hex='+struct.pack('!H',0x1234).hex()+'; host_order='+sys.byteorder)


NATIVE_SOURCE=Path(__file__).resolve().with_name('native_probe.cpp')
def native(mode):
    # Manual invocation compiles a fixed, bundled source in this private directory.
    # The web runner can supply its freshly compiled, fixed native executable.
    exe=os.environ.get('MINIOS_STUDENT_NATIVE')
    if not exe:
        exe=str(Path('native-probe').resolve())
        subprocess.run(['g++','-std=c++17','-pthread',str(NATIVE_SOURCE),'-o',exe],check=True,timeout=12)
    subprocess.run([exe,mode],check=True,timeout=4)


MODES={'fd-io':fd_io,'fd-types':fd_types,'zombie':zombie,'fork-exec':fork_exec,'redirect':redirect,'pipe-eof':pipe_eof,'signal-pending':lambda:native('signal-pending'),'handler':lambda:native('handler'),'alarm':lambda:native('alarm'),'shm':lambda:ipc('shm'),'sem':lambda:ipc('sem'),'msg':lambda:ipc('msg'),'threads':threads,'lock':lambda:native('mutex'),'condition':lambda:native('condition'),'thread-mask':thread_mask,'tcp':lambda:network('tcp'),'udp':lambda:network('udp'),'byteorder':byteorder,'stack':lambda:native('thread-stack'),'rwlock':lambda:native('rwlock'),'sigaction':lambda:native('sigaction')}
if __name__=='__main__':
    if len(sys.argv)!=2 or sys.argv[1] not in MODES: sys.exit('请选择内置实验: '+', '.join(MODES))
    with tempfile.TemporaryDirectory(prefix='minios-student-probe-') as directory:
        os.chdir(directory);Path('sample.txt').write_text('ABCDE',encoding='ascii');MODES[sys.argv[1]]()
