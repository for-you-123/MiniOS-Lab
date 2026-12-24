"""3.1 independent browser checks. Use a disposable instance only."""
from runner import browser, service, tempfile, Path, os, re
from playwright.sync_api import expect

def run(b,url,width,height,choice):
    c=b.new_context(viewport=dict(width=width,height=height),locale='zh-CN')
    p=c.new_page()
    p.set_default_timeout(4000)
    errors=[]
    p.on('pageerror',lambda error:errors.append(error.message))
    def click(name):
        p.get_by_role('button',name=name,exact=True).click()
    def shot(name):
        if os.getenv('SHOT_DIR'):
            p.screenshot(path=Path(os.environ['SHOT_DIR'])/f'{width}-{name}.png')
    def probe():
        with p.expect_response('**/api/term') as resp:
            p.press('#input','Enter')
        data=resp.value.json()
        assert data['done']
        a,b=re.search(r'fork_pid=(\d+); exec_pid=(\d+)',data['stdout']).groups()
        assert a==b
        return a
    p.goto(url+'lab.html?exp=4_3')
    p.wait_for_selector('#output .sys')
    assert p.locator('#prediction').count()==1
    p.wait_for_selector('.reading-switch')
    click('实验笔记')
    p.fill('#note','我的原笔记')
    p.wait_for_selector('.note-panel .muted:text("已保存到本机")')
    click('实验任务')
    p.wait_for_selector('#task')
    if choice:click(choice)
    shot('task')
    click('填入观察命令 · fork-exec')
    click('相关知识')
    p.wait_for_selector('#quick-reading')
    assert '文件偏移' not in p.inner_text('#quick-reading')
    expect(p.locator('#quick-reading')).to_contain_text('waitpid')
    shot('read')
    click('展开完整知识点')
    p.wait_for_selector('dialog[open] #read-4_3')
    click('返回 3.1 实验')
    p.wait_for_selector('#task')
    expect(p.locator('#input')).to_have_value('python3 tools/lab_probe.py fork-exec')
    orig=probe()
    expect(p.locator('#pid-evidence')).to_contain_text(orig)
    expect(p.locator('#pid-evidence')).to_contain_text('未预测' if not choice else '预测一致' if choice=='保持不变' else '与预测不同')
    assert '独立完成' not in p.inner_text('#review')
    assert p.input_value('#note')=='我的原笔记'
    shot('observed')
    click('不，0 表示正在执行子进程分支')
    expect(p.locator('.pid-concept')).to_contain_text('正确。')
    p.locator('#pid-check').scroll_into_view_if_needed()
    click('核对判断')
    expect(p.locator('#pid-feedback')).to_contain_text('填写')
    def example():
        numbers=p.locator('#pid-check [data-pid]').all_text_contents()
        assert len(set(numbers))==3
        who=re.search('随后 ([ABC]) 调用 exec',p.inner_text('.pid-story'))[1]
        index='ABC'.index(who)
        return who,numbers[index],numbers[(index+1)%3]
    who,correct,wrong=example()
    if choice=='换一个 PID':
        p.fill('#pid-value',wrong)
        click('核对判断')
        expect(p.locator('#pid-feedback')).to_contain_text('编号')
        shot('retry')
    p.fill('#pid-value',correct)
    click('核对判断')
    expect(p.locator('#pid-feedback')).to_contain_text('答对')
    shot('correct')
    click('换一题')
    other,next_pid,_=example()
    assert other!=who
    p.fill('#pid-value',next_pid)
    click('核对判断')
    expect(p.locator('#pid-feedback')).to_contain_text('答对')
    click('追加观察记录到笔记')
    expect(p.locator('#note')).to_be_focused()
    note=p.input_value('#note')
    assert note.startswith('我的原笔记') and orig in note and 'exit=0' in note
    p.wait_for_selector('.note-panel .muted:text("已保存到本机")')
    shot('note')
    click('实验任务')
    expect(p.locator('#pid-append')).to_be_disabled()
    p.fill('#input','python3 tools/lab_probe.py fork-exec')
    second=probe()
    expect(p.locator('#pid-evidence')).to_contain_text(second)
    expect(p.locator('#pid-evidence')).to_contain_text('上次')
    expect(p.locator('#pid-evidence')).to_contain_text(orig)
    shot('repeat')
    assert p.locator('#review').count()==1 and p.input_value('#note')==note
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert len(c.pages)==1
    p.goto(url)
    p.wait_for_selector('.experiment-row')
    expect(p.locator('#stat')).to_have_text('1 / 35')
    p.fill('#noteq','3.1')
    expect(p.locator('#notes-box')).to_contain_text(orig)
    state=p.request.get(url+'api/state').json()
    assert state['reviews'][0]['review']==(choice!='换一个 PID')
    assert state['reviews'][0]['mode']=='观察完成'
    assert not errors,errors
    print('PASS',width,choice,'real PID',orig,second,'quiz, notes, state and repeat',flush=True)
    c.close()
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,service(Path(tmp)/'service.log') as url,browser() as b:
        for args in [(1440,900,'换一个 PID'),(1366,768,'保持不变'),(390,844,None),(320,720,'换一个 PID')]:
            run(b,url,*args)
