"""Use a disposable lab service. Tests change course progress and browser preferences."""
from runner import Path,os,service,browser,tempfile
from playwright.sync_api import expect

def check(b,url,w,h):
    ctx=b.new_context(viewport=dict(width=w,height=h),locale="zh-CN")
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.set_default_timeout(6000)
    def visit(key,kind='lab'):
        p.goto(url+kind+'.html?exp='+key)
        p.wait_for_selector('#coach')
        if kind=='lab' and key!='3_1':p.wait_for_selector('#output .sys')
    def state(value,name=''):
        expect(p.locator('#coach')).to_have_attribute('data-state',value)
        assert p.locator('.lesson-head .unit-toggle').count()==1
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if name and os.getenv('SHOT_DIR'):
            p.screenshot(path=Path(os.environ['SHOT_DIR'])/f'{w}-coach-{name}.png')
    def command(cmd):
        p.fill('#input',cmd)
        with p.expect_response('**/api/term') as r:p.press('#input','Enter')
        return r.value.json()
    def live(text):
        with p.expect_response('**/api/live') as r:p.get_by_role('button',name=text,exact=True).click()
        return r.value.json()
    visit('1_1')
    state('ask','first')
    p.locator('.unit-toggle').click()
    command('unmae')
    state('help')
    expect(p.locator('#coach')).to_contain_text('uname')
    expect(p.locator('.friend-face:visible')).to_have_count(0)
    p.reload()
    p.wait_for_selector('#output .sys')
    expect(p.locator('.friend-face:visible')).to_have_count(0)
    p.locator('.unit-toggle').click()
    command('unmae')
    command('unmae')
    state('stuck','error')
    expect(p.locator('#coach')).to_contain_text('只取内核名')
    assert '请求失败' not in p.inner_text('#output')
    if w<=760:
        expect(p.locator('.terminal-coach')).to_be_visible()
        p.locator('.terminal-coach').click()
    else:p.locator('#coach-help').click()
    expect(p.locator('#instructions')).to_have_attribute('open','')
    assert not p.locator('#solution').evaluate('el=>el.open')
    command('uname -s')
    state('observe','progress')
    expect(p.locator('.terminal-coach')).to_be_hidden()
    assert command('cat /etc/os-release')['done']
    state('done','success')
    p.get_by_role('button',name='一定相同',exact=True).click()
    state('review','review')
    visit('2_5')
    p.wait_for_selector('.reading-switch')
    r=command('make app')
    assert r['exit'] and r['milestones'][0]['ok']
    state('observe','make')
    command('cat missing.txt')
    p.get_by_role('button',name='相关知识',exact=True).click()
    p.click('#coach-help')
    expect(p.locator('#instructions')).to_have_attribute('open','')
    expect(p.locator('#tips .tier').first).to_be_visible()
    assert not p.locator('#solution').evaluate('el=>el.open')
    state('help','hint')
    visit('3_1')
    p.click('#task > .go')
    state('help','seek')
    p.click('#coach-help')
    expect(p.locator('#guide')).to_be_visible()
    visit('fd','live')
    # Prediction and repair both use choose(0). Wait for the new question before choosing.
    p.wait_for_selector('.nav-lesson.active[data-exp="fd"]',state='attached')
    for sel in ['create','show(1)','choose(1)']:p.click('[data-do="'+sel+'"]')
    p.get_by_role('button',name='dup(fd)',exact=True).click()
    state('help','fd')
    p.click('#coach-help')
    expect(p.locator('#help details').first).to_have_attribute('open','')
    for sel in ['choose(1)','show(4)','choose(0)']:p.click('[data-do="'+sel+'"]')
    state('done')
    p.locator('[data-do="restart"]').first.click()
    state('ask')
    visit('pipe','live')
    live('读')
    state('observe','pipe')
    expect(p.locator('#coach')).to_contain_text('EAGAIN')
    p.click('#stop')
    state('stop')
    visit('shell','live')
    live('建立管道')
    r=live('开始随机排错')
    trace=r['evidence']['diagnostic_trace']
    targets={x['target'] for x in trace['readers']}
    writers=[x for x in trace['descriptors'] if x['pid']==r['engine_pid'] and x['access']=='write']
    good,bad=sorted(writers,key=lambda x:x['target'] not in targets)
    live('关闭 FD '+str(bad['fd']))
    state('help','shell')
    assert live('关闭 FD '+str(good['fd']))['passed']
    state('done')
    visit('10_4')
    p.click('.fill-command')
    p.press('#input','Enter')
    state('done','udp')
    for chapter in range(1,6):
        p.goto(url+'knowledge.html?ch='+str(chapter))
        expect(p.locator('.reading-coach')).to_contain_text('本章导读')
        entry=p.locator('.map-entry').first
        entry.locator('summary').click()
        expect(p.locator('.reading-coach')).to_contain_text(str(chapter)+'.1 阅读问题')
        if chapter==2:
            p.locator('.map-entry[data-lesson="3_2"] summary').click()
            expect(p.locator('.reading-coach')).to_contain_text('2.4 阅读问题')
            statebox=p.locator('.reading-coach')
            statebox.scroll_into_view_if_needed()
            if os.getenv('SHOT_DIR'):p.screenshot(path=Path(os.environ['SHOT_DIR'])/f'{w}-coach-knowledge.png')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert len(ctx.pages)==1 and not errors,errors
    print('PASS friends',w,flush=True)
    ctx.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,service(Path(tmp)/'service.log') as url,browser() as b:
        for w,h in [(1440,900),(1366,768),(390,844),(320,720)]:check(b,url,w,h)
