"""Private test service, dynamic port, isolated state and graceful shutdown."""
import os
import selectors
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def launch(port=0, **env):
    p = subprocess.Popen([sys.executable, "-u", "server.py"], cwd=ROOT,
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
                         env=dict(os.environ, PORT=str(port), **env))
    # Wait for the actual startup message. Never direct tests to an old server.
    try:
        until = time.monotonic() + 90
        buf = b""
        with selectors.DefaultSelector() as sel:
            sel.register(p.stdout, selectors.EVENT_READ)
            while sel.select(max(0, until - time.monotonic())):
                chunk = os.read(p.stdout.fileno(), 4096)
                if not chunk:
                    break
                buf += chunk
                if b"http://" in buf and b"/\n" in buf.split(b"http://")[1]:
                    url = buf.split(b"http://")[1].splitlines()[0].decode()
                    return p, url
        raise RuntimeError("service did not report readiness")
    except BaseException:
        stop(p)
        raise


def stop(p):
    if p.poll() is None:
        p.send_signal(signal.SIGINT)
        try:
            p.wait(timeout=12)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
            raise
    p.stdout.close()
    if p.returncode:
        raise RuntimeError(f"service exit {p.returncode}")
