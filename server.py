#!/usr/bin/env python3
"""
MiniOS Lab 完整版 —— 单机 Linux 实验平台（核心：OS 比赛）。
两类实验：① 命令实验（敲 Linux 命令 + 观察器，真实验收）；② 实时 OS 实验（真实系统调用引擎驱动，
逐步操作并回显 /proc 证据）。知识点藏在超链接后面。
仅供可信单机用户使用。会话目录和资源限制不能隔离任意代码。
"""
import fcntl
from contextlib import contextmanager
from pathlib import Path
import json, os, re, shlex, shutil, signal, subprocess, tempfile, threading, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from tools.seek_lesson import execute as seek_execute
from assessment import PROBES, SOURCES, source
from projects import ROUTES, PROJECTS, CHAPTERS, DEEP_PROJECTS, setup_for
from live_server import LiveManager, LiveError, enable_subreaper

# 学习记录持久化：独立于会话临时目录与监听端口，写到 WSL 用户目录下，
# 避免「端口自动切换后 localStorage 因 origin 变化而看起来丢记录」的问题。
STATE_DIR = os.environ.get("MINIOS_LAB_STATE", os.path.join(os.path.expanduser("~"), ".local", "share", "minios-lab"))
STATE_FILE = os.path.join(STATE_DIR, "state.json")
POSITION_FILE = os.path.join(STATE_DIR, "position.json")
STATE_LOCK = threading.Lock()


@contextmanager
def state_lock():
    # A second local server may be writing the same file on another port.
    with STATE_LOCK:
        os.makedirs(STATE_DIR, mode=0o700, exist_ok=True)
        with open(STATE_FILE + ".lock", "a") as guard:
            fcntl.flock(guard, fcntl.LOCK_EX)
            yield


def _load_state():
    try:
        with open(STATE_FILE, "r", encoding="utf-8") as f:
            d = json.load(f)
        if not isinstance(d, dict):
            raise ValueError("invalid state")
    except FileNotFoundError:
        d = {}
    if not isinstance(d.get("completed"), dict):
        d["completed"] = {}
    if not isinstance(d.get("reviews"), list):
        d["reviews"] = []
    if not isinstance(d.get("notes"), dict):
        d["notes"] = {}
    return d


def _save_state(d, path=STATE_FILE):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False)
    os.replace(tmp, path)


def _attach_position(state, visit=None):
    """Called under state_lock. Step 2 rewrites state.json with only its three fields."""
    def valid(item):
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            return False
        if type(item.get("u")) is not int or not 0 < item["u"] <= int(time.time()*1000)+60000:
            return False
        return ((item.get("page") == "lab" and item["id"] in PROJECTS) or
                (item.get("page") == "live" and item["id"] in DEEP_PROJECTS))

    try:
        with open(POSITION_FILE, encoding="utf-8") as f:
            last = json.load(f)
    except (FileNotFoundError, ValueError):
        last = None
    if not valid(last):
        last = None
    if (valid(visit) and not state["completed"].get(visit["id"])
            and (last is None or visit["u"] > last["u"])):
        last = {k: visit[k] for k in ("id", "u", "page")}
        _save_state(last, POSITION_FILE)
    if last:
        state["position"] = last


def _reconcile(remote, local):
    """合并已存状态与新到状态；completed 取并集，reviews 按 run 去重并截断。"""
    completed = dict(local.get("completed") or {})
    for k in (remote.get("completed") or {}):
        completed[k] = True
    by_run = {}
    for x in list(remote.get("reviews") or []) + list(local.get("reviews") or []):
        if not isinstance(x, dict) or type(x.get("run")) not in (int, float):
            continue
        old = by_run.setdefault(x["run"], dict(x))
        if old.get("review") is None and type(x.get("review")) is bool:
            old["review"] = x["review"]
    reviews = sorted(by_run.values(), key=lambda x: x["run"], reverse=True)
    notes = {}
    for records in (remote.get("notes", {}), local.get("notes", {})):
        for k, v in records.items():
            if not isinstance(v, dict) or not isinstance(v.get("t"), str):
                continue
            if type(v.get("u", 0)) in (int, float) and v.get("u", 0) > notes.get(k, {}).get("u", -1):
                notes[k] = v
    return {"completed": completed, "reviews": reviews[:120], "notes": notes}


ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(ROOT, "static")
TOOLS = os.path.join(ROOT, "tools")
BUILD = os.path.join(ROOT, "build")
PROBE_SCRIPT = os.path.join(TOOLS, "lab_probe.py")
NATIVE_SRC = os.path.join(TOOLS, "native_probe.cpp")
NATIVE_BIN = os.path.join(BUILD, "native_probe")
LIVE_BIN = os.path.join(BUILD, "minios_live")

