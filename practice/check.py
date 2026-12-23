"""Compile and run your own trusted exercise only. No web service or persistent build files."""
import argparse
from pathlib import Path
import re
import subprocess
import sys
import tempfile

def run(name, source, dest):
    binary = dest / name
    subprocess.run(['gcc','-std=c11','-Wall','-Wextra','-Werror','-O0',
                    str(source/(name+'.c')),'-o',str(binary)],check=True,timeout=20)
    cases = ['0','7','42','255'] if name=='process' else [
        '', 'accepted\n', 'ok\nretry\n', 'A'*80+'\npartial']
    for arg in cases:
        p=subprocess.run([str(binary),arg],capture_output=True,text=True,timeout=6)
        print(name,repr(arg),p.stderr.strip(),p.stdout.strip(),flush=True)
        if p.returncode:
            sys.exit(f'未通过。程序退出码 {p.returncode}，请检查进程状态和关闭顺序。')
        if name=='process':
            m=re.fullmatch(r'child=([1-9]\d*) reaped=\1 result=(\d+)\n',p.stdout)
            if not m or int(m[2])!=int(arg):
                sys.exit('未通过。核对回收的 PID 和正常退出时报告的退出码。')
        else:
            m=re.fullmatch(r'reader=([1-9]\d*) lines=(\d+)\n',p.stdout)
            trace=re.search(r'reader=(\d+)\n',p.stderr)
            if not m or not trace or m[1]!=trace[1] or int(m[2])!=arg.count('\n'):
                sys.exit('未通过。核对读者 PID 和换行符数量。')
    print(name, '4/4 PASS')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('lesson',choices=('process','pipeline','both'))
    parser.add_argument('--reference',action='store_true')
    args=parser.parse_args()
    source=Path(__file__).resolve().parent
    if args.reference: source=source/'reference'
    try:
        with tempfile.TemporaryDirectory(prefix='campus-judge-') as tmp:
            for name in (('process','pipeline') if args.lesson=='both' else (args.lesson,)):
                run(name,source,Path(tmp))
    except subprocess.TimeoutExpired:
        sys.exit('运行超时。检查是否仍有未关闭的管道端点。')
