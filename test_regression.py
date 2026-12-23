"""Regression tests for the MOOC practice edition. Run with python3 test_regression.py."""
import concurrent.futures
import json
import os
from pathlib import Path
import signal
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request

import server
from benchmark import api, choose, endpoints, step
from test_support import launch, stop


def request(addr, path, **body):
    req = urllib.request.Request("http://" + addr + "api/" + path,
        data=json.dumps(body).encode() if body else None, headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.load(res)


def command(addr, exp):
    sid = request(addr, "start", exp=exp)["session_id"]
    return lambda cmd: request(addr, "term", session_id=sid, cmd=cmd)


class Regression(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server.ensure_tools()
        cls.tmp = tempfile.TemporaryDirectory(dir=Path.cwd())
        cls.env = dict(MINIOS_LAB_STATE=cls.tmp.name, TMPDIR=cls.tmp.name)
        cls.proc, cls.addr = launch(**cls.env)

    @classmethod
    def tearDownClass(cls):
        stop(cls.proc)
        remaining = list(Path(cls.tmp.name).glob("minios-*"))
        cls.tmp.cleanup()
        assert not remaining, remaining

    def test_build(self):
        cmd = command(self.addr,"2_5")
        self.assertNotEqual(cmd("make app")["exit"],0)
        cmd("cat Makefile")
        for change, ok in [("echo B > b.txt",False),("printf B > b.txt",True),
                           ("printf C > b.txt",False)]:
            self.assertFalse(cmd(change)["done"])
            self.assertEqual(cmd("make app")["exit"],0)
            self.assertEqual(cmd("cat app")["done"],ok)

    def test_ipc(self):
        for flag in ("-m","-q","-s"):
            r=command(self.addr,"7_4")("ipcs "+flag)
            self.assertFalse(r["done"])
            self.assertEqual(sum(m["ok"] for m in r["milestones"]),1)
        self.assertTrue(command(self.addr,"7_4")("ipcs")["done"])

    def test_custom_tmp(self):
        cmd=command(self.addr,"1_3")
        self.assertIn(self.tmp.name,cmd("pwd")["stdout"])
        self.assertTrue(cmd("ls -a")["done"])

    def test_state(self):
        p, second = launch(**self.env)
        try:
            request(self.addr,"state",reviews=[dict(run=100,review=None)],notes={"fd":dict(t="new",u=10)})
            r=request(second,"state",reviews=[dict(run=100,review=False)],notes={"fd":dict(t="old",u=5)})
            self.assertEqual(r["notes"]["fd"]["t"],"new")
            self.assertIs(r["reviews"][0]["review"],False)
            request(self.addr,"state",reviews=[dict(run=100,review=True)])
            def write(i):
                request([self.addr,second][i%2],"state",notes={str(i):dict(u=i,t="saved")})
            with concurrent.futures.ThreadPoolExecutor(4) as pool:
                list(pool.map(write,range(20)))
        finally:
            stop(p)
        p, addr=launch(**self.env)
        try:
            r=request(addr,"state")
            self.assertIs(r["reviews"][0]["review"],False)
            self.assertTrue(all(str(i) in r["notes"] for i in range(20)))
        finally:
            stop(p)

    def test_fd_pipe(self):
        r=api(self.addr,"start",lesson="fd")
        for action, expected in [("create",[0,0,0,0]),("parent_read3",[3,3,3,3]),
            ("child_read",[4,4,4,4]),("reopen",[4,4,0]),("child_read",[4,4,1])]:
            r=step(self.addr,r,action)
            self.assertEqual([d['offset'] for p in r['processes'] for d in p['fds']],expected)
        r=step(self.addr,r,"finish")
        self.assertTrue(r["passed"])
        self.assertEqual(r['evidence']['last_open_snapshot']['step'],5)
        r=api(self.addr,"start",lesson="pipe")
        for action in "read fill drain block_read write write close_writer read read finish".split():
            r=step(self.addr,r,action)
            if action=="fill":self.assertEqual(r["facts"]["write_errno"],11)
            if action=="close_writer":self.assertEqual(r["facts"]["unread"],5)
        self.assertTrue(r["passed"])
        self.assertTrue(r["evidence"]["blocking_observation"]["historical"])

    def test_cleanup(self):
        for lesson, action in zip(("process","fd","pipe","shell"),("create","create","block_read","prepare")):
            r=step(self.addr,api(self.addr,"start",lesson=lesson),action)
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                step(self.addr,dict(r,step=0),action)
            self.assertEqual(ctx.exception.code,409)
            ctx.exception.close()
            os.kill(r["engine_pid"],signal.SIGKILL)
            time.sleep(.1)
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                api(self.addr,"resume",session_id=r["session_id"])
            self.assertEqual(ctx.exception.code,410)
            ctx.exception.close()
            self.assertFalse(any(Path('/proc',str(p['pid'])).exists() for p in r['processes']))
        time.sleep(.1)
        fds=Path(f"/proc/{self.proc.pid}/fd")
        before=len(list(fds.iterdir()))
        for _ in range(100):
            r=step(self.addr,api(self.addr,"start",lesson="pipe"),"block_read")
            self.assertTrue(api(self.addr,"stop",session_id=r["session_id"])['cleanup']['verified'])
        time.sleep(.1)
        self.assertEqual(len(list(fds.iterdir())),before)

    def test_scene(self):
        r=step(self.addr,api(self.addr,"start",lesson="shell"),"prepare")
        r=step(self.addr,r,"run_challenge")
        good,bad=endpoints(r)
        reports=[r,step(self.addr,r,choose(good))]
        r=step(self.addr,api(self.addr,"start",lesson="shell"),"prepare")
        r=step(self.addr,r,"run_challenge")
        _,bad=endpoints(r)
        while r["step"]<80:r=step(self.addr,r,choose(bad))
        r=step(self.addr,r,"finish_limit")
        self.assertFalse(r["passed"])
        self.assertTrue(r["cleanup"]["verified"])
        reports.append(r)
        js=Path('static/scene.js').read_text()+"""
const assert=require('assert');
const [first,end,limited]=JSON.parse(require('fs').readFileSync(0,'utf8')).map(scene);
assert(first.includes('现场快照') && !first.includes('为什么关闭这个写端'));
assert(end.includes('为什么关闭这个写端') && end.includes('0 / 0 / 0'));
assert(limited.includes('终止前快照') && !limited.includes('undefined'));
"""
        subprocess.run(["node","-e",js],input=json.dumps(reports),text=True,check=True)

    def test_limits(self):
        self.assertEqual(server.run_cmd(["sleep","1"],self.tmp.name,timeout=.15)[2],-1)
        self.assertEqual(server.run_cmd(["head","-c","140000","/dev/zero"],self.tmp.name)[2],-1)


if __name__=="__main__":
    unittest.main(verbosity=2)
