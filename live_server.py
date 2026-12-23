"""One local, bounded native interactive session; no shell or arbitrary commands."""
from assessment import assess
import ctypes
import json
import os
from pathlib import Path
import selectors
import signal
import subprocess
import tempfile
import threading
import time
import uuid
from datetime import datetime, timezone

LESSONS = {'process', 'fd', 'pipe', 'shell'}
IDLE_SECONDS = 180


def enable_subreaper():
    # Linux service adopts orphaned controlled descendants if the native engine
    # dies unexpectedly. Normal waitpid paths still run in C++.
    try:
        libc = ctypes.CDLL(None, use_errno=True)
        return libc.prctl(36, 1, 0, 0, 0) == 0  # PR_SET_CHILD_SUBREAPER
    except (OSError, AttributeError):
        return False


def group_members(pgid):
    members = []
    for entry in Path('/proc').iterdir():
        if not entry.name.isdecimal():
            continue
        try:
            raw = (entry / 'stat').read_text()
            # After comm, fields are state, ppid, pgrp, session, ...
            fields = raw[raw.rfind(')')+2:].split()
            if int(fields[2]) == pgid and int(fields[3]) == pgid:
                members.append(int(entry.name))
        except (OSError, ValueError, IndexError):
            continue
    return sorted(members)


def reap_adopted(pgid):
    while True:
        try:
            pid, _ = os.waitpid(-pgid, os.WNOHANG)
            if pid == 0:
                return
        except ChildProcessError:
            return
        except InterruptedError:
            continue



class LiveError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


class Session:
    def __init__(self, binary, lesson):
        self.token = uuid.uuid4().hex
        self.lesson = lesson
        self.tmp = tempfile.TemporaryDirectory(prefix='minios-live-')
        self.proc = None
        self.last = time.monotonic()
        self.report = None
        self.pending = b''
        try:
            self.err = open(Path(self.tmp.name) / 'engine.stderr', 'w+b')
            self.proc = subprocess.Popen([str(binary), lesson], stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE, stderr=self.err, start_new_session=True,
                    env=dict(os.environ, MINIOS_TMP_ROOT=self.tmp.name, MINIOS_MANAGED="1"))
        except BaseException:
            self.close()
            raise

    def read(self, expected_step):
        deadline = time.monotonic() + 8
        with selectors.DefaultSelector() as sel:
            sel.register(self.proc.stdout, selectors.EVENT_READ)
            while b'\n' not in self.pending:
                if not sel.select(max(0, deadline - time.monotonic())):
                    raise RuntimeError('实验动作超时。')
                chunk = os.read(self.proc.stdout.fileno(), 8192)
                if not chunk:
                    self.err.seek(0)
                    raise RuntimeError('实验引擎结束：' + self.err.read(500).decode(errors='replace'))
                self.pending += chunk
                if len(self.pending) > 131072:
                    raise RuntimeError('实验报告超过上限。')
            line, self.pending = self.pending.split(b'\n', 1)
        report = json.loads(line)
        if (not isinstance(report, dict) or report.get('live_engine') != '2.0.0' or
                report.get('lesson') != self.lesson or report.get('step') != expected_step or
                not isinstance(report.get('actions'), list) or not isinstance(report.get('done'), bool)):
            raise RuntimeError('实时引擎报告或版本不匹配。')
        self.last = time.monotonic()
        if self.lesson == 'fd' and report['done'] and self.report:
            report['evidence']['last_open_snapshot'] = {
                'step': self.report['step'], 'processes': self.report['processes']}
        assess(self,report)
        self.report = report
        report['session_id'] = self.token
        report['captured_at'] = datetime.now(timezone.utc).isoformat()
        report['idle_seconds'] = IDLE_SECONDS
        return report

    def step(self, action):
        self.proc.stdin.write((action+'\n').encode('ascii'))
        self.proc.stdin.flush()
        report = self.read(self.report['step']+1)
        if report.get('operation') != action:
            raise RuntimeError('实时引擎操作与请求不一致。')
        return report

    def close(self):
        cleanup = {'engine_exited': False, 'exit_code': None, 'group_remaining': [],
                   'temporary_directory_removed': False, 'forced_group_termination': False}
        try:
            if self.proc is not None:
                pgid = self.proc.pid
                if self.proc.poll() is None:
                    try:
                        if not (self.report and self.report.get('done')):
                            self.proc.stdin.write(b'stop\n'); self.proc.stdin.flush()
                        self.proc.wait(timeout=1.5)
                    except (OSError, subprocess.TimeoutExpired):
                        try: os.killpg(pgid, signal.SIGKILL); cleanup['forced_group_termination'] = True
                        except ProcessLookupError: pass
                        self.proc.wait(timeout=3)
                # Also check the controlled session if its leader already exited.
                # Reap only this group, never unrelated subprocesses.
                remaining = group_members(pgid)
                if remaining:
                    try: os.killpg(pgid, signal.SIGKILL); cleanup['forced_group_termination'] = True
                    except ProcessLookupError: pass
                    until = time.monotonic() + 1.5
                    while time.monotonic() < until:
                        reap_adopted(pgid)
                        if not group_members(pgid): break
                        time.sleep(.02)
                cleanup['group_remaining'] = group_members(pgid)
                cleanup['engine_exited'] = self.proc.poll() is not None
                cleanup['exit_code'] = self.proc.returncode
                for stream in (self.proc.stdin, self.proc.stdout):
                    if stream is not None:
                        try: stream.close()
                        except OSError: pass
        finally:
            if hasattr(self, 'err'): self.err.close()
            path = self.tmp.name
            self.tmp.cleanup()
            cleanup['temporary_directory_removed'] = not Path(path).exists()
        cleanup['verified'] = (cleanup['engine_exited'] and not cleanup['group_remaining']
                               and cleanup['temporary_directory_removed'])
        if self.report and self.report.get('done'):
            self.report['cleanup'] = cleanup
            if self.proc.returncode != 0 or not cleanup['verified']:
                raise RuntimeError('最终快照已保存，但资源清理未完整确认。')
        return cleanup


