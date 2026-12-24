#!/usr/bin/env python3
"""4 个实时 OS 实验自测：process / fd / pipe / shell 各自驱动到完成。"""
import json, os, subprocess, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.abspath(__file__))
from test_support import launch, stop

def post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode())

PATHS = {
    "process": ["create", "exit", "reap"],
    "fd": ["create","parent_read3","child_read","reopen","child_read","finish"],
    "pipe": ["read","block_read","write","write","close_writer","read","read","finish"],
    "shell": ["prepare", "run_challenge"],
}

srv, addr = launch()
BASE = "http://" + addr.rstrip("/")

ok_all = True
try:
    for lesson, path in PATHS.items():
        r = post(BASE + "/api/live", {"op": "start", "lesson": lesson})
        sid = r["session_id"]
        done = None
        for a in path:
            r = post(BASE + "/api/live", {"op": "step", "session_id": sid, "step": r["step"], "action": a})
            if r.get("done"):
                done = r; break
        if lesson == "shell" and not done:
            for a in r["actions"]:
                r = post(BASE + "/api/live", {"op": "step", "session_id": sid, "step": r["step"], "action": a})
                if r.get("done"):
                    done = r; break
        passed = bool(done and done.get("passed") and done["cleanup"]["verified"])
        ok_all = ok_all and passed
        extra = ""
        if passed and lesson == "shell":
            f = done["facts"]; extra = f"  output={f.get('output')} exit={f.get('exit_codes')}"
        elif passed and lesson == "process":
            extra = f"  exit_code={done['facts'].get('exit_code')} reaped={done['facts'].get('reaped')}"
        print(f"{'✅' if passed else '❌'} {lesson:9} 最后一阶段={done.get('phase') if done else '?'}{extra}")
finally:
    stop(srv)
print("\n结论:", "4 个实时 OS 实验全部完成 ✅" if ok_all else "存在未完成项 ❌")
if not ok_all:
    raise SystemExit(1)