PROBE_MODES = {
    "fd-io", "fd-types", "zombie", "fork-exec", "redirect", "pipe-eof",
    "signal-pending", "handler", "alarm", "sigaction", "shm", "sem", "msg",
    "threads", "lock", "condition", "thread-mask", "tcp", "udp", "byteorder",
    "stack", "rwlock",
}
NATIVE_MODES = {"signal-pending", "handler", "alarm", "sigaction", "lock", "condition", "stack", "rwlock"}

SAFE_ARG = re.compile(r"^[A-Za-z0-9_.%/+=:,\\ -]+$")
ALLOWED = {
    "pwd", "ls", "cat", "head", "wc", "grep", "stat", "sed", "file", "readelf",
    "gcc", "make", "ps", "ipcs", "kill", "uname", "printenv", "id", "whoami",
    "which", "chmod", "printf", "echo", "touch", "mkdir", "rmdir", "find",
    "true", "false",
}
WRITERS = {"printf", "echo"}
LITERAL_PIPELINES = {
    "printf 'hello\\nhello\\nworld\\n' | grep hello | wc -l",
    "printf 'hello\\nhello\\nworld\\n' | grep hello",
    "printf 'hello\\nworld\\n' | grep hello | wc -l",
}


def parse(text):
    text = text.strip()
    if not text:
        return None
    if any(c in text for c in ("\n", "\r", "\x00", "$(", "`", ";", "&&", "||")):
        return None
    m = re.match(r"^python3\s+(?:\./)?tools/lab_probe\.py\s+([A-Za-z0-9_-]+)$", text)
    if m:
        return ("probe", m.group(1)) if m.group(1) in PROBE_MODES else None
    if text in LITERAL_PIPELINES:
        return ("shell", text)
    m = re.match(r"^(printf|echo)\b(.*?)\s*>\s*([A-Za-z0-9_.-]+)$", text)
    if m:
        try:
            inner = shlex.split(m.group(1) + m.group(2))
        except ValueError:
            return None
        if inner and inner[0] in WRITERS:
            return ("write", inner, m.group(3))
    try:
        toks = shlex.split(text)
    except ValueError:
        return None
    if not toks or toks[0] not in ALLOWED:
        return None
    for t in toks[1:]:
        if not SAFE_ARG.match(t):
            return None
    # Limit mutating actions to the coursework. Keep reads of the required system files.
    cmd, opts = toks[0], toks[1:]
    if cmd == "kill" and opts != ["-l"]:
        return None
    if cmd == "make" and opts not in ([], ["app"], ["-n"], ["-n","app"], ["app","-n"], ["--dry-run","app"]):
        return None
    if cmd == "chmod" and not (len(opts)==2 and re.fullmatch(r"[0-7]{3,4}",opts[0]) and opts[1]=="sample.txt"):
        return None
    if cmd in ("touch","mkdir","rmdir") and not all(re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]*",o) for o in opts):
        return None
    if cmd in ("gcc","sed") and opts != ["--version"]:
        return None
    if cmd == "find" and not all(o in {".","-type","f","d","-maxdepth","1","-print"} for o in opts):
        return None
    if any("/" in o and o not in {"/dev/null","/etc/os-release","/bin/ls","/etc/issue","/etc/issue.net","/etc/motd"}
           and not re.fullmatch(r"\./[a-zA-Z0-9_.-]+",o) for o in opts):
        return None
    return ("cmd", toks)


