"""Exercise reader, command attribution, evidence and review on a fresh instance."""
import os,re,tempfile
from pathlib import Path
from runner import browser, service

def test(p,url):
    p.set_default_timeout(6500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def snap(name):
        if os.getenv('SHOT_DIR'):
            p.screenshot(path=Path(os.environ['SHOT_DIR'])/(name+'.png'))
    def command(cmd):
        if cmd is not None:p.fill('#input',cmd)
        with p.expect_response('**/api/term') as req:p.press('#input','Enter')
        return req.value.json()
    p.goto(url)
    p.wait_for_selector('#stat:text("0 / 35")')
    links=p.locator('.experiment-row').evaluate_all('rows=>Object.fromEntries(rows.map(x=>[x.innerText.trim().split(/\\s/)[0],x.href]))')
    assert len(links)==35
    p.goto(links['3.4'])
    p.click('.fill-command')
    result=command(None)
    p.wait_for_selector('#review')
    snap('threads')
    assert '独立完成' not in p.inner_text('#review')
    assert '预置命令' in p.inner_text('#review') and '复盘未答' in p.inner_text('#review')
    rows=re.findall(r'^(main|worker)\s+(\d+)\s+(\d+)',result['stdout'],re.M)
    assert len(rows)==2 and rows[0][1]==rows[1][1] and rows[0][2]!=rows[1][2],rows
    p.get_by_role('button',name='不能',exact=True).click()
    assert '复盘待复习' in p.inner_text('#review')
    snap('review')
    p.goto(links['1.4'])
    p.wait_for_selector('#output .sys')
    for cmd in ['make app','cat Makefile','echo B > b.txt','make app','cat app','wc -c app']:
        r=command(cmd)
    assert r['stdout'].split()==['3','app'] and not r['done']
    p.wait_for_selector('#output:has-text("长度为 3")')
    for cmd in ['printf B > b.txt','make app','wc -c app']:
        r=command(cmd)
    assert r['stdout'].split()==['2','app'] and not r['done']
    p.wait_for_selector('#output:has-text("长度为 2")')
    snap('bytes')
    assert command('cat app')['done']
    p.wait_for_selector('#review')
    assert '预置命令' not in p.inner_text('#review')
    p.goto(links['5.3'])
    p.click('.fill-command')
    tcp=command(None)
    fds=re.search(r'listen_fd=(\d+); connected_fd=(\d+)',tcp['stdout'])
    assert tcp['done'] and fds and fds[1]!=fds[2]
    p.wait_for_selector('#review')
    snap('tcp')
    p.goto(links['4.4'])
    def live(action):
        with p.expect_response(lambda res:res.url.endswith('/api/live') and
                               res.request.post_data_json.get('op')=='step') as reply:
            p.get_by_role('button',name=action,exact=True).click()
        result=reply.value.json()
        print(action,result['step'],result['facts']['unread'],result['passed'],flush=True)
        return result
    for action in ['创建阻塞读者','写 HELLO','关闭写端','读','结束实验']:
        failed=live(action)
    assert failed['done'] and not failed['passed'] and failed['cleanup']['verified']
    p.wait_for_selector('#phase:text("未通过")')
    assert '还缺少' in p.inner_text('#notice')
    snap('shortcut')
    p.click('#restart')
    p.wait_for_selector('#phase:text("第 0 步")')
    sequence=['读','创建阻塞读者','写 HELLO','写 HELLO','关闭写端','读','读','结束实验']
    assert p.text_content('#steps-text')==' → '.join(sequence)
    for i,action in enumerate(sequence,1):
        r=live(action)
        assert r['session_id']!=failed['session_id']
        if i==1:assert r['facts']['last_read']['errno']==11
        if i==5:
            assert r['facts']['unread']==5 and not r['facts']['writers']
            p.wait_for_selector('#phase:text("第 5 步")')
            snap('buffer')
        if i==6:assert r['facts']['last_read']['return']==5
        if i==7:assert r['facts']['last_read']['return']==0
    assert r['passed'] and r['cleanup']['verified'] and all(g['ok'] for g in r['goals'])
    p.wait_for_selector('#review')
    snap('pipe')
    print('PASS pipe negative and positive, TCP descriptors',flush=True)
    for number,href in links.items():
        p.goto(href)
        p.wait_for_selector('.reading-switch')
        live=p.locator('#stop')
        before=p.url
        for turn in range(2 if number=='3.4' else 1):
            p.locator('.quick-link').click()
            p.wait_for_selector('#quick-reading')
            p.click('.expand-reading')
            p.wait_for_selector('.reading-dialog[open]')
            assert number in p.inner_text('.reading-dialog header')
            if number=='3.4':snap('knowledge')
            if turn:p.keyboard.press('Escape')
            else:p.click('.reading-dialog header button')
            p.wait_for_selector('.reading-dialog',state='hidden')
            assert p.url==before and len(p.context.pages)==1
        if live.is_visible():
            live.click()
            live.wait_for(state='hidden')
        assert not errors,(number,errors)
        print('reader OK',number,flush=True)
    print('PASS evidence, wrong first answer, byte count and 35 readers',flush=True)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp, service(Path(tmp)/'service.log') as url, browser() as b:
        test(b.new_page(viewport={'width':1366,'height':768}),url)
