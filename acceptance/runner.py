"""Start a private instance of the real launcher. Only manage processes we created."""
import contextlib, json, os, platform, re, shutil, signal, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]

def logjson(path, data):
    Path(path).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')

@contextlib.contextmanager
def service(log):
    path=Path(log)
    path.parent.mkdir(parents=True,exist_ok=True)
    if os.getenv('LAB_URL'):
        url=os.environ['LAB_URL'].rstrip('/')+'/'
        assert re.fullmatch(r'http://(?:localhost|127\.0\.0\.1):\d+/',url)
        yield url
        return
    if platform.system()!='Linux': raise RuntimeError('Set LAB_URL to a fresh local session or run via WSL2')
    with tempfile.TemporaryDirectory() as tmp:
        env=dict(os.environ,MINIOS_LAB_STATE=tmp+'/progress',TMPDIR=tmp,PORT='0')
        for key in ('MINIOS_TEST_CHALLENGE_PIPE','MINIOS_TEST_FD_PADDING'): env.pop(key,None)
        t=time.monotonic()
        with path.open('w',encoding='utf8') as f:
            proc=subprocess.Popen(['bash','start.sh'],cwd=ROOT,stdout=f,stderr=subprocess.STDOUT,env=env,start_new_session=True)
            work=None
            try:
                while time.monotonic()-t<100 and proc.poll() is None:
                    m=re.search(r'http://localhost:\d+/',path.read_text(encoding='utf8'))
                    if m: break
                    time.sleep(.08)
                else: raise RuntimeError(path.read_text())
                work=Path('/proc',str(proc.pid),'cwd').resolve()
                print('service',m[0],work,'ready',round(time.monotonic()-t,3),flush=True)
                print('work =',work,'ready_s =',round(time.monotonic()-t,3),file=f,flush=True)
                assert work.name.startswith('minios-full.')
                yield m[0]
            finally:
                if proc.poll() is None:
                    os.killpg(proc.pid, signal.SIGINT)
                    proc.wait(timeout=20)
                remaining=[x.name for x in Path(tmp).glob('minios-*')]
                print('SIGINT exit =',proc.returncode,'work_removed =',not work or not work.exists(),'remaining =',remaining,file=f)
                assert not proc.returncode and not remaining and (not work or not work.exists())

@contextlib.contextmanager
def browser():
    with sync_playwright() as pw:
        opts={'headless':os.getenv('SHOW_BROWSER')!='1'}
        if os.getenv('BROWSER_EXE'):opts['executable_path']=os.environ['BROWSER_EXE']
        elif os.getenv('BROWSER_CHANNEL'):opts['channel']=os.environ['BROWSER_CHANNEL']
        elif platform.system()=='Windows':opts['channel']='msedge'
        b=pw.chromium.launch(**opts)
        try:yield b
        finally:b.close()
