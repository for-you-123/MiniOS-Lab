"""Run inside a fresh extraction. No existing server required."""
import json,os,signal,subprocess as sp,sys,time,urllib.request as u,urllib.error as err
from pathlib import Path
import server
if not __debug__: raise RuntimeError("不要使用 -O，验收依赖断言")
server.ensure_tools()
from test_support import launch, stop
p,addr=launch(0)
def call(url,**data):
    req=u.Request('http://'+addr+'api/'+url,data=json.dumps(data).encode(),headers={'Content-Type':'application/json'})
    with u.urlopen(req,timeout=12) as res:return json.load(res)
def start(k):return call('live',op='start',lesson=k)
def step(r,a):return call('live',op='step',session_id=r['session_id'],step=r['step'],action=a)
def run(k,actions,expect):
    r=start(k)
    for a in actions.split():r=step(r,a)
    assert r['done'] and r['passed']==expect and r['cleanup']['verified'],r
    print(k,actions,'passed=',expect)
try:
    q,address=launch(addr.split(':')[-1].strip('/'));assert address!=addr;stop(q)
    print('port conflict fallback OK')
    import re
    _gtext=Path('static/guide.js').read_text(encoding='utf-8')
    guide=json.loads(_gtext.split('=',1)[1].split(';\n',1)[0])
    cs=json.load(u.urlopen('http://'+addr+'api/chapters'))['chapters']
    assert len(cs)==5 and len(guide)==35
    assert [len(c['experiments']) for c in cs]==[4,9,8,10,4]
    assert set(guide)==set(server.PROJECTS)|set(server.DEEP_PROJECTS)
    assert len(server.PROJECTS)==31 and len(server.DEEP_PROJECTS)==4
    for ch in cs:
        assert [x['id'] for x in ch['experiments']] == server.ROUTES[ch['id']-1].split()
        assert [x['rank'] for x in ch['experiments'][:3]]==[0,1,2]
        for x in ch['experiments']:
            k=x['id']
            assert x['type'] in ('term','live')
            lesson=guide[k]
            assert set(lesson)=={'hint1','hint2','quiz','correct','wrong','steps'} and all(lesson.values())
            if x['type']=='live':continue
            sid=call('start',exp=k)['session_id']
            ticket=''
            for i,cmd in enumerate(lesson['steps'].splitlines()):
                r=call('term',session_id=sid,cmd=cmd.replace('.ticket-本轮编号',ticket))
                if k=='1_4' and i==0:ticket=re.search(r'\.ticket-[a-f0-9]{6}',r['stdout'])[0]
                if k=='2_5' and i==0:assert r['exit']!=0 and r['milestones'][0]['ok']
            assert r['done'],(k,r)
            print(k,'OK')
    for exp,cmds in [('1_1',['echo Linux','echo NAME=demo']),('2_4',['make app']),('3_5',['find . -type f']),('3_2',['python3 tools/lab_probe.py fd-io'])]:
        sid=call('start',exp=exp)['session_id']
        for c in cmds:assert not call('term',session_id=sid,cmd=c)['done']
        print('negative OK',exp)
    run('pipe','finish',False)
    run('fd','create finish',False)
    run('shell','prepare run_normal',False)
    run('process','create exit reap',True)
    run('fd','create parent_read3 child_read reopen child_read finish',True)
    # Keep the previous shortcut as a negative control, even if the final read sees EOF.
    for actions in ('block_read write close_writer read finish',
                    'read block_read write close_writer read finish',
                    'block_read write write close_writer read read finish',
                    'read block_read write write close_writer read finish',
                    'read block_read write write close_writer drain read finish'):
        run('pipe',actions,False)
    run('pipe','read block_read write write close_writer read read finish',True)
    for i in range(6):
        r=start('shell')
        assert call('live',op='resume',session_id=r['session_id'])['engine_pid']==r['engine_pid']
        r=step(step(r,'prepare'),'run_challenge')
        t=r['evidence']['diagnostic_trace'];pid=r['engine_pid']
        writers=[x for x in t['descriptors'] if x['pid']==pid and x['access']=='write']
        assert len(writers)==2
        readers={x['target'] for x in t['readers']}
        good,bad=sorted(writers,key=lambda d:d['target'] not in readers)
        assert good['target'] in readers and bad['target'] not in readers
        def choose(d):return 'choose_%s_%s'%(pid,d['fd'])
        wrong=step(r,choose(bad))
        assert not wrong['done'] and os.readlink('/proc/%s/fd/%s'%(pid,bad['fd']))==bad['target']
        solved=step(wrong,choose(good))
        assert solved['passed'] and solved['cleanup']['verified'] and solved['engine_pid']==pid
        print('shell',pid,'writers',[x['fd'] for x in writers],'correct',good['fd'],'output',solved['facts']['output'].strip(),'cleanup OK')
        if os.getenv('REPLAY_FILE'):
            for snap in (r,wrong,solved):snap.pop('session_id',None)
            Path(os.environ['REPLAY_FILE']).write_text(json.dumps([r,wrong,solved],ensure_ascii=False))
finally:stop(p)
