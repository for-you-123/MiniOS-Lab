"""6-minute continuous, timestamped Playwright/Chromium screencast of a real run.
No writes to the experiment API outside the page. No forced challenge or FD.
"""
import argparse,base64,html
from audit import match
from runner import *

CURSOR="""(()=>{
  // A screen pointer only. It cannot intercept clicks or touch application state.
  let dot;
  addEventListener('pointermove',e=>{
    if(!dot){
      dot=document.createElement('div');
      dot.setAttribute('aria-hidden','true');
      Object.assign(dot.style,{position:'fixed',width:'32px',height:'32px',borderRadius:'50%',
        border:'3px solid #f28b24',background:'#ffbe4522',boxShadow:'0 0 0 2px #ffffffcc',
        pointerEvents:'none',zIndex:'2147483640'});
      document.body.append(dot);
    }
    dot.style.left=(e.clientX-16)+'px';dot.style.top=(e.clientY-16)+'px';
  },true);
  addEventListener('pointerdown',()=>{if(dot)dot.style.background='#ffb52099'},true);
  addEventListener('pointerup',()=>{if(dot)dot.style.background='#ffbe4522'},true);
})()"""

def bench(out):
    data=json.loads((ROOT/'docs/benchmark.json').read_text(encoding='utf8'))
    def row(c):
        n=c['passed']
        assert n==len(c['samples'])==30
        title=['P1　cat → grep','P2　grep → wc'][c['position']-1]
        confirmed=sum(x['confirmed'] for x in c['samples'])
        return f"<tr><td>{title}</td><td>{n} / 30</td><td>{confirmed} / 30</td><td>{c['medians']['wait_ms']:.2f} ms</td><td>{c['medians']['repair_ms']:.2f} ms</td></tr>"
    f=out/'benchmark.html'
    f.write_text(f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>工程验证</title>
    <style>body{{margin:0;background:#102f3b;color:#edf8fa;font:26px/1.65 system-ui,sans-serif;padding:120px 145px}}
    h1{{font-size:60px;margin:18px 0 16px}}b{{color:#90edd0;letter-spacing:2px}}table{{border-collapse:collapse;width:100%;margin:45px 0;text-align:left;font-size:29px}}
    th,td{{padding:23px 25px;border-bottom:1px solid #50727c}}th{{background:#184453;color:#a8e6d3;font-size:25px}}
    td:nth-child(2){{color:#a2f8d3;font-weight:750}}p{{color:#bed3dc;margin:12px 0}}small{{font-size:22px}}</style>
    <b>MiniOS Lab　 /　校园在线评测系统　 /　工程验证</b>
    <h1>两处受控故障，各复现 30 次</h1>
    <p>随包历史实测　·　Debian 13　/　Linux {html.escape(data['kernel'])}　/　Python {html.escape(data['python'])}　/　单机 HTTP 往返中位数</p>
    <table><tr><th>残留写端</th><th>修复通过</th><th>确认阻塞</th><th>触发故障</th><th>现场修复</th></tr>
    {''.join(row(c) for c in data['cases'])}</table>
    <p>故障触发含 300 ms 输出等待。修复包含重新采样、取得输出与回收。</p>
    <small>数据来自 docs/benchmark.json 与 VERIFICATION.md　·　测试范围限于两条受控数据管道，未评估学生学习效果。</small></html>""",encoding='utf8')
    return f.resolve().as_uri()

def record(out,quick):
    out.mkdir(parents=True,exist_ok=True)
    frames=out/'frames';frames.mkdir()
    summary=bench(out)
    events=[];times=[];errors=[];meta={'quick':quick}
    with service(out/'server.log') as url,browser() as b:
        meta.update(url=url,chromium=b.version)
        p=b.new_page(viewport={'width':1920,'height':984},device_scale_factor=1,locale='zh-CN')
        p.set_default_timeout(7000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda e:errors.append(e.text) if e.type=='error' else None)
        p.add_init_script(CURSOR)
        p.goto(url);p.wait_for_selector('#chapters .chapter');p.evaluate('document.fonts.ready')
        cdp=p.context.new_cdp_session(p)
        def frame(e):
            stamp=e['metadata'].get('timestamp',time.time())
            n=len(times)
            (frames/f'{n:06}.png').write_bytes(base64.b64decode(e['data']))
            times.append(stamp)
            cdp.send('Page.screencastFrameAck',dict(sessionId=e['sessionId']))
        cdp.on('Page.screencastFrame',frame)
        cdp.send('Page.startScreencast',{'format':'png','everyNthFrame':1,'maxWidth':1920,'maxHeight':984})
        p.wait_for_timeout(300)
        assert times,'no captured frames'
        t0=time.monotonic();wall=time.time()
        def tick():return time.monotonic()-t0
        def event(name,**v):
            val=dict(t=round(tick(),3),event=name,**v)
            print(val['t'],name,flush=True);events.append(val)
            logjson(out/'events.json',events)
        def wait(t):
            if quick:p.wait_for_timeout(85);return
            if tick()>t+4.0:raise RuntimeError(f'capture late {tick()} for {t}')
            while tick()<t:p.wait_for_timeout(max(1,min(400,(t-tick())*1000)))
        def move(obj,fx=.5,fy=.5,scroll=True):
            target=p.locator(obj).first if isinstance(obj,str) else obj
            target.wait_for(state='visible')
            if scroll:target.scroll_into_view_if_needed()
            box=target.bounding_box()
            x=box['x']+box['width']*fx;y=box['y']+box['height']*fy
            assert 0<=x<1920 and 0<=y<984,(obj,box,x,y)
            p.mouse.move(x,y,steps=1 if quick else 11)
            p.wait_for_timeout(25 if quick else 220)
            return target
        def click(obj):
            loc=move(obj);loc.click(timeout=5000)
        def topic(i):click(f'#sidebar .chapter-link[href="#ch{i}"]')
        def lab(name):
            if name=='fd':
                p.goto(url+'live.html?exp=fd&mode=free')
            else:
                click(f'#chapters .experiment-row[href*="exp={name}"]')
            p.wait_for_selector('#actions button' if '_' not in name else '#output .sys')
            event('open '+name)
        def home():
            click('a.brand');p.wait_for_selector('#chapters .chapter')
        def live(label):
            button=p.locator('#actions').get_by_role('button',name=label,exact=True)
            with p.expect_response('**/api/live') as resp:click(button)
            r=resp.value.json()
            assert r.get('operation'),r
            p.wait_for_timeout(100)
            event(label,report={k:v for k,v in r.items() if k!='session_id'})
            return r
        def command(line):
            field=move('#input')
            field.click()
            field.press_sequentially(line,delay=8 if quick else 96)
            with p.expect_response('**/api/term') as resp:field.press('Enter')
            r=resp.value.json();event(line,result=r)
            p.wait_for_function('()=>document.getElementById("input").value===""')
            return r
        def show(sel):
            p.locator(sel).first.evaluate("e=>e.scrollIntoView({block:'center',behavior:'smooth'})")
            p.wait_for_timeout(680)
        def review(txt):
            click(p.locator('#review button',has_text=txt).first)
            assert '正确' in p.inner_text('#review')
        def done(r):
            assert r['passed'] and r['cleanup']['verified'] and r['cleanup']['exit_code']==0
        try:
            event('首页',url=url)
            wait(6);move('.attribution',.32)
            wait(11);topic(2)
            wait(16);lab('fd')
            wait(38);click('#prediction button:last-child')
            wait(42);live('创建子进程')
            wait(47);r=live('父读 3 字节');assert r['facts']['last_read']['data']=='ABC'
            wait(50);move('.byte-row .cursor')
            wait(53);r=live('子读 1 字节');assert r['facts']['last_read']['data']=='D'
            wait(57);move('#facts tbody tr:last-child td:last-child')
            wait(60);live('子重新 open')
            wait(64);r=live('子读 1 字节')
            assert [f['offset'] for x in r['processes'] for f in x['fds']]==[4,4,1]
            assert r['facts']['last_read']['data']=='A'
            wait(67);move('#facts .byte-row:nth-last-of-type(1) .cursor')
            wait(70);done(live('结束实验'))
            wait(73);home();topic(3)
            wait(75);lab('process')
            wait(79);live('创建子进程')
            wait(84);r=live('非阻塞等待(WNOHANG)');assert r['facts']['wait_nonblock']==0
            wait(90);z=live('让子进程退出');assert z['processes'][1]['state'].startswith('Z')
            wait(94);move('.tile:last-child span')
            wait(101);r=live('回收子进程(waitpid)');done(r);assert r['facts']['exit_code']==7
            wait(105);move('#facts h3 + p',.35)
            wait(109);review('不会')
            wait(113);home();topic(4)
            wait(115);lab('9_2')
            wait(120);click('#prediction button:last-child')
            wait(125);click('.fill-command')
            wait(130)
            with p.expect_response('**/api/term') as resp:click('.run-button')
            r=resp.value.json();event('condition',result=r);assert r['done']
            wait(134);move('#output .out',.32,.12)
            wait(139);move('#output .out',.43,.47)
            wait(146);review('循环重查')
            wait(152);home();topic(4)
            wait(155);lab('pipe')
            wait(158);click('#prediction button:last-child')
            wait(161);assert live('读')['facts']['last_read']['errno']==11
            wait(166);r=live('创建阻塞读者')
            meta['read_confirmed']=r['evidence']['blocking_observation']['confirmed']
            wait(169);click('.proof summary')
            wait(174);assert live('写 HELLO')['facts']['last_read']['data']=='HELLO'
            wait(179);live('写 HELLO')
            wait(183);assert live('关闭写端')['facts']['unread']==5
            wait(186);move('.tile:nth-of-type(2) strong')
            wait(188);assert live('读')['facts']['last_read']['return']==5
            wait(192);assert live('读')['facts']['last_read']['return']==0
            wait(196);done(live('结束实验'))
            wait(199);home();topic(5);lab('shell');event('Shell')
            wait(204);live('建立管道')
            wait(209);r=live('正常对照');assert not r['passed'] and r['facts']['output'].strip()=='2'
            wait(215);click('#restart')
            wait(218);live('建立管道')
            wait(222);s=live('开始随机排错')
            good,bad=match(s)
            t=s['evidence']['diagnostic_trace']
            reader=next(x for x in t['readers'] if x['target']==good['target'])
            pid=s['engine_pid'];pipe=s['facts']['pipes'].index(good['target'])+1
            meta.update(controller=pid,good=good,bad=bad,pipe=pipe,reader=reader)
            logjson(out/'run.json',meta)
            def row(w):
                return p.locator('.shell-v3-evidence > div:first-child tr').filter(has=p.get_by_text(str(w['fd']),exact=True)).first
            wait(229);move('#detail',.41)
            wait(235);move('.pipe-map',.19 if pipe==1 else .37)
            wait(240);move('.shell-v3-evidence ~ p',.18)
            wait(246);move(p.locator('.shell-v3-evidence > div:last-child td',has_text=good['target']).first)
            wait(251);click('#facts .proof summary')
            wait(253);show('#facts .proof')
            wait(259);p.locator('.observe-body').evaluate("e=>e.scrollTo({top:0,behavior:'smooth'})")
            wait(262);move(row(bad),.81)
            wait(266);wrong=live('关闭 FD '+str(bad['fd']))
            assert not wrong['done'] and match(wrong)==(good,bad)
            assert [x['pid'] for x in wrong['processes']]==[x['pid'] for x in s['processes']]
            wait(271);move('#detail',.14)
            wait(276);move(row(good),.79)
            wait(281);move(p.locator('.shell-v3-evidence > div:last-child td',has_text=good['target']).first)
            wait(286);solved=live('关闭 FD '+str(good['fd']));done(solved)
            assert solved['engine_pid']==pid and solved['facts']['exit_codes']==[0,0,0] and solved['facts']['output'].strip()=='2'
            assert solved['evidence']['diagnostic_trace']['verified_candidate']['fd']==good['fd']
            wait(291);show('#facts h3:last-of-type')
            wait(295);move(p.locator('#facts table').last,.7,.53)
            wait(299);click(p.locator('#facts .proof summary').last);show('#facts .proof:last-child')
            wait(306);review('不会')
            wait(309);click('.note-panel summary')
            p.fill('#note','上游已退出，仍要检查同一管道的其他写端。关闭后，读空才有 EOF。')
            p.wait_for_function('()=>document.querySelector(".note-panel .muted").textContent.includes("已保存")')
            wait(312);home();topic(1)
            wait(314);lab('2_5')
            wait(316);assert command('make app')['exit']!=0
            wait(321);command('cat Makefile')
            wait(326);command('printf B > b.txt')
            wait(332);command('make app')
            wait(336);assert command('cat app')['done']
            wait(341);review('默认附加换行')
            wait(344);home();click('#sidebar a[href="#records"]');
            assert '上游已退出' in p.inner_text('#notes-box')
            event('learning records',notes=p.inner_text('#notes-box'))
            wait(352);p.goto(summary);p.wait_for_selector('table')
            event('benchmark')
            wait(360.3)
            assert not errors,errors
            meta['completed']=True
        finally:
            cdp.send('Page.stopScreencast')
            meta.update(wall_start=wall,elapsed=tick(),frames=len(times),errors=errors)
            logjson(out/'run.json',meta)
            logjson(out/'stamps.json',[round(t-wall,5) for t in times])
            p.close()
        print(meta,flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--quick',action='store_true',help='Rehearsal only, cannot export a film')
    a=parser.parse_args()
    record(a.out.resolve(),a.quick)
