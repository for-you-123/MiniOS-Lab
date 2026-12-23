"""Complete all lessons using the actual browser UI in a disposable service."""
from runner import ROOT, browser, service, json, re, tempfile, Path

def complete(p,url):
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda e:errors.append(e.text) if e.type=='error' else None)
    p.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
    p.set_default_timeout(9000)
    p.goto(url)
    p.wait_for_selector('.experiment-row')
    assert p.inner_text('#stat')=='0 / 35','Use a fresh, isolated test service'
    links=p.locator('.experiment-row').evaluate_all('rows=>rows.map(a=>a.href)')
    assert len(set(links))==35
    steps=json.loads((ROOT/'static/guide.js').read_text(encoding='utf8').split('=',1)[1].split(';\n',1)[0])
    def command(text,endpoint='term'):
        p.fill('#input',text)
        with p.expect_response('**/api/'+endpoint) as reply:
            p.press('#input','Enter')
        return reply.value.json()
    def live(label):
        p.wait_for_selector('#actions button')
        with p.expect_response(lambda res: res.url.endswith('/api/live') and
                               res.request.post_data_json.get('op')=='step') as reply:
            p.get_by_role('button',name=label,exact=True).click()
        return reply.value.json()
    def seek():
        command('ls -ld sample.txt logs/ /dev/null /dev/zero','seek')
        p.wait_for_selector('#info b:text("4 / 4")')
        for i,x in enumerate([1,3,2,2]):
            p.select_option('#f'+str(i),index=x)
        for i in range(5):
            if i==1:p.fill('#code','pos = lseek(fd, 0, SEEK_SET);')
            if i==2:
                p.wait_for_selector('#log:text("DEF")')
                p.select_option('#condition',index=2)
            if i==3:p.select_option('#errno',index=2)
            if i==4:
                for j,n in enumerate([3,4,100]):p.fill('#q'+str(j),str(n))
            p.click('#task > .go')
            if i<4:p.click('#advance button')
    def guided_fd():
        for sel in ['create','show(1)','choose(1)','choose(1)','show(4)','choose(0)']:
            p.click('[data-do="'+sel+'"]')
        p.wait_for_selector('#status:text("实验已完成")')
    def shell():
        live('建立管道')
        r=live('开始随机排错')
        t=r['evidence']['diagnostic_trace']
        own=[x for x in t['descriptors'] if x['pid']==r['engine_pid'] and x['access']=='write']
        targets={x['target'] for x in t['readers']}
        good,bad=sorted(own,key=lambda x:x['target'] not in targets)
        wrong=live('关闭 FD '+str(bad['fd']))
        assert not wrong['done'] and wrong['engine_pid']==r['engine_pid']
        solved=live('关闭 FD '+str(good['fd']))
        assert solved['facts']['output'].strip()=='2' and solved['facts']['exit_codes']==[0,0,0]
        return solved
    for href in links:
        k=href.split('=')[-1]
        p.goto(href)
        p.wait_for_selector('.nav-lesson.active')
        if k=='3_1':seek()
        elif k=='fd':guided_fd()
        elif k in ('pipe','shell','process'):
            if k=='shell':r=shell()
            else:
                actions=['创建子进程','让子进程退出','回收子进程(waitpid)'] if k=='process' else steps[k]['steps'].split(' → ')
                for label in actions:r=live(label)
            assert r['passed'] and r['cleanup']['verified'],(k,r['operation'],r['phase'],r['goals'])
        else:
            p.wait_for_selector('#output .sys')
            ticket=''
            for text in steps[k]['steps'].splitlines():
                r=command(text.replace('.ticket-本轮编号',ticket))
                if k=='1_4' and not ticket:ticket=re.search(r'\.ticket-[a-f0-9]{6}',r['stdout'])[0]
            assert r['done'],k
        p.wait_for_selector('.nav-lesson.active .complete')
        if k not in ('3_1','fd'):
            p.locator('#review button').filter(has_text=steps[k]['correct']).first.click()
            p.wait_for_selector('#review p:text("正确。")')
        if k=='1_1':
            p.click('#log-link')
            p.fill('#note','内核与发行版 · 验收笔记')
            p.wait_for_selector('.note-panel .muted:text("已保存到本机")')
            p.reload()
            p.wait_for_selector('#output .sys')
            assert p.input_value('#note')=='内核与发行版 · 验收笔记'
        assert not errors,errors
        print(k,'PASS',flush=True)
    p.goto(url)
    p.wait_for_selector('#stat:text("35 / 35")')
    assert '验收笔记' in p.inner_text('#notes-box')
    assert p.locator('.experiment-row[data-done=true]').count()==35
    assert not errors,errors
    print('35/35, progress, notes, console and HTTP OK')

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp, service(Path(tmp)/'service.log') as url, browser() as b:
        complete(b.new_page(viewport={'width':1366,'height':768}),url)
