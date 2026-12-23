#!/usr/bin/env python3
"""完整版自测：逐章跑遍 24 个项目并断言里程碑全通过。"""
import json, os, subprocess, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.abspath(__file__))
from test_support import launch, stop

def post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode())

def get(url):
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode())

PIPELINE = "printf 'hello\\nhello\\nworld\\n' | grep hello | wc -l"
PLAN = {
  "1_1": ["uname -s", "cat /etc/os-release"],
  "1_3": ["pwd", "ls -a"],
  "2_2": ["readelf -h /bin/ls"],
  "2_4": ["make -n app", "make app"],
  "3_1": ["ls -ld /dev/null", "python3 tools/lab_probe.py fd-types"],
  "3_2": ["ls -li sample.txt alias.txt", "python3 tools/lab_probe.py fd-io"],
  "3_3": ["head -c 2 sample.txt", "python3 tools/lab_probe.py fd-io"],
  "3_4": ["stat -c '%a %s' sample.txt", "chmod 600 sample.txt"],
  "3_5": ["ls -a", "find . -maxdepth 1 -type f"],
  "3_6": ["ls -li sample.txt", "stat -c '%F %s' sample.txt"],
  "4_3": ["python3 tools/lab_probe.py fork-exec"],
  "4_4": ["python3 tools/lab_probe.py zombie"],
  "5_1": ["python3 tools/lab_probe.py redirect"],
  "5_3": ["python3 tools/lab_probe.py pipe-eof", PIPELINE],
  "6_1": ["kill -l", "python3 tools/lab_probe.py signal-pending"],
  "6_2": ["python3 tools/lab_probe.py handler"],
  "7_4": ["ipcs"],
  "7_5": ["python3 tools/lab_probe.py msg"],
  "8_1": ["python3 tools/lab_probe.py threads"],
  "8_4": ["python3 tools/lab_probe.py lock"],
  "9_2": ["python3 tools/lab_probe.py condition"],
  "9_3": ["python3 tools/lab_probe.py rwlock"],
  "10_1": ["python3 tools/lab_probe.py tcp"],
  "10_3": ["python3 tools/lab_probe.py byteorder"],
}

srv, addr = launch()
BASE = "http://" + addr.rstrip("/")

ok_all = True
try:
    # 章节接口
    ch = get(BASE + "/api/chapters")
    print(f"章节接口：{len(ch['chapters'])} 章，共 {ch['total']} 个实验")
    for c in ch["chapters"]:
        print(f"  第 {c['id']} 章 {c['title']}：{len(c['experiments'])} 个实验")
    for exp, cmds in PLAN.items():
        d = post(BASE + "/api/start", {"exp": exp})
        sid = d["session_id"]
        last = None
        for cmd in cmds:
            last = post(BASE + "/api/term", {"session_id": sid, "cmd": cmd})
        passed = bool(last and last.get("done"))
        ok_all = ok_all and passed
        nd = (len(last["milestones"]) if last else 0)
        md = sum(1 for m in (last["milestones"] if last else []) if m["ok"])
        print(f"{'✅' if passed else '❌'} {d['title']:16} 里程碑 {md}/{nd}")
    # 安全负例
    dd = post(BASE + "/api/start", {"exp": "1_1"})
    for bad in ["rm -rf /", "uname -s; echo hi", "ls $(echo hi)", "printf X > /tmp/x.txt"]:
        r = post(BASE + "/api/term", {"session_id": dd["session_id"], "cmd": bad})
        assert r.get("exit") is None, f"安全负例未拦截: {bad}"
    print("安全负例 4/4 拦截通过 ✅")
finally:
    stop(srv)
print("\n结论:", "全部 24 个项目里程碑通过 ✅" if ok_all else "存在未通过项 ❌")
if not ok_all:
    raise SystemExit(1)
