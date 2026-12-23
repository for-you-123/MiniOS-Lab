"""Two fixed fault locations, variable FD numbers. All timings include local HTTP."""
import argparse
import json
import os
import platform
import statistics
import time
import urllib.request
from pathlib import Path
from test_support import launch, stop


def api(addr, op, **params):
    req = urllib.request.Request("http://" + addr + "api/live",
        data=json.dumps(dict(op=op, **params)).encode(),
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=12) as resp:
        return json.load(resp)


def step(addr, r, action):
    return api(addr, "step", session_id=r["session_id"], step=r["step"], action=action)


def endpoints(r):
    t = r["evidence"]["diagnostic_trace"]
    writers = [d for d in t["descriptors"] if d["pid"] == r["engine_pid"] and d["access"] == "write"]
    readers = {d["target"] for d in t["readers"]}
    assert len(writers) == 2
    good, other = sorted(writers, key=lambda d: d["target"] not in readers)
    assert good["target"] in readers and other["target"] not in readers
    return good, other


def choose(d):
    return "choose_%d_%d" % (d["pid"], d["fd"])


def measure(addr, position):
    r = step(addr, api(addr, "start", lesson="shell"), "prepare")
    pids = [p["pid"] for p in r["processes"]]
    assert len(pids) == 4
    start = time.perf_counter_ns()
    r = step(addr, r, "run_challenge")
    wait = (time.perf_counter_ns()-start)/1e6
    t = r["evidence"]["diagnostic_trace"]
    good, bad = endpoints(r)
    assert good["target"] == r["facts"]["pipes"][position-1]
    assert t["upstream_exits"] == [True, position == 2]
    for d in t["descriptors"]:
        assert os.readlink("/proc/%d/fd/%d" % (d["pid"], d["fd"])) == d["target"]
    wrong = step(addr, r, choose(bad))
    assert not wrong["done"] and not wrong["passed"]
    assert [p["pid"] for p in wrong["processes"]] == pids
    for d in (good, bad):
        assert os.readlink("/proc/%d/fd/%d" % (d["pid"], d["fd"])) == d["target"]
    start = time.perf_counter_ns()
    result = step(addr, wrong, choose(good))
    repair = (time.perf_counter_ns()-start)/1e6
    assert result["passed"] and result["cleanup"]["verified"]
    assert result["engine_pid"] == pids[0] and result["facts"]["output"].strip() == "2"
    assert result["facts"]["exit_codes"] == [0,0,0]
    assert not any(Path(f"/proc/{pid}").exists() for pid in pids)
    return dict(wait_ms=round(wait,3), repair_ms=round(repair,3), fd=good["fd"],
                confirmed=next(x["confirmed"] for x in t["readers"] if x["target"]==good["target"]))


def main():
    if not __debug__:
        raise RuntimeError("run without -O")
    parser = argparse.ArgumentParser()
    parser.add_argument("--rounds", type=int, default=30)
    args = parser.parse_args()
    if args.rounds < 1:
        parser.error("rounds >= 1")
    report = dict(kernel=platform.release(), machine=platform.machine(), python=platform.python_version(), cases=[])
    for position in (1,2):
        p, addr = launch(MINIOS_TEST_CHALLENGE_PIPE=str(position))
        try:
            rows = [measure(addr,position) for _ in range(args.rounds)]
            summary = {k:statistics.median(x[k] for x in rows) for k in ("wait_ms","repair_ms")}
            report["cases"].append(dict(position=position, passed=len(rows), medians=summary, samples=rows))
        finally:
            stop(p)
    print(json.dumps(report,indent=2))


if __name__ == "__main__":
    main()
