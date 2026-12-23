"""Wall-clock check for the real 180 s idle timeout, including one resume."""
import time
import os
import server
import live_server as ls

if __name__ == '__main__':
    server.ensure_tools()
    ls.enable_subreaper()
    m = ls.LiveManager(server.LIVE_BIN)
    try:
        r = m.handle(dict(op='start', lesson='process'))
        sid = r['session_id']
        r = m.handle(dict(op='step', session_id=sid, step=0, action='create'))
        pid = r['engine_pid']
        for delay in [90, 94]:
            time.sleep(delay)
            snap = m.handle(dict(op='resume', session_id=sid))
            assert snap['engine_pid'] == pid and snap['step'] == 1
            print('resume OK after',delay,'seconds',flush=True)
        time.sleep(ls.IDLE_SECONDS + 3)
        assert not ls.group_members(pid)
        try:
            m.handle(dict(op='resume', session_id=sid))
        except ls.LiveError as exc:
            assert exc.status == 410
        else:
            raise AssertionError('expired session resumed')
        print('idle cleanup OK')
    finally:
        m.close()
