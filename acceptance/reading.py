"""Integrated reading on 2.5. Only run against an isolated practice instance."""
from pathlib import Path
import tempfile, os
from runner import browser, service
from playwright.sync_api import expect

def audit(b, url, width, height):
    c=b.new_context(viewport=dict(width=width,height=height),locale='zh-CN')
    p=c.new_page()
    starts=[]; errors=[]
    p.on('pageerror',lambda e:errors.append(e.message))
    p.on('response',lambda r:starts.append(r.status) if r.url.endswith('/api/start') else None)
    p.set_default_timeout(5000)
    def shot(name):
        if os.getenv('SHOT_DIR'):
            p.screenshot(path=Path(os.environ['SHOT_DIR'])/f'{width}-{name}.png')
    def click(name):
        p.get_by_role('button',name=name,exact=True).click()
    def term(text):
        p.fill('#input',text)
        with p.expect_response('**/api/term') as res:
            p.press('#input','Enter')
        return res.value.json()
    p.goto(url+'lab.html?exp=3_3')
    p.wait_for_selector('#output .sys')
    assert not term('head -c 2 sample.txt')['done']
    p.wait_for_selector('.output .out')
    assert 'AB' in p.inner_text('#output')
    p.fill('#input','head -c 1 sample.txt')
    p.click('#log-link')
    p.fill('#note','偏移属于 OFD')
    p.wait_for_selector('.note-panel .muted:text("已保存到本机")')
    p.click('#log-link')
    text=p.inner_text('#output')
    task_scroll=p.locator('#task-panel .lesson-body').first.evaluate('el=>el.scrollTop')
    expect(p.get_by_role('button',name='相关知识',exact=True)).to_have_count(1,timeout=1500)
    click('相关知识')
    expect(p.locator('#quick-reading')).to_contain_text('dup(fd)')
    assert len(c.pages)==1 and p.input_value('#input')=='head -c 1 sample.txt'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    shot('quick')
    for method in ['button','escape','back']:
        click('展开完整知识点')
        p.wait_for_selector('dialog[open] #k-offset')
        box=p.locator('dialog #k-offset').bounding_box()
        assert 0<box['y']<height*.6,box
        assert p.locator('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
        shot('full')
        click('文件对象')
        assert 0<p.locator('dialog #k-file-model').bounding_box()['y']<height*.7
        if method=='escape':p.keyboard.press('Escape')
        elif method=='back':p.go_back()
        else:click('返回 2.5 实验')
        p.wait_for_selector('dialog[open]',state='hidden')
        p.wait_for_selector('#task',state='visible')
        assert p.inner_text('#output')==text
        assert p.input_value('#input')=='head -c 1 sample.txt'
        assert p.input_value('#note')=='偏移属于 OFD'
        assert p.locator('#milestones .done').count()==1
        assert len(c.pages)==1 and starts==[200]
        assert abs(p.locator('#task-panel .lesson-body').first.evaluate('el=>el.scrollTop')-task_scroll)<2
        click('相关知识')
    click('实验任务')
    p.wait_for_selector('#task')
    click('查看知识点')
    p.wait_for_selector('#quick-reading')
    p.click('#log-link')
    expect(p.locator('#note')).to_be_focused()
    click('相关知识')
    p.wait_for_selector('#quick-reading')
    assert term('python3 tools/lab_probe.py fd-io')['done']
    p.wait_for_selector('#review')
    expect(p.locator('#review')).to_be_in_viewport()
    assert starts==[200] and len(c.pages)==1
    p.goto(url+'knowledge.html?ch=2')
    assert p.locator('.lesson-card').count()==9 and p.locator('.experiment-links a').count()==9
    p.goto(url+'lab.html?exp=3_2')
    p.wait_for_selector('#output .sys')
    p.click('#knowledge .quick-link')
    expect(p.locator('#quick-reading')).to_contain_text('inode')
    p.click('.expand-reading')
    expect(p.locator('.reading-dialog')).to_be_visible()
    p.keyboard.press('Escape')
    expect(p.locator('.reading-dialog')).to_be_hidden()
    assert len(c.pages)==1
    assert not errors,errors
    print('PASS',width,'single session, task scroll, note, input, history, Esc, progress, standalone and 2.4',flush=True)
    c.close()
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp, service(Path(tmp)/'service.log') as url, browser() as b:
        for w,h in [(1366,768),(1280,720),(390,844),(320,720)]:audit(b,url,w,h)