def run_cmd(argv, cwd, stdout=None, timeout=8, extra_env=None):
    # Set limits in a separate executable instead of running Python after fork.
    env = dict(PATH="/usr/bin:/bin", HOME=cwd, LANG="C", LC_ALL="C", TMPDIR=cwd)
    if extra_env:
        env.update(extra_env)
    limits = ["prlimit", "--cpu=3:3", "--as=536870912:536870912",
              "--nofile=256:256", "--fsize=8388608:8388608", "--"]
    cap = 128 * 1024
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        proc = subprocess.Popen(limits + argv, cwd=cwd, stdin=subprocess.DEVNULL,
                                stdout=out if stdout is None else stdout, stderr=err,
                                start_new_session=True, env=env)
        expired = False
        try:
            proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            expired = True
        finally:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.wait(timeout=3)
            # Reap only adopted descendants of this command.
            until = time.monotonic() + .4
            while time.monotonic() < until:
                try:
                    if os.waitpid(-proc.pid, os.WNOHANG)[0] == 0:
                        time.sleep(.01)
                except ChildProcessError:
                    break
        if expired:
            return "", "超时，已终止进程组", -1
        def read_output(f):
            f.seek(0)
            return f.read(cap + 1)
        a, b = read_output(out), read_output(err)
        if max(len(a), len(b)) > cap:
            return "", "输出超过 128 KiB，请缩小观察范围。", -1
        return a.decode("utf8", "replace"), b.decode("utf8", "replace"), proc.returncode


class Session:
    def __init__(self, exp_id):
        self.id = uuid.uuid4().hex
        self.exp_id = exp_id
        self.dir = tempfile.mkdtemp(prefix="minios-full-")
        self.records = {}
        self.last = time.monotonic()
        self.done = False
        setup_for(self.dir, PROJECTS[exp_id].get("setup", ""))

        if exp_id=='1_4':
            self.ticket='.ticket-'+uuid.uuid4().hex[:6]
            with open(os.path.join(self.dir,self.ticket),'w') as f:f.write('SHIFT-OK\n')
        if exp_id=='2_5':os.remove(os.path.join(self.dir,'b.txt'))

    def run(self, parsed):
        kind = parsed[0]
        if kind == "write" and parsed[2] not in {"b.txt", "sample.txt", "out.txt", "a.txt", "app"}:
            return "", "请选择实验指定的数据文件。", 1
        if self.exp_id == "2_5":
            if kind == "write" or (kind == "cmd" and parsed[1][0] == "touch"):
                for key in ("build", "product"):
                    self.records.pop(key, None)
            elif kind == "cmd" and parsed[1][0] == "make":
                self.records.pop("product", None)
        if kind == "shell":
            out, err, code = run_cmd(["/bin/sh", "-c", parsed[1]], self.dir)
        elif kind == "probe":
            extra = {"MINIOS_STUDENT_NATIVE": NATIVE_BIN} if parsed[1] in NATIVE_MODES and os.path.exists(NATIVE_BIN) else None
            out, err, code = run_cmd(["python3", PROBE_SCRIPT, parsed[1]], self.dir, extra_env=extra)
        elif kind == "write":
            argv, name = parsed[1], parsed[2]
            with open(os.path.join(self.dir, name), "w") as f:
                out, err, code = run_cmd(argv, self.dir, stdout=f)
        else:
            out, err, code = run_cmd(parsed[1], self.dir)
        if self.exp_id=='2_5' and kind=='cmd' and parsed[1] in (['make'],['make','app']) and code and 'b.txt' in err:
            self.records['failure']=[err]
        if code == 0:
            tag=source(self.exp_id,parsed)
            if kind=='cmd' and self.exp_id=='1_4' and parsed[1]==['cat',self.ticket]:tag='ticket'
            if kind=='cmd' and self.exp_id=='2_5':
                if parsed[1]==['cat','Makefile']:tag='rule'
                if parsed[1]==['cat','app']:tag='product'
            if tag:
                self.records.setdefault(tag,[]).append(out[:32768])
                self.records[tag]=self.records[tag][-32:]
        return out, err, code

    def cleanup(self):
        shutil.rmtree(self.dir, ignore_errors=True)


