// Static regression checks for the Chapter 2 teaching sample.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const file = fs.readFileSync('static/knowledge.js', 'utf8');
const nodes = {
  ktitle: { textContent: '' },
  body: { innerHTML: '', prepend(node) { this.first = node; } },
  'return-experiment': { textContent: '', addEventListener(type, fn) { this[type] = fn; } }
};
const document = {
  getElementById(id) { return nodes[id]; },
  createElement(tag) { return { tag, className: '', innerHTML: '', setAttribute() {} }; }
};
const context = {
  document,
  location: { search: '?ch=2&return=lab.html%3Fexp%3D3_2' },
  URLSearchParams,
  window: { opener: null },
  Object
};
vm.runInNewContext(file, context, { filename: 'knowledge.js' });
const html = nodes.body.innerHTML;
assert.equal(nodes.ktitle.textContent, '第 2 章 · 文件与目录操作');
assert.equal((html.match(/class="lesson-card"/g) || []).length, 9, 'nine teaching sections including practice and lab links');
assert.equal((html.match(/class="answer-box"/g) || []).length, 10, 'answer explanations must be available');
assert(html.includes('open(const char *path'));
assert(html.includes('read(int fd'));
assert(html.includes('write(int fd'));
assert(html.includes('OFD'));
assert(html.includes('EINTR'));
assert(html.includes('stat()'));
assert(html.includes('lstat()'));
assert(html.includes('返回当前实验') || nodes['return-experiment'].textContent === '返回当前实验');
const ids = [...html.matchAll(/href="(?:lab|live)\.html\?exp=([^"&]+)/g)].map(m => m[1]);
assert.equal(ids.length, 9, 'all nine chapter experiments should be linked');
const catalog = fs.readFileSync('static/catalog.js', 'utf8');
for (const id of ids) assert(catalog.includes(`'${id}'`) || catalog.includes(`"${id}"`), `missing experiment id ${id}`);
console.log('Chapter 2 teaching content, API explanations, answers and 9 experiment links: OK');
