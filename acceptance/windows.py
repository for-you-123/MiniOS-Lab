"""Run from Windows, not from WSL. Leaves an audit trail on each invocation."""
import os,platform,subprocess as sp,sys,shutil,time,json,re,importlib.metadata
from pathlib import Path
from report_schema import SIZES, valid_report
from datetime import datetime
AUTO=os.getenv('MINIOS_CHECK_AUTO')=='1'
ROOT=Path(__file__).resolve().parents[1]
if os.name!='nt':raise SystemExit('Windows host required')
DEST=ROOT/('Windows-results-'+datetime.now().strftime('%Y%m%d-%H%M%S'))
DEST.mkdir()
def emit(text):
    print(text,flush=True)
    with (DEST/'host.txt').open('a',encoding='utf8') as f:print(text,file=f)
def decode(raw):
    return raw.decode('utf-16le' if b'\x00' in raw[:200] else 'utf8','replace').strip()
def wsl(*args):
    return ['wsl.exe','--cd',str(ROOT),'--',*args]
def get(*cmd):
    result=sp.run(list(cmd),stdout=sp.PIPE,stderr=sp.PIPE,timeout=45)
    if result.stderr:emit(decode(result.stderr))
    result.check_returncode()
    return decode(result.stdout)
emit(platform.platform()+' / '+sys.version)
emit('Playwright '+importlib.metadata.version('playwright'))
for tool,flag in [('node','--version'),('ffmpeg','-version')]:
    emit(tool+' '+(get(tool,flag).split('\n')[0] if shutil.which(tool) else 'unavailable on host'))
emit(get('wsl.exe','--version'))
distros=get('wsl.exe','--list','--verbose')
emit(distros)
if not any('*' in line and line.strip().endswith('2') for line in distros.splitlines()):
    raise SystemExit('Default distribution is not confirmed as WSL2. See host.txt.')
kernel=get(*wsl('uname','-srm'))
emit(kernel)
if 'linux' not in kernel.lower():raise SystemExit('No Linux kernel detected.')
from playwright.sync_api import sync_playwright
choices=[os.environ['BROWSER_CHANNEL']] if os.getenv('BROWSER_CHANNEL') else ['msedge','chrome']
with sync_playwright() as pw:
    for name in choices:
        try:browser=pw.chromium.launch(channel=name,headless=AUTO)
        except Exception as exc:emit(str(exc));continue
        emit(name+' '+browser.version);browser.close();break
    else:raise SystemExit('No usable local Edge or Chrome')
emit('Running full suite, including 367 s idle test. See wsl.log')
with (DEST/'wsl.log').open('wb') as f:
    rc=sp.call(wsl('bash','acceptance/wsl-tests.sh'),cwd=ROOT,stdout=f,stderr=sp.STDOUT)
emit('WSL suite exit = '+str(rc))
session=get(*wsl('mktemp','-d','/tmp/minios-windows.XXXXXXXX'))
if not re.fullmatch(r'/tmp/minios-windows\.[a-zA-Z0-9]+',session):raise RuntimeError(session)
env=os.environ.copy()
env.update(PORT='0',MINIOS_LAB_STATE=session)
names=['PORT','MINIOS_LAB_STATE']
keys=[s for s in env.get('WSLENV','').split(':') if s and s.split('/')[0] not in names]
env['WSLENV']=':'.join(keys+names)
emit('Isolated progress directory in WSL = '+session)
from contextlib import contextmanager
@contextmanager
def auto_url():
    # Read this launcher's own banner. Never connect to a guessed default port.
    log=DEST/'launcher.log'
    with log.open('wb') as stream:
        proc=sp.Popen(['cmd.exe','/d','/c','START_MiniOS_Lab.cmd'],cwd=ROOT,
                      stdin=sp.DEVNULL,stdout=stream,stderr=sp.STDOUT,env=env)
        try:
            deadline=time.monotonic()+100
            while proc.poll() is None and time.monotonic()<deadline:
                found=re.search(rb'http://localhost:[0-9]+/',log.read_bytes())
                if found:
                    yield proc,found[0].decode()
                    return
                time.sleep(.1)
            raise RuntimeError('No launcher URL. See launcher.log')
        finally:
            # Match both the server command and this invocation's private state.
            cleanup="""
import os,signal,sys
from pathlib import Path
token=b'MINIOS_LAB_STATE='+os.fsencode(sys.argv[1])
for cmd in Path('/proc').glob('[0-9]*/cmdline'):
    try:
        if cmd.read_bytes().split(bytes(1))[:3]!=[b'python3',b'-u',b'server.py']:continue
        if token not in (cmd.parent/'environ').read_bytes().split(bytes(1)):continue
        if not (cmd.parent/'cwd').resolve().name.startswith('minios-full.'):continue
        os.kill(int(cmd.parent.name),signal.SIGINT)
    except (FileNotFoundError,PermissionError,ProcessLookupError):pass
"""
            if proc.poll() is None:
                sp.run(wsl('python3','-c',cleanup,session),check=True,timeout=15)
            if proc.wait(timeout=20):raise RuntimeError('Nonzero launcher exit. See launcher.log')
            sp.run(wsl('python3','-c',"""from pathlib import Path
import sys
base=Path(sys.argv[1])
for name in ['state.json','position.json','state.json.lock']:
    (base/name).unlink(missing_ok=True)
base.rmdir()""",session),check=True)
            emit('Isolated launcher and test state cleaned up.')