SESSIONS = {}
LOCK = threading.Lock()
IDLE = 1800


def milestones(sess):
    res, all_ok = [], True
    for i,m in enumerate(PROJECTS[sess.exp_id]["milestones"]):
        tag=SOURCES.get(sess.exp_id,['probe']*8)[i]
        records=sess.records.get(tag,[])
        ok = False
        if m["type"] == "cwd":
            ok = any(os.path.realpath(out.rstrip("\n")) == os.path.realpath(sess.dir) for out in records)
        elif m["type"] == "file":
            p = os.path.join(sess.dir, m["path"])
            if "content" in m:
                try:
                    ok = open(p, "r", encoding="utf-8").read() == m["content"]
                except Exception:
                    ok = False
            elif "inode_equal" in m:
                try:
                    ok = os.stat(p).st_ino == os.stat(os.path.join(sess.dir, m["inode_equal"])).st_ino
                except Exception:
                    ok = False
            else:
                try:
                    ok = oct(os.stat(p).st_mode & 0o777) == oct(int(m["mode"], 8))
                except Exception:
                    ok = False
        else:
            ok = any(re.search(m["expect"], out, re.M | re.S) for out in records)
        if sess.exp_id == "2_5" and tag == "product":
            try:
                ok = (records[-1:] == ["AB"] and
                      (Path(sess.dir) / "app").read_bytes() == b"AB" and
                      (Path(sess.dir) / "b.txt").read_bytes() == b"B")
            except OSError:
                ok = False
        ok = ok and bool(records)
        res.append({"desc": m["desc"], "ok": bool(ok)})
        all_ok = all_ok and bool(ok)
    sess.done = all_ok
    return res, all_ok


def chapters_list():
    grouped = {}
    def add(pid, p):
        grouped.setdefault(p["chapter"], []).append({
            "id": pid, "title": p["title"], "goal": p["goal"],
            "lesson": p.get("lesson", ""), "knowledge": p.get("knowledge", ""),
            "type": p.get("type", "term"), "lesson_key": p.get("lesson_key"),
        })
    for pid, p in sorted(PROJECTS.items()):
        add(pid, p)
    for pid, p in sorted(DEEP_PROJECTS.items()):
        add(pid, p)
    for c,items in grouped.items():
        order=ROUTES[c-1].split()
        for x in items:
            idx=order.index(x['id']) if x['id'] in order else len(order)
            # rank 仅表示章节内顺序，不再把前三项机械标成难度等级。
            x['rank']=idx
            x['level']='课程实验'
            x['lesson']=f"{c}.{idx+1}"
        items.sort(key=lambda x: order.index(x["id"]) if x["id"] in order else len(order))
    return [{"id": c, "title": CHAPTERS[c], "experiments": grouped[c]} for c in sorted(grouped)]


