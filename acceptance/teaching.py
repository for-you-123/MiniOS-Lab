"""Run on a fresh, isolated service only. Writes test notes and completes three labs."""
from runner import browser, service, tempfile, Path, os
from playwright.sync_api import expect

def run(browser,url,w,h):
    c=browser.new_context(viewport=dict(width=w,height=h),locale='zh-CN')
    p=c.new_page()
    p.set_default_timeout(4500)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    def visit(path):
        p.goto(url+path)
        p.wait_for_selector('.online',state='attached')
    def shot(name):
        if os.getenv('SHOT_DIR'):
            p.screenshot(path=Path(os.environ['SHOT_DIR'])/f'{w}-{name}.png')
    def click(t):
        p.get_by_role('button',name=t,exact=True).click()
    def enter(cmd):
        p.fill('#input',cmd)
        with p.expect_response('**/api/term') as res:
            p.press('#input','Enter')
        return res.value.json()
    def fit():
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.url
    for id,n,title,commands in [
      ('2_5','1.4','printf',['make app','cat Makefile','printf B > b.txt','make app','cat app']),
      ('3_6','2.9','%s',['ls -li sample.txt',"stat -c '%F %s' sample.txt"]),
      ('2_4','1.3','make -n',['make -n app','make app'])]:
        visit('lab.html?exp='+id)
        p.wait_for_selector('#output .sys')
        assert '校园在线评测系统' not in p.inner_text('body')
        p.wait_for_selector('.task-list li')
        assert p.locator('.task-list li').count()>=2
        assert not p.locator('#solution').evaluate('el=>el.open')
        fit()
        shot(n+'task')
        p.fill('#input','保留这行草稿')
        text=p.inner_text('#output')
        click('相关知识')
        expect(p.locator('#quick-reading')).to_contain_text(title)
        shot(n+'learn')
        click('展开完整知识点')
        p.wait_for_selector('dialog.reading-dialog[open]')
        assert n in p.inner_text('.reading-layout nav [aria-pressed=true]')
        shot(n+'chapter')
        p.keyboard.press('Escape')
        p.wait_for_selector('#task')
        assert p.input_value('#input')=='保留这行草稿'
        p.click('#instructions summary')
        p.wait_for_selector('#tips details')
        assert not p.is_visible('#steps-text')
        p.click('#log-link')
        p.fill('#note','我用 '+title+' 验证了结果 <b>笔记</b>')
        p.wait_for_selector('.note-panel .muted:text("已保存到本机")')
        p.click('.note-panel .all-notes')
        p.wait_for_selector('#notebook[open]')
        p.fill('#notebook input',n)
        expect(p.locator('#notebook .note-item')).to_have_count(1)
        assert not p.locator('#notebook .note-item pre b').count()
        p.fill('#notebook input',title)
        expect(p.locator('#notebook .note-item')).to_have_count(1)
        p.fill('#notebook input','')
        p.select_option('#notebook select',n[0])
        assert n in p.inner_text('#notebook .note-item:first-child')
        shot(n+'notes')
        p.locator('#notebook .note-item').first.get_by_text('回到当前实验').click()
        p.wait_for_selector('#notebook',state='hidden')
        expect(p.locator('#note')).to_be_focused()
        click('实验任务')
        p.wait_for_selector('#task')
        assert p.inner_text('#output')==text and len(c.pages)==1
        for cmd in commands:
            result=enter(cmd)
            if cmd=='printf B > b.txt':
                expect(p.locator('#output')).to_contain_text('已写入')
            if cmd=='ls -li sample.txt':
                expect(p.locator('#output')).to_contain_text('组名')
        assert result['done'],result
        p.wait_for_selector('#review')
        if n=='2.9':
            click('12 字节。长度在组名 dev 后面')
            expect(p.locator('#review')).to_contain_text('正确。')
        fit()
    visit('')
    expect(p.locator('.chapter-head .chapter-study')).to_have_count(5)
    p.fill('#noteq','1.4')
    expect(p.locator('#notes-box .note-item')).to_have_count(1)
    p.locator('#notes-box .note-item a').first.click()
    expect(p.locator('#note')).to_be_focused()
    assert 'printf' in p.input_value('#note')
    for ch,size in enumerate([4,9,8,10,4],1):
        visit('knowledge.html?ch='+str(ch))
        expect(p.locator('#lesson-map details')).to_have_count(size)
        assert '后续将' not in p.inner_text('body')
        fit()
    for path in ['lab.html?exp=1_1','lab.html?exp=3_1','live.html?exp=fd','live.html?exp=pipe','reference.html']:
        visit(path)
        click('我的笔记')
        p.wait_for_selector('#notebook[open]')
        expect(p.locator('#notebook .note-item')).to_have_count(3)
        fit()
        p.keyboard.press('Escape')
        p.wait_for_selector('#notebook',state='hidden')
        assert '校园在线评测系统' not in p.inner_text('body')
    assert not errors,errors
    print('PASS',w,'3 lessons, reading, hints, command runs, notes, chapter maps and navigation',flush=True)
    c.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as d,service(Path(d)/'service.log') as url,browser() as b:
        for w,h in [(1366,768),(390,844),(320,720)]:
            run(b,url,w,h)