def validate(proc,url):
    if not re.fullmatch('http://(?:localhost|127[.]0[.]0[.]1):[0-9]+/',url):raise ValueError('Local URL required')
    if proc.poll() is not None:raise RuntimeError('Launcher exited')
    # Require the new instance to create its own zero-state file before the browser checks.
    import urllib.request
    req=urllib.request.Request(url+'api/state',data=b'{}',headers={'Content-Type':'application/json','Origin':url[:-1]})
    with urllib.request.urlopen(req,timeout=6) as res:initial=json.load(res)
    if any(initial.values()) or sp.call(wsl('test','-f',session+'/state.json')):
        raise RuntimeError('Expected a fresh, isolated WSL instance. Check WSLENV and the printed URL.')
    emit('Confirmed Windows localhost -> freshly created WSL state file. '+url)
    env.update(BROWSER_CHANNEL=name,SHOW_BROWSER='0' if AUTO else '1',LAB_URL=url,PYTHONUTF8='1')
    env.pop('BROWSER_EXE',None)
    with (DEST/'evidence.log').open('wb') as f:
        evidence=sp.call([sys.executable,'acceptance/evidence.py'],env=dict(env,SHOT_DIR=str(DEST)),cwd=ROOT,stdout=f,stderr=sp.STDOUT)
    emit('Evidence and 35 readers exit = '+str(evidence))
    with (DEST/'playwright.log').open('wb') as f:
        result=sp.call([sys.executable,'acceptance/audit.py',str(DEST/'ui')],env=env,cwd=ROOT,stdout=f,stderr=sp.STDOUT)
    emit('Windows browser exit = '+str(result))
    for size in SIZES:
        f=DEST/'ui'/('%dx%d'%size)/'audit.json'
        try:
            ok=valid_report(json.loads(f.read_text(encoding='utf8')),size)
        except (OSError,ValueError) as exc:
            emit(str(exc))
            ok=False
        emit(f.parent.name+' / browser smoke checks '+('PASS' if ok else 'FAIL'))
        if not ok: result=1
    return result or evidence

if AUTO:
    with auto_url() as instance:
        result=validate(*instance)
else:
    # The original CMD remains visible. The operator uses Ctrl+C there when finished.
    proc=sp.Popen(['cmd.exe','/d','/c','START_MiniOS_Lab.cmd'],creationflags=sp.CREATE_NEW_CONSOLE,cwd=ROOT,env=env)
    print('Read the URL from the new MiniOS window. Leave it open until testing finishes.')
    url=input('Local URL (http://localhost:PORT/): ').strip().rstrip('/')+'/'
    result=validate(proc,url)
    emit('Now stop the MiniOS window using Ctrl+C. Confirm the CMD prompt if asked.')
emit('Results: '+str(DEST))
sys.exit(rc or result)