class H(BaseHTTPRequestHandler):
    server_version = "MiniOSLabFull/2.0"
    sys_version = ""

    def send(self, status, body, ctype):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)

    def trusted(self):
        host = self.headers.get("Host", "")
        if host not in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"):
            self.send(403, {"error": "仅支持本机地址访问。"}, "application/json; charset=utf-8")
            return False
        return True

    def do_GET(self):
        if not self.trusted():
            return
        path = self.path.split("?")[0]
        if path == "/api/state":
            try:
                with state_lock():
                    d = _load_state()
                    _attach_position(d)
            except (OSError, ValueError):
                self.send(503, {"error": "记录暂时不可读，请检查或备份 state.json。"}, "application/json")
                return
            self.send(200, d, "application/json; charset=utf-8")
            return
        if path == "/api/chapters":
            self.send(200, {"chapters": chapters_list(), "total": len(PROJECTS) + len(DEEP_PROJECTS)}, "application/json; charset=utf-8")
            return
        if path == "/live.html":
            from urllib.parse import parse_qs, urlsplit
            params = parse_qs(urlsplit(self.path).query)
            if params.get("exp", [""])[0] == "fd" and params.get("mode") != ["free"]:
                path = "/fd.html"
        if path == "/lab.html":
            from urllib.parse import parse_qs, urlsplit
            if parse_qs(urlsplit(self.path).query).get('exp', [''])[0] == '3_1':
                path = '/seek.html'
        if path == "/":
            path = "/index.html"
        fp = os.path.normpath(STATIC + path)
        if os.path.dirname(os.path.realpath(fp)) != STATIC or not os.path.isfile(fp):
            self.send(404, {"error": "页面不存在。"}, "application/json; charset=utf-8")
            return
        ct = "text/html; charset=utf-8" if fp.endswith(".html") else \
             "text/javascript; charset=utf-8" if fp.endswith(".js") else \
             "image/png" if fp.endswith(".png") else \
             "text/css; charset=utf-8"
        self.send(200, open(fp, "rb").read(), ct)

    def do_POST(self):
        if not self.trusted():
            return
        origin = self.headers.get("Origin")
        if origin and origin != "http://" + self.headers["Host"]:
            self.send(403, {"error": "请在本机实验页面操作。"}, "application/json")
            return
        if self.headers.get_content_type() != "application/json":
            self.send(415, {"error": "请使用 JSON 请求。"}, "application/json")
            return
        if self.path not in ("/api/start", "/api/seek", "/api/term", "/api/live", "/api/state"):
            self.send(404, {"error": "接口不存在。"}, "application/json; charset=utf-8")
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if self.path == "/api/state":
                maxsize = 2 * 1024 * 1024
            else:
                maxsize = 4096
            if not 0 < size <= maxsize:
                raise ValueError("size")
            data = json.loads(self.rfile.read(size))
            if not isinstance(data,dict): raise ValueError("object")
        except (ValueError, TypeError):
            self.send(400, {"error": "请求无效。"}, "application/json; charset=utf-8")
            return

        if self.path == "/api/state":
            if set(data) - {"completed", "reviews", "notes", "visit"}:
                self.send(400, {"error": "请求无效。"}, "application/json; charset=utf-8")
                return
            if "completed" in data and not isinstance(data["completed"], dict):
                self.send(400, {"error": "请求无效。"}, "application/json; charset=utf-8")
                return
            if "reviews" in data and not isinstance(data["reviews"], list):
                self.send(400, {"error": "请求无效。"}, "application/json; charset=utf-8")
                return
            if "notes" in data and not isinstance(data["notes"], dict):
                self.send(400, {"error": "请求无效。"}, "application/json; charset=utf-8")
                return
            try:
                with state_lock():
                    merged = _reconcile(_load_state(), data)
                    _save_state(merged)
                    _attach_position(merged, data.get("visit"))
            except (OSError, ValueError):
                self.send(503, {"error": "记录暂时无法保存，请检查状态目录。"}, "application/json")
                return
            self.send(200, merged, "application/json; charset=utf-8")
            return

        if self.path == "/api/live":
            try:
                self.send(200, self.server.live.handle(data), "application/json; charset=utf-8")
            except LiveError as exc:
                self.send(exc.status, {"error": str(exc)}, "application/json; charset=utf-8")
            return

        if self.path == "/api/start":
            exp = data.get("exp")
            if not isinstance(exp,str) or exp not in PROJECTS:
                self.send(400, {"error": "实验不存在。"}, "application/json; charset=utf-8")
                return
            s = Session(exp)
            with LOCK:
                SESSIONS[s.id] = s
            e = PROJECTS[exp]
            self.send(200, {
                "probe":PROBES.get(exp), "session_id": s.id, "title": e["title"], "task": e["task"],
                "knowledge": e["knowledge"], "lesson": e["lesson"],
                "chapter": e["chapter"], "chapter_title": CHAPTERS[e["chapter"]],
                "milestones": [m["desc"] for m in e["milestones"]],
            }, "application/json; charset=utf-8")
            return

        if self.path == "/api/seek":
            sid = data.get('session_id')
            with LOCK:
                session = SESSIONS.get(sid) if isinstance(sid, str) else None
                if not session or session.exp_id != '3_1':
                    self.send(410, {"error":"请重新开始本节实验。"}, "application/json")
                    return
                session.last = time.monotonic()
                try:
                    result = seek_execute(session, data, run_cmd, Path(BUILD)/"seek_demo")
                except (ValueError, OSError) as exc:
                    self.send(400, {"error":str(exc)}, "application/json")
                    return
            self.send(200, result, "application/json")
            return

        sid, cmd = data.get("session_id"), data.get("cmd")
        if not isinstance(sid,str) or not isinstance(cmd, str):
            self.send(400, {"error": "请求无效。"}, "application/json; charset=utf-8")
            return
        with LOCK:
            s = SESSIONS.get(sid)
            if not s:
                self.send(410, {"error": "会话已过期，请重新开始实验。"}, "application/json; charset=utf-8")
                return
            parsed = parse(cmd)
            if parsed is None:
                self.send(200, {"stdout": "", "stderr": "", "exit": None,
                                "feedback": "该命令不在白名单内；本终端只接受已验证的 Linux 命令。",
                                "milestones": [], "done": s.done}, "application/json; charset=utf-8")
                return
            try:
                out, err, code = s.run(parsed)
            except Exception as ex:
                out, err, code = "", f"执行失败：{ex}", -1
            ms, done = milestones(s)
            s.last = time.monotonic()
        self.send(200, {"stdout": out, "stderr": err, "exit": code,
                        "milestones": ms, "done": done,
                        "feedback": "实验完成！" if done else ""}, "application/json; charset=utf-8")


