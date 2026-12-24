"""Only run on an isolated service. Writes lab progress and example notes."""
from runner import browser,service,Path,os,tempfile
from playwright.sync_api import expect
import re

def check(b,url,w,h):
    c=b.new_context(viewport={'width':w,'height':h},locale='zh-CN')
    p=c.new_page()
    p.set_default_timeout(4800)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.message))
    def click(t):
        p.get_by_role('button',name=t,exact=True).click()
    def fit(name):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        if os.getenv('SHOT_DIR'):
            p.screenshot(path=Path(os.environ['SHOT_DIR'])/f'{w}-{name}.png')
    def live(t):
        with p.expect_response('**/api/live') as resp:click(t)
        return resp.value.json()
    p.goto(url)
    p.wait_for_selector('.experiment-row')
    assert p.locator('.unit-entry a').count()==3
    assert p.request.get(url+'friends.png').headers['content-type']=='image/png'
    p.wait_for_load_state('networkidle')
    fit('home')
    click('隐藏伙伴')
    expect(p.locator('.friend-face:visible')).to_have_count(0)
    p.reload()
    expect(p.locator('.friend-face:visible')).to_have_count(0)
    click('显示伙伴')
    expect(p.locator('.unit-entry .friend-face:visible')).to_have_count(3)
    p.locator('.unit-entry a').first.click()
    p.wait_for_selector('#prediction')
    p.wait_for_selector('.reading-switch')
    fit('first')
    p.locator('.unit-nav a').nth(1).click()
    p.wait_for_selector('.reading-switch')
    click('已退出')
    click('相关知识')
    click('展开完整知识点')
    p.wait_for_selector('dialog[open] #read-4_4')
    click('返回 3.2 实验')
    click('填入观察命令 · zombie')
    with p.expect_response('**/api/term') as resp:p.press('#input','Enter')
    r=resp.value.json()
    assert r['done']
    pid=re.search(r'child=(\d+)',r['stdout'])[1]
    expect(p.locator('#exit-snapshot')).to_contain_text(pid)
    expect(p.locator('#exit-snapshot')).to_contain_text('Z')
    expect(p.locator('#exit-snapshot')).to_contain_text('已回收')
    fit('exit')
    click('追加退出记录到笔记')
    expect(p.locator('#note')).to_be_focused()
    assert pid in p.input_value('#note')
    p.wait_for_selector('.note-panel .muted:text("已保存到本机")')
    click('实验任务')
    p.wait_for_selector('#task')
    p.locator('.unit-nav a').nth(2).click()
    p.wait_for_selector('.reading-switch')
    a=live('创建子进程')
    assert a['facts']['child_pid']>0
    child=str(a['facts']['child_pid'])
    click('相关知识')
    expect(p.locator('#quick-reading')).to_contain_text('WNOHANG')
    click('实验任务')
    p.wait_for_selector('#actions button')
    a=live('非阻塞等待(WNOHANG)')
    assert a['facts']['wait_nonblock']==0 and str(a['facts']['child_pid'])==child
    expect(p.locator('#life-track')).to_contain_text('返回 0')
    z=live('让子进程退出')
    assert z['phase']=='zombie'
    expect(p.locator('#life-track')).to_contain_text('Z')
    expect(p.locator('#life-track')).to_contain_text(child)
    fit('zombie')
    p.reload()
    p.wait_for_selector('.reading-switch')
    expect(p.locator('#life-track')).to_contain_text(child)
    d=live('回收子进程(waitpid)')
    assert d['passed'] and d['facts']['exit_code']==7 and d['cleanup']['verified']
    expect(p.locator('#life-track')).to_contain_text('已回收')
    fit('done')
    click('独立排错')
    p.wait_for_selector('#diagnosis[open]')
    fit('diagnose')
    for i in range(2):
        rows=p.locator('#diagnosis tbody tr').all_text_contents()
        owner=p.locator('#case-parent').inner_text()
        expected=[i for i,t in enumerate(rows) if owner in t and 'Z' in t]
        assert len(expected)==1,(owner,rows)
        radios=p.locator('#diagnosis input[name=child]')
        radios.nth((expected[0]+1)%len(rows)).check()
        p.locator('#diagnosis select').select_option('wait')
        click('验证方案')
        expect(p.locator('#diagnosis-result')).to_have_class('bad')
        radios.nth(expected[0]).check()
        p.locator('#diagnosis select').select_option('signal')
        click('验证方案')
        expect(p.locator('#diagnosis-result')).to_contain_text('信号')
        radios.nth(expected[0]).check()
        p.locator('#diagnosis select').select_option('wait')
        click('验证方案')
        expect(p.locator('#diagnosis-result')).to_contain_text('诊断正确')
        fit('solved')
        if not i:click('换一个现场')
    p.keyboard.press('Escape')
    click('记录到笔记')
    expect(p.locator('#note')).to_be_focused()
    assert child in p.input_value('#note') and 'undefined' not in p.input_value('#note')
    p.wait_for_selector('.note-panel .muted:text("已保存到本机")')
    click('实验任务')
    p.locator('#restart').click()
    p.wait_for_selector('#actions button')
    expect(p.locator('#life-track')).not_to_contain_text(child)
    click('结束会话')
    expect(p.locator('#status')).to_contain_text('会话已释放')
    expect(p.locator('#life-track')).to_have_count(0)
    assert len(c.pages)==1 and not errors,errors
    p.goto(url)
    expect(p.locator('#stat')).to_have_text('2 / 35')
    print('PASS',w,'mascots, snapshot',pid,'live',child,'refresh, waitpid, quiz, repeat and cleanup',flush=True)
    c.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,service(Path(tmp)/'service.log') as url,browser() as b:
        for w,h in [(1440,900),(1366,768),(390,844),(320,720)]:check(b,url,w,h)
