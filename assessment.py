"""Teaching evidence is separate from the lifetime of an engine."""
PROBES=dict(zip('3_1 3_2 3_3 4_3 4_4 5_1 5_3 6_1 6_2 7_5 8_1 8_4 9_2 9_3 10_1 10_3'.split(),
                'fd-types fd-io fd-io fork-exec zombie redirect pipe-eof signal-pending handler msg threads lock condition rwlock tcp byteorder'.split()))
SOURCES={'1_1':['uname','release'],'1_3':['pwd','ls'],'2_2':['readelf']*2,
 '2_4':['preview','build'],'3_1':['ls','probe'],'3_2':['links','probe'],
 '3_3':['head','probe'],'3_4':['stat','chmod'],'3_5':['ls','files'],
 '3_6':['ls','stat'],'5_3':['probe','pipeline'],'6_1':['kill','probe'],'7_4':['ipcs']*3}
def source(exp,parsed):
    kind,args=parsed[:2]
    if kind=='probe': return 'probe' if PROBES.get(exp)==args else None
    if kind=='shell': return 'pipeline'
    if kind!='cmd':return None
    cmd,*opts=args
    if cmd=='uname':return 'uname' if opts in ([],['-s'],['--kernel-name']) else None
    if cmd in ('cat','head','grep') and '/etc/os-release' in opts:return 'release'
    if cmd=='make':
        if opts in (['-n','app'],['app','-n'],['--dry-run','app'],['-n']):return 'preview'
        return 'build' if opts in ([],['app']) else None
    if cmd=='ls' and exp=='3_2':
        return 'links' if {'sample.txt','alias.txt'}<=set(opts) and any(x.startswith('-') and 'i' in x for x in opts) else None
    if cmd=='find' and opts and opts[0]=='.' and opts[1:] in (['-type','f','-maxdepth','1'],['-maxdepth','1','-type','f']):return 'files'
    if cmd=='find': return None
    return cmd

def assess(session,r):
    f=r['facts']; op=r['operation']; lesson=r['lesson']
    if not hasattr(session,'marks'):session.marks=set()
    seen=session.marks
    read=f.get('last_read') or {}
    if lesson=='shell':
        tasks=['建立管道','触发随机故障','现场修复并核验输出']
        if op=='prepare':seen.add(0)
        if op=='run_challenge':seen.add(1)
        if r['evidence'].get('challenge_repaired') and f['output'].strip()=='2' and f['exit_codes']==[0,0,0]:seen.add(2)
    elif lesson=='process':
        tasks=['创建子进程','观察退出后的 Z 态','回收并核验退出码']
        if op=='create':seen.add(0)
        if op=='exit' and r['phase']=='zombie':seen.add(1)
        if op=='reap' and f['reaped'] and f['exit_code']==7:seen.add(2)
    elif lesson=='fd':
        tasks = ['共享时父读并核对偏移', '共享时子读并核对偏移', '子重新打开后偏移归零', '独立后子读，父偏移不变']
        def offsets(snap):
            return [[d.get('offset') for d in proc['fds']] for proc in snap['processes']]
        pos = offsets(r)
        if len(pos) == 2:
            parent, child = pos
            if f['relationship'] == 'shared' and read.get('return', 0) > 0:
                if parent == child == [read.get('offset')]*2:
                    if op.startswith('parent_read'): seen.add(0)
                    if op.startswith('child_read'): seen.add(1)
            elif f['relationship'] == 'independent':
                prev = offsets(session.report)
                unchanged = len(prev) == 2 and parent == prev[0] and None not in parent
                if op == 'reopen' and unchanged and child == [0]:
                    seen.add(2)
                if (op.startswith('child_read') and unchanged and read.get('return', 0) > 0
                        and child == [read.get('offset')] and len(prev[1]) == 1
                        and prev[1][0] is not None and child[0] == prev[1][0] + read['return']):
                    seen.add(3)
            if any(None in line for line in pos):
                r['notice'] += ' 当前 fdinfo 证据不完整，请检查本机 /proc 读取条件。'
    else:
        tasks=['启动空管道读者','写入并唤醒读者','关闭写端','读到 EOF']
        if op=='block_read' and f['reader_active']:seen.add(0)
        if op=='write' and 0 in seen and read.get('data')=='HELLO' and not f['reader_active']:seen.add(1)
        if op=='close_writer':seen.add(2)
        if op=='read' and f['writers']==0 and read.get('return')==0:seen.add(3)
    r['goals']=[dict(label=t,ok=i in seen) for i,t in enumerate(tasks)]
    r['passed']=r['done'] and r['phase']!='step_limit' and len(seen)==len(tasks)

PROBES.update(dict(zip('6_3 7_6 8_5 9_4 10_4'.split(),'sigaction shm thread-mask sem udp'.split())))
SOURCES.update({'1_4':['ls','ticket'],'2_5':['failure','rule','build','product']})
