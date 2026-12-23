'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => (s || '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const box = $('ref');
  const matches = q => {
    q = q.trim().toLowerCase();
    return RefData.map(g => ({
      cat: g.cat,
      items: g.items.filter(it => !q || [it.n,it.d,it.e,it.u].some(v=>(v||'').toLowerCase().includes(q)))
    })).filter(g => g.items.length);
  };
  const render = () => {
    const groups = matches($('q').value);
    box.replaceChildren();
    if (!groups.length) { box.innerHTML = '<p class="muted">没有匹配的条目。</p>'; return; }
    for (const g of groups) {
      const sec = document.createElement('section'); sec.className = 'ref-group';
      const h = document.createElement('h2'); h.textContent = g.cat + '（' + g.items.length + '）'; sec.append(h);
      for (const it of g.items) {
        const card = document.createElement('div'); card.className = 'ref-item';
        card.innerHTML = '<div class="ref-head"><code>' + esc(it.n) + '</code><span class="muted">' + esc(it.u) + '</span></div>' +
          '<p>' + esc(it.d) + '</p>' + '<pre>' + esc(it.e || '') + '</pre>';
        sec.append(card);
      }
      box.append(sec);
    }
  };
  $('q').addEventListener('input', render);
  render();
})();