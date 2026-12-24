"""Windows Edge / Chromium. Requires a new disposable Step 3 service (LAB_URL)."""
from runner import browser, service, tempfile, Path, re
from playwright.sync_api import expect

def audit(b, url):
    p = b.new_page(viewport={"width":1366,"height":768}, locale="zh-CN")
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(6000)
    def visit(path):
        p.goto(url+path)
        p.wait_for_selector('.online', state='attached')
    def check(n, path, label):
        visit('')
        expect(p.locator('#stat')).to_have_text(f'{n} / 35')
        expect(p.locator('#resume')).to_have_attribute('href', path, timeout=1800)
        expect(p.locator('#resume')).to_contain_text(label)
        print(n,path,label,flush=True)
    def run(cmd):
        p.fill('#input',cmd)
        with p.expect_response('**/api/term') as r:
            p.press('#input','Enter')
        return r.value.json()
    def complete():
        p.wait_for_selector('.nav-lesson.active .complete')
    assert not any(p.request.get(url+'api/state').json().values()), 'Use an empty, isolated test instance'
    check(0,'lab.html?exp=1_1','开始学习')
    visit('lab.html?exp=3_3')
    p.wait_for_selector('#output .sys')
    assert not run('head -c 2 sample.txt')['done']
    check(0,'lab.html?exp=3_3','继续学习')
    expect(p.locator('#resume-target')).to_contain_text('2.5')
    p.click('#resume')
    p.wait_for_selector('#output .sys')
    run('head -c 2 sample.txt')
    assert run('python3 tools/lab_probe.py fd-io')['done']
    complete()
    check(1,'live.html?exp=fd','继续学习')
    visit('lab.html?exp=1_1')
    p.wait_for_selector('#output .sys')
    run('uname -s')
    run('cat /etc/os-release')
    complete()
    check(2,'lab.html?exp=2_2','继续学习')
    # 7/35 with 1.2 skipped, by real operations, no seeded completions.
    for key,cmd in [('4_3','fork-exec'),('4_4','zombie'),('8_1','threads'),('8_5','thread-mask'),('6_2','handler')]:
        visit('lab.html?exp='+key)
        p.wait_for_selector('#output .sys')
        assert run('python3 tools/lab_probe.py '+cmd)['done']
        complete()
    visit('lab.html?exp=3_2')
    p.wait_for_selector('#output .sys')
    run('ls -li sample.txt alias.txt')
    visit('lab.html?exp=1_1')  # Review should not replace unfinished 2.4.
    visit('knowledge.html?ch=2')
    check(7,'lab.html?exp=3_2','继续学习')
    expect(p.locator('#resume-target')).to_contain_text('2.4')
    visit('lab.html?exp=3_1')
    check(7,'lab.html?exp=3_1','继续学习')
    visit('live.html?exp=fd')
    check(7,'live.html?exp=fd','继续学习')
    visit('lab.html?exp=3_6')
    p.wait_for_selector('#output .sys')
    run('ls -li sample.txt')
    run("stat -c '%F %s' sample.txt")
    complete()
    check(8,'live.html?exp=process','继续学习')  # 3.1, 3.2 already completed.
    visit('lab.html?exp=10_4')
    p.wait_for_selector('#output .sys')
    run('python3 tools/lab_probe.py udp')
    complete()
    check(9,'lab.html?exp=2_2','继续学习')
    assert not errors, errors
    print('PASS resume, review, skip, wrap, dedicated pages, 7/35')
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp, service(Path(tmp)/'service.log') as url, browser() as b:
        audit(b,url)
