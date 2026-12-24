'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const exp = params.get('exp') || '1_1';
  let sessionId = null, busy = false, hist = [], hIdx = -1;

  const line = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; return d; };
  const status = (txt, ok) => { const s = $('status'); s.textContent = txt; s.className = 'status' + (ok === true ? ' ok' : ok === false ? ' bad' : ''); };
  const scroll = () => { const o = $('output'); o.scrollTop = o.scrollHeight; };

  const markDone = () => window.MiniOS?.mark(exp);

  async function start() {
    const r = await fetch('/api/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exp }) });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || ('HTTP ' + r.status));
    sessionId = d.session_id;
    $('knowledge').innerHTML = d.knowledge + '　<a target="minios-reading" rel="opener" href="knowledge.html?ch=' + encodeURIComponent(d.chapter) + '&amp;return=' + encodeURIComponent('lab.html?exp=' + exp) + '">查看知识点</a>';
    const meta=(await MiniOS.chapters).flatMap(c=>c.experiments).find(x=>x.id===exp);
    Learning.mount(exp,meta);
    LabCases.mount(exp,meta);
    MiniOS.enableReader();
    if(d.probe){
      const b=document.createElement('button');
      b.className='ghost fill-command'; b.textContent='填入观察命令 · '+d.probe;
      b.onclick=()=>{Learning.preset();$('input').value='python3 tools/lab_probe.py '+d.probe;$('input').focus();};
      (['4_3','4_4'].includes(exp) && $('prediction') || $('task')).after(b);
    }
    ($('milestones')).replaceChildren(...d.milestones.map(m => line('milestone', '☐ ' + m)));
    const summary=document.querySelector('.case-check summary');
    if(summary)summary.textContent='验收条件 0 / '+d.milestones.length+' · 查看明细';
    $('output').append(line('sys', '实验会话 #' + sessionId.slice(0,8) + ' 已就绪（第 ' + d.chapter + ' 章 ' + d.chapter_title + '）。'));
    status('已达成 0 / '+d.milestones.length+' 项');
  }

  async function submit() {
    const input = $('input');
    const cmd = input.value;
    if (!cmd.trim() || busy || !sessionId) return;
    busy = true;
    input.value = '';
    hist.push(cmd); hIdx = hist.length;
    $('output').append(line('in', '$ ' + cmd));
    try {
      const r = await fetch('/api/term', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: sessionId, cmd }) });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || ('HTTP ' + r.status));
      if (exp==='2_5' && cmd.trim()==='cat app' && d.exit===0 && d.stdout!=='AB')
        $('output').append(line('err','当前产物 '+JSON.stringify(d.stdout)+'，目标是恰好两个字节 AB。检查 b.txt 的末尾。'));
      if (d.stdout) $('output').append(line('out', d.stdout));
      if (d.stderr) $('output').append(line('err', d.stderr));
      if (d.exit !== null && d.exit !== 0) $('output').append(line('err', '[exit ' + d.exit + ']'));
      if (d.feedback) $('output').append(line(d.done ? 'ok' : 'err', exp==='4_3' && d.done?'观察通过。请在任务区对照本轮数据，尝试进程推演。':d.feedback));
      Learning.term(cmd.trim(),d,document.querySelectorAll('#milestones .done').length);
      if(exp==='4_4' && d.done)ProcessUnit.snapshot(d.stdout);
      if(d.done && typeof window.dispatchEvent==='function')window.dispatchEvent(new Event('lesson-complete'));
      if (Array.isArray(d.milestones) && d.milestones.length) {
        const ul = $('milestones');
        ul.replaceChildren();
        d.milestones.forEach(m => ul.append(line('milestone' + (m.ok ? ' done' : ''), (m.ok ? '☑' : '☐') + ' ' + m.desc)));
        const progress=document.querySelector('.case-check summary');
        if(progress)progress.textContent='验收条件 '+d.milestones.filter(m=>m.ok).length+' / '+d.milestones.length+' · 查看明细';
        const nd = d.milestones.filter(m => m.ok).length;
        if (d.done) { markDone(); status((exp==='4_3'?'观察通过':'实验通过')+'（' + nd + '/' + d.milestones.length + '）', true); }
        else status('进度 ' + nd + '/' + d.milestones.length);
      }
    } catch (e) {
      $('output').append(line('err', '请求失败：' + e.message));
      status('请求失败：' + e.message, false);
    } finally {
      busy = false; if(!document.getElementById('review'))input.focus({preventScroll:true}); scroll();
    }
  }

  $('form').addEventListener('submit', e => { e.preventDefault(); submit(); });
  $('input').addEventListener('keydown', e => {
    if (e.key === 'ArrowUp') { if (hIdx > 0) { hIdx--; $('input').value = hist[hIdx]; e.preventDefault(); } }
    else if (e.key === 'ArrowDown') { if (hIdx < hist.length - 1) { hIdx++; $('input').value = hist[hIdx]; } else { hIdx = hist.length; $('input').value = ''; } e.preventDefault(); }
  });

  $('clear-output').addEventListener('click', () => { $('output').replaceChildren(); $('input').focus(); });
  start().catch(e => { status('载入失败：' + e.message, false); });
})();