class LiveManager:
    def __init__(self, binary):
        self.binary = Path(binary)
        self.session = None
        self.lock = threading.Lock()
        self.closed = threading.Event()
        self.janitor = threading.Thread(target=self._janitor, daemon=True)
        self.janitor.start()

    def _clear(self):
        if self.session is not None:
            session, self.session = self.session, None
            return session.close()

    def _expire(self):
        if self.session and (self.session.proc.poll() is not None or time.monotonic()-self.session.last >= IDLE_SECONDS):
            self._clear()

    def _janitor(self):
        while not self.closed.wait(1):
            with self.lock: self._expire()

    def handle(self, data):
        if not isinstance(data, dict) or not isinstance(data.get('op'), str):
            raise LiveError('请求无效。')
        op = data['op']
        with self.lock:
            self._expire()
            if op=='resume':
                if self.session and self.session.token==data.get('session_id'):
                    self.session.last=time.monotonic()
                    return self.session.report
                raise LiveError('原实验已结束。',410)
            if op == 'start':
                if set(data) != {'op','lesson'} or not isinstance(data['lesson'], str) or data['lesson'] not in LESSONS:
                    raise LiveError('实验类型无效。')
                if self.session: raise LiveError('另一个实时实验正在运行。请在原页面结束它，或等待空闲自动清理。', 409)
                try:
                    self.session = Session(self.binary, data['lesson'])
                    return self.session.read(0)
                except Exception as exc:
                    self._clear();raise LiveError('无法启动实时实验：'+str(exc),500) from exc
            if op not in ('step','stop'):
                raise LiveError('操作无效。')
            expected = {'op','session_id','step','action'} if op=='step' else {'op','session_id'}
            if set(data)!=expected or not isinstance(data['session_id'],str):
                raise LiveError('请求字段无效。')
            if not self.session or self.session.token!=data['session_id']:
                if op=='stop': return {'stopped':True, 'already_closed':True}
                raise LiveError('实时实验已结束、过期或不属于此页面，请重新开始。',410)
            if op=='stop':
                cleanup=self._clear();return {'stopped':True,'cleanup':cleanup}
            if type(data['step']) is not int or data['step'] != self.session.report['step']:
                raise LiveError('步骤编号已变化，请结束旧实验并重新开始。',409)
            if not isinstance(data['action'],str) or data['action'] not in self.session.report['actions']:
                raise LiveError('此阶段不允许该操作。')
            try:
                report = self.session.step(data['action'])
                if report['done']: self._clear()
                return report
            except Exception as exc:
                self._clear();raise LiveError('实时实验失败，已结束并清理：'+str(exc),500) from exc

    def close(self):
        self.closed.set();self.janitor.join(timeout=2)
        with self.lock: self._clear()