def janitor():
    while True:
        time.sleep(60)
        now = time.monotonic()
        with LOCK:
            for sid in [k for k, v in SESSIONS.items() if now - v.last > IDLE]:
                SESSIONS.pop(sid).cleanup()


def ensure_tools():
    os.makedirs(BUILD, exist_ok=True)
    if not os.path.exists(PROBE_SCRIPT):
        raise RuntimeError("缺少 tools/lab_probe.py，请从原工程复制。")
    for binary, src, headers in [
        (NATIVE_BIN, NATIVE_SRC, []),
        (os.path.join(BUILD,"seek_demo"), os.path.join(TOOLS,"seek_demo.cpp"), []),
        (LIVE_BIN, os.path.join(ROOT, "src/live.cpp"), ["linux_helpers.hpp", "pipe_diagnosis.hpp"]),
    ]:
        inputs = [Path(src)] + [Path(ROOT, "src", name) for name in headers]
        if not Path(binary).exists() or any(x.stat().st_mtime_ns > Path(binary).stat().st_mtime_ns for x in inputs):
            with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
                target = os.path.join(tmp, "tool")
                subprocess.run(["g++", "-std=c++17", "-O2", "-pthread", src, "-o", target], check=True)
                os.replace(target, binary)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8767"))
    import errno
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", port), H)
    except OSError as e:
        if e.errno != errno.EADDRINUSE: raise
        print(f"端口 {port} 已占用，保留原服务，改用系统分配的空闲端口。",flush=True)
        srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    port=srv.server_port
    try: ensure_tools()
    except Exception as e:
        srv.server_close()
        raise SystemExit(f"编译失败，请确认已安装 g++ 和 Python 3，检查上方错误：{e}")
    if not enable_subreaper():
        print("警告：子进程收养不可用，异常退出清理能力受限。", flush=True)
    threading.Thread(target=janitor, daemon=True).start()
    live=LiveManager(LIVE_BIN)
    srv.live = live
    print(f"MiniOS Lab 已启动：http://localhost:{port}/\n"
          f"{len(PROJECTS)} 个命令实验 + {len(DEEP_PROJECTS)} 个实时 OS 实验，覆盖 {len(CHAPTERS)} 章。Ctrl+C 停止。", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()
        live.close()
        with LOCK:
            for sess in SESSIONS.values(): sess.cleanup()
            SESSIONS.clear()
