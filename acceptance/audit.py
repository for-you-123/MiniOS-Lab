"""Chromium smoke audit for the canonical five-chapter course catalog.
Use a fresh, disposable learning directory; this checks layout/navigation, not teaching efficacy.
"""
from runner import *
from concurrent.futures import ThreadPoolExecutor
import argparse

from report_schema import SIZES, CHAPTER_COUNTS, TOTAL
ALL_SIZES = SIZES + [(390,844)]

def audit(size,dest):
    w,h=size; out=dest/f'{w}x{h}'; out.mkdir(parents=True,exist_ok=True)
    report={'viewport':size,'errors':[],'checks':[]}
    with service(out/'service.log') as url,browser() as b:
        p=b.new_page(viewport={'width':w,'height':h},locale='zh-CN',device_scale_factor=1)
        p.set_default_timeout(8000)
        p.on('pageerror',lambda e:report['errors'].append(str(e)))
        p.on('console',lambda e:report['errors'].append(e.text) if e.type=='error' else None)
        p.on('response',lambda r:report['errors'].append([r.url,r.status]) if r.status>=400 else None)
        p.goto(url,wait_until='domcontentloaded');p.wait_for_selector('#chapters .chapter')
        assert p.locator('#chapters .chapter').count()==5
        assert p.locator('#chapters .experiment-row').count()==TOTAL
        assert p.locator('#ch2 a[href="lab.html?exp=3_1"] .lesson-num').inner_text()=='2.3'
        assert p.locator('#ch2 a[href="live.html?exp=fd"] .lesson-num').inner_text()=='2.6'
        assert p.locator('#sidebar .chapter-link[href^="#ch"]').count()==5
        assert p.locator('#paths,#path-detail,.path-choice,.path-step').count()==0
        assert p.locator('#chapters .chapter').nth(4).locator('.experiment-row[href*="exp=shell"]').count()==1
        p.screenshot(path=out/'home.png')
        p.screenshot(path=out/'catalog.png',full_page=True)
        doc=p.evaluate('''() => ({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,
          client:document.documentElement.clientWidth,chapters:[...document.querySelectorAll('#chapters .chapter h3')].map(x=>x.textContent),
          counts:[...document.querySelectorAll('#chapters .chapter')].map(c=>c.querySelectorAll('.experiment-row').length),rows:document.querySelectorAll('#chapters .experiment-row').length})''')
        assert doc['width']<=doc['client']+2,doc
        assert doc['counts']==CHAPTER_COUNTS
        report['home']=doc;report['checks'].append('catalog')
        if w<880:
            p.click('.menu-toggle');p.wait_for_selector('.sidebar.mobile-open')
            p.click('#sidebar a.chapter-link[href="#ch2"]')
            assert p.url.endswith('#ch2')
            p.wait_for_selector('.sidebar.mobile-open',state='hidden')
            report['checks'].append('drawer')
        p.locator('#chapters .chapter').nth(1).locator('.experiment-row[href*="exp=fd"]').click()
        p.wait_for_selector('#actions button')
        p.wait_for_selector('a.nav-lesson.active[data-exp="fd"]',state='attached')
        assert p.locator('a.nav-lesson.active[data-exp="fd"]').count()==1
        p.get_by_role('button',name='创建子进程',exact=True).click()
        p.wait_for_selector('#screen .track')
        p.screenshot(path=out/'fd-lab.png',full_page=True)
        p.click('#stop')
        p.wait_for_selector('#stop',state='hidden')
        assert '会话已释放' in p.inner_text('#status')
        report['checks'].append('fd')
        if w>=880:
            p.goto(url)
            p.wait_for_selector('.experiment-row')
            links=p.locator('.experiment-row').evaluate_all('rows=>rows.map(a=>a.getAttribute("href"))')
            assert len(set(links))==TOTAL
            report['pages']={}
            for i,link in enumerate(links):
                key=link.split('=')[-1]
                p.goto(url+link)
                p.wait_for_selector('.nav-lesson.active[data-exp="'+key+'"]')
                assert p.locator('#prev').get_attribute('href')==(links[i-1] if i else None)
                assert p.locator('#next').get_attribute('href')==(links[i+1] if i+1<TOTAL else 'index.html')
                if key=='fd':
                    p.wait_for_selector('[data-do=create]')
                elif key=='3_1':
                    p.wait_for_selector('#f0')
                    p.screenshot(path=out/'seek.png')
                elif link.startswith('live'):
                    p.wait_for_selector('#actions button')
                    assert p.inner_text('#facts').strip()
                else:
                    p.wait_for_selector('#output .sys')
                    assert p.inner_text('#task').strip()
                p.wait_for_selector('.reading-switch')
                metrics=p.evaluate('''() => {
                  const rect=s=>document.querySelector(s).getBoundingClientRect();
                  const over=[...document.querySelectorAll('.workspace,.lesson-body,.observe-body,.sidebar,.output')].filter(x=>x.scrollWidth>x.clientWidth+1);
                  const reach=[...document.querySelectorAll('#input,.run-button,#clear-output,#next')].every(x=>{
                    const r=x.getBoundingClientRect();
                    return r.y>=0 && r.bottom<=innerHeight && x.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                  });
                  return {title:document.querySelector('h1').innerText,bar:rect('.appbar').height,side:rect('.sidebar').width,
                    work:rect('.workspace').height,output:document.querySelector('.output')?.clientHeight,
                    overflow:over.map(x=>x.className),reach,
                    fits:document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight};
                }''')
                assert metrics['bar']==56 and metrics['side']==240 and metrics['fits'] and metrics['reach'] and not metrics['overflow'],(link,metrics)
                assert '加载' not in metrics['title'] and metrics['work']>=420
                report['pages'][key]=metrics
                if key=='1_1':
                    for _ in range(4):
                        with p.expect_response('**/api/term') as response:
                            p.fill('#input','cat /etc/os-release')
                            p.press('#input','Enter')
                        assert response.value.json()['exit']==0
                    p.wait_for_function("document.querySelectorAll('#output .out').length===4")
                    assert p.locator('#output').evaluate('e=>e.scrollHeight>e.clientHeight && e.scrollTop>0')
                    assert p.locator('#input').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
                if key=='3_3':
                    p.fill('#input','head -c 2 sample.txt')
                    p.press('#input','Enter')
                    p.wait_for_selector('#output .out')
                    p.click('.fill-command')
                    p.screenshot(path=out/'command.png')
                    p.click('.run-button')
                    p.wait_for_selector('#review')
                    p.press('#input','ArrowUp')
                    assert 'fd-io' in p.input_value('#input')
                    p.press('#input','ArrowDown')
                    assert not p.input_value('#input')
                    p.click('#clear-output')
                    assert not p.inner_text('#output')
                if key=='shell':
                    for text in ('建立管道','开始随机排错'):
                        p.get_by_role('button',name=text,exact=True).click()
                    p.wait_for_selector('.shell-v3-evidence')
                    p.screenshot(path=out/'live.png')
                    assert p.locator('.observe-body').evaluate('e=>e.scrollWidth<=e.clientWidth')
                    p.click('#restart')
                    p.wait_for_selector('#actions button:text("建立管道")')
                if key in ('process','pipe','shell'):
                    p.click('#stop')
                    p.wait_for_selector('#stop',state='hidden')
                    assert '会话已释放' in p.inner_text('#status')
            for path,selector,name in [('knowledge.html?ch=2','#body p','knowledge'),('reference.html','.ref-item','reference')]:
                p.goto(url+path)
                p.wait_for_selector(selector)
                p.wait_for_selector('.online')
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
                p.screenshot(path=out/(name+'.png'))
            report['checks']+=['35 entries','navigation','terminal','live','knowledge','reference']
        assert not report['errors'],report['errors']
        logjson(out/'audit.json',report);p.close()
        print(w,'PASS',report['checks'],flush=True)

if __name__=='__main__':
    args=argparse.ArgumentParser();args.add_argument('out',type=Path);args.add_argument('--jobs',type=int,default=1);args.add_argument('--width',type=int,choices=[s[0] for s in ALL_SIZES])
    a=args.parse_args()
    if os.getenv('LAB_URL') and a.jobs!=1:raise ValueError('Use sequential tests for a single service')
    with ThreadPoolExecutor(a.jobs) as pool:
        list(pool.map(lambda size:audit(size,a.out),[s for s in ALL_SIZES if s[0]==a.width] if a.width else SIZES))
