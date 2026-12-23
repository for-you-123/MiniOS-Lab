"""Fixed Linux operations for the five-step file positioning exercise."""
import re
import shlex
from pathlib import Path

FILES = ('sample.txt', 'logs/', '/dev/null', '/dev/zero')

def execute(session, request, runner, binary):
    root = Path(session.dir)
    if not hasattr(session, 'seek_dir'):
        session.seek_dir = root / 'seek_demo'
        session.seek_dir.mkdir(exist_ok=True)
        (session.seek_dir/'logs').mkdir(exist_ok=True)
        (session.seek_dir/'sample.txt').write_bytes(b'ABCDEF')
    cwd = str(session.seek_dir)
    cmd = request.get('command')
    if isinstance(cmd, str):
        args = shlex.split(cmd)
        split = 3 if args[:1] == ['stat'] else 2
        prefix = args[:split]
        paths = [s.removeprefix('./') for s in args[split:]]
        paths = ['logs/' if s == 'logs' else s for s in paths]
        if (prefix not in (['ls','-ld'], ['ls','-dl'], ['ls','-l'], ['ls','-F'], ['stat','-c','%F'])
                or not 1 <= len(paths) <= 8 or any(s not in FILES for s in paths)):
            raise ValueError('请使用下方列出的命令和实验指定的路径。')
        out, err, rc = runner(prefix+paths, cwd)
        seen = [s for s in paths if not rc and '-F' not in prefix and not ('-l' in prefix and s=='logs/')]
        return dict(text=out+err, seen=seen, rc=rc)
    key = request.get('key')
    if not isinstance(key,str) or not re.fullmatch(r'(file|pipe)/(-3|0|1|3)/[012]/[012]',key):
        raise ValueError('请检查定位参数。')
    out, err, rc = runner([str(binary), *key.split('/')], cwd)
    return dict(text=(out+err).strip(), rc=rc)
