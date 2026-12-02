import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const here = path.dirname(fileURLToPath(import.meta.url));
const bundle = fs.readFileSync(path.join(here, '../dist/ghafel13.test.js'), 'utf8');
const old = fs.readFileSync(path.join(here, 'old_engine_exports.js'), 'utf8');

export const J = file => JSON.parse(fs.readFileSync(path.join(here, file), 'utf8'));

export function makeEnv(html = '<html><body></body></html>', url = 'https://www.digikala.com/product/dkp-23083919/x/?variant_id=91941577', gm = {}) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  // jsdom has no innerText: block-aware polyfill
  const BLOCK = /^(DIV|P|SECTION|LI|H[1-6]|BUTTON|A|UL|ARTICLE|HEADER|FOOTER)$/;
  const it = el => {
    let s = '';
    for (const n of el.childNodes) {
      if (n.nodeType === 3) s += n.textContent;
      else if (n.nodeType === 1) {
        if (['SCRIPT', 'STYLE'].includes(n.tagName)) continue;
        const t = it(n); s += BLOCK.test(n.tagName) ? '\n' + t + '\n' : t;
      }
    }
    return s.replace(/\n+/g, '\n').trim();
  };
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return it(this); } });
  const store = {};
  w.GM_getValue = (k, d) => (k in store ? store[k] : d);
  w.GM_setValue = (k, v) => { store[k] = v; };
  w.__store = store; Object.assign(w, gm);
  w.eval(old);
  const api = w.eval(bundle);
  return { dom, w, api, old: w.__old };
}
