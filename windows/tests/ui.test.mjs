import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('../../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('Windows dashboard renders local branding, icons, and collection navigation', async () => {
  const files = ['00-network', '01-util', '05-model', '06-extract', '07-match', '08-sources', '12-icons'];
  const engine = (await Promise.all(files.map(name => read('src/' + name + '.js')))).join('\n');
  const brand = (await readFile(new URL('extension/icons/icon128.png', root))).toString('base64');
  const html = (await read('windows/src/index.html'))
    .replace('__BRAND__', brand).replace('__KEY__', 'test-key').replace('/*ENGINE*/', engine);
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:39176/', runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, json: async () => null });
  const script = window.document.querySelector('script').textContent;
  window.eval(script + '\nwindow.__dashboard = { money, page, showLibrary };');
  assert.match(window.document.querySelector('.brand img').src, /^data:image\/png;base64,/);
  assert.ok(window.document.querySelectorAll('svg.ico').length >= 9);
  assert.ok(window.document.querySelector('.empty-state'));
  assert.match(window.__dashboard.money(27142000).getAttribute('aria-label'), /تومان/);
  window.__dashboard.showLibrary();
  assert.equal(window.document.querySelector('#library').getAttribute('aria-current'), 'page');
  assert.equal(window.document.querySelector('#compare').classList.contains('active'), false);
  window.__dashboard.page('compare');
  assert.equal(window.document.querySelector('#compare').getAttribute('aria-current'), 'page');
  dom.window.close();
});
