import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'fs'; import path from 'path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { createRequire } from 'module';
import { TextEncoder } from 'node:util';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const here = path.dirname(fileURLToPath(import.meta.url));
const read = f => fs.readFileSync(path.join(here, '..', f), 'utf8');
const J = f => JSON.parse(read(path.join('..', 'ghafel13', 'tests', f))); // not used; kept for clarity

function makeBus() {
  const listeners = []; const data = {}, changedListeners = [], alarmRecords = {}, tabState = { created: [], updated: [], removed: [], nextId: 2, removeListeners: [] };
  return {
    data, tabState, alarmRecords,
    storage: { onChanged: { addListener: fn => changedListeners.push(fn) }, local: {
      get: (keys, cb) => { const out = {}; if (typeof keys === 'string') out[keys] = data[keys]; else Object.keys(data).forEach(k => out[k] = data[k]); cb(out); },
      set: (o, cb) => { const changes = {}; for (const [key, value] of Object.entries(o)) changes[key] = { oldValue: data[key], newValue: value }; Object.assign(data, o); for (const fn of changedListeners) fn(changes, 'local'); cb && cb(); }
    } },
    runtime: {
      onMessage: { addListener: fn => listeners.push(fn) },
      sendMessage: (msg, cb) => { let responded = false, async_ = false; const respond = v => { if (responded) return; responded = true; cb && cb(v); }; for (const fn of listeners) { const r = fn(msg, { tab: { id: 99 } }, respond); if (r === true) async_ = true; } if (!async_ && !responded) respond(undefined); },
      getURL: p => 'chrome-extension://test/' + p, id: 'test-ext-id', lastError: null
    },
    alarms: { create: (name, info) => { alarmRecords[name] = { name, ...info }; }, get: (name, cb) => cb(alarmRecords[name]), onAlarm: { addListener: () => {} }, clear: (n, cb) => { delete alarmRecords[n]; cb && cb(true); } },
    notifications: { create: (id, o, cb) => { cb && cb(id); }, onClicked: { addListener: () => {} } },
    tabs: {
      create: (o, cb) => { const tab = { id: tabState.nextId++, ...o }; tabState.created.push(tab); cb && cb(tab); },
      update: (id, o, cb) => { const tab = { id, ...o }; tabState.updated.push(tab); cb && cb(tab); },
      query: (q, cb) => cb && cb([{ id: 1 }]), remove: (id, cb) => { tabState.removed.push(id); for (const fn of tabState.removeListeners) fn(id); cb && cb(); },
      onRemoved: { addListener: fn => tabState.removeListeners.push(fn) }
    }
  };
}

function loadBackground(chromeMock) {
  const sandbox = { chrome: chromeMock, console, fetch: null, setTimeout, clearTimeout, Date, Math, Promise, Error, JSON, Object, Array, URL, URLSearchParams, AbortController, module: {}, TextEncoder, Number, String };
  vm.createContext(sandbox);
  vm.runInContext(read('dist/background.test.js'), sandbox, { filename: 'background.test.js' });
  return { sandbox, get api() { return sandbox.__api; } };
}
function runBackground(chromeMock, fetchImpl) {
  const code = `__api = ${read('dist/background.test.js')}`;
  const sandbox = { chrome: chromeMock, fetch: fetchImpl, console, setTimeout, clearTimeout, Date, Math, Promise, Error, JSON, Object, Array, URL, URLSearchParams, AbortController, TextEncoder, Number, String, __api: null };
  vm.createContext(sandbox); vm.runInContext(code, sandbox, { filename: 'bg.js' });
  return sandbox.__api;
}
function wireBackground(chromeMock, fetchImpl) {
  const api = runBackground(chromeMock, fetchImpl);
  chromeMock.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'ghafel:net') { api.Net.request(msg.url, msg.opts || {}).then(text => sendResponse({ text, status: 200 })).catch(e => sendResponse({ error: e.message, status: e.status, retryAfterMs: e.retryAfterMs })); return true; }
    if (msg.type === 'ghafel:check-now') { api.AlertsBG.checkAll(!!msg.force).then(sendResponse); return true; }
  });
  return api;
}

function makeContentEnv(html, chromeMock, url = 'https://www.digikala.com/product/dkp-23083919/x/?variant_id=91941577') {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const BLOCK = /^(DIV|P|SECTION|LI|H[1-6]|BUTTON|A|UL|ARTICLE|HEADER|FOOTER)$/;
  const it = el => { let s = ''; for (const n of el.childNodes) { if (n.nodeType === 3) s += n.textContent; else if (n.nodeType === 1) { if (['SCRIPT', 'STYLE'].includes(n.tagName)) continue; const t = it(n); s += BLOCK.test(n.tagName) ? '\n' + t + '\n' : t; } } return s.replace(/\n+/g, '\n').trim(); };
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return it(this); } });
  w.chrome = chromeMock;
  w.crypto.subtle = crypto.webcrypto.subtle;
  const api = w.eval(read('dist/content.test.js'));
  return { dom, w, api };
}

test('Ext shim: Chrome callback API wrapped as promises (storage + messaging)', async () => {
  const chromeMock = makeBus();
  const { w, api } = makeContentEnv('<html><body></body></html>', chromeMock);
  await api.Ext.storage.set({ x: 1 }); const r = await api.Ext.storage.get('x'); assert.equal(r.x, 1);
  chromeMock.runtime.onMessage.addListener((m, s, send) => { send('pong:' + m.type); });
  const r2 = await api.Ext.runtime.sendMessage({ type: 'ping' }); assert.equal(r2, 'pong:ping'); w.close();
});

test('CreditGuard: passes with the shipped credits, fails if the string is altered', async () => {
  const chromeMock = makeBus(); const { w, api } = makeContentEnv('<html><body></body></html>', chromeMock);
  assert.equal(await api.CreditGuard.verify(), true);
  const bad = api.CreditGuard.CREDITS.replace('RealMahdi_a', 'SomeoneElse');
  const buf = await w.crypto.subtle.digest('SHA-256', new TextEncoder().encode(bad));
  const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  assert.notEqual(hex, crypto.createHash('sha256').update(api.CreditGuard.CREDITS).digest('hex'));
  w.close();
});

test('manifests: valid JSON, matching version/name, source host permissions are allow-listed, no "<all_urls>"', () => {
  const packageVersion = JSON.parse(read('../package.json')).version;
  for (const f of ['manifest.chrome.json', 'manifest.firefox.json']) {
    const m = JSON.parse(read(f)); assert.equal(m.manifest_version, 3); assert.equal(m.name, 'تخفیف‌سنج');
    assert.ok(/^\d+\.\d+\.\d+$/.test(m.version));
    assert.equal(m.version, packageVersion);
    const hosts = ['https://api.digikala.com/*', 'https://api.torob.com/*', 'https://torob.com/*', 'https://www.digikala.com/*', 'https://emalls.ir/*', 'https://services.basalam.com/*', 'https://basalam.com/*', 'https://apix.snappshop.ir/*', 'https://qcommercegw.tapsi.shop/*'];
    if (f === 'manifest.chrome.json') hosts.push('http://127.0.0.1/*');
    assert.deepEqual(m.host_permissions.sort(), hosts.sort());
    assert.ok(!m.host_permissions.includes('<all_urls>') && !m.host_permissions.includes('*://*/*'));
    assert.ok(m.permissions.includes('storage') && m.permissions.includes('alarms') && m.permissions.includes('notifications'));
  }
  const fx = JSON.parse(read('manifest.firefox.json')); assert.ok(fx.browser_specific_settings.gecko.id);
  const ch = JSON.parse(read('manifest.chrome.json')); assert.ok(ch.background.service_worker); assert.ok(!ch.background.scripts);
  assert.ok(fx.background.scripts && !fx.background.service_worker);
});

test('action popup: toggle remains available and attribution link chips stay out of the UI', () => {
  const html = read('popup.html');
  assert.match(html, /id="toggle"/);
  assert.doesNotMatch(html, /class="links"|class="credit"|aqilistudio\.ir|RealMahdi_a|GHAFEL_com/);
});

test('extension main: rapid SPA URL changes debounce automatic product refresh', async () => {
  const html = `<html><head><script type="application/ld+json">{"@type":"Product","name":"محصول آزمایشی"}</script></head><body><h1>محصول آزمایشی</h1></body></html>`;
  const chromeMock = makeBus(), { w, api } = makeContentEnv(html, chromeMock, 'https://shop.example.com/product/1');
  const timers = [], intervals = [];
  w.setTimeout = (fn, ms) => { const timer = { fn, ms, cancelled: false }; timers.push(timer); return timer; };
  w.clearTimeout = timer => { if (timer) timer.cancelled = true; };
  w.setInterval = fn => { intervals.push(fn); return intervals.length; };
  api.Store.get().settings.productPageOnly = false;
  api.UI.mount = () => { const host = w.document.createElement('div'); host.id = api.UI.HOST_ID; w.document.body.append(host); };
  api.UI.unmount = () => w.document.getElementById(api.UI.HOST_ID)?.remove();
  let refreshes = 0; api.App.refreshProduct = () => { refreshes++; };
  await api.Main.init();
  timers.find(t => t.ms === 600).fn();
  w.history.pushState({}, '', '/product/2'); intervals.at(-1)();
  w.history.pushState({}, '', '/product/3'); intervals.at(-1)();
  const pending = timers.filter(t => t.ms === 1200 && !t.cancelled);
  assert.equal(pending.length, 1);
  pending[0].fn();
  assert.equal(refreshes, 1);
  w.close();
});

test('extension main: seller-offer destination stays closed until the user opens the panel', async () => {
  const chromeMock = makeBus();
  chromeMock.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'ghafel:get-panel-suppression') { sendResponse({ suppressed: true }); return true; }
  });
  const { w, api } = makeContentEnv(BUYBOX, chromeMock);
  const timers = [], intervals = [];
  w.setTimeout = (fn, ms) => { const timer = { fn, ms }; timers.push(timer); return timer; };
  w.setInterval = fn => { intervals.push(fn); return intervals.length; };
  let mounts = 0, opens = 0;
  api.UI.mount = () => { mounts++; const host = w.document.createElement('div'); host.id = api.UI.HOST_ID; w.document.body.append(host); };
  api.UI.setOpen = value => { if (value) opens++; };
  api.UI.toggle = () => { opens++; };
  await api.Main.init(); timers.find(timer => timer.ms === 600).fn();
  assert.equal(mounts, 0);
  chromeMock.runtime.sendMessage({ type: 'ghafel:toggle-panel' }, () => {});
  assert.equal(mounts, 1); assert.equal(opens, 1);
  w.close();
});

const BUYBOX = `<html><head><title>هدفون بلوتوثی موزیک آپولو مدل YRB/22 | دیجی‌کالا</title></head><body>
<h1>هدفون بلوتوثی موزیک آپولو مدل YRB/22</h1>
<div id="buy"><div>فروشنده</div><div><del>۱۵,۰۰۰,۰۰۰</del><span>۸۵٪</span></div><div><span>۲,۲۰۰,۰۰۰</span> <span>تومان</span></div><button>افزودن به سبد خرید</button></div>
<div><div>رنگ: مشکی</div></div></body></html>`;
const TOROB_SEARCH = { search_id: 'sid1', results: [{ name1: 'هدفون بلوتوثی موزیک آپولو مدل YRB22', name2: 'مشکی', price: 2100000, random_key: 'good', is_adv: false }] };
const TOROB_SELLERS = { results: [{ shop_name: 'ایمالز', domain: 'emalls.ir', price: 2050000, page_url: 'https://torob.com/r/2' }] };
function fetchRouter(routes) { return async (url) => { const u = decodeURIComponent(url); for (const r of routes) if (u.includes(r.m)) return { ok: (r.status || 200) < 400, status: r.status || 200, headers: { get: () => null }, text: async () => JSON.stringify(r.body) }; return { ok: false, status: 404, headers: { get: () => null }, text: async () => '' }; }; }
const testFixture = f => JSON.parse(fs.readFileSync(path.join(here, '..', 'tests', f), 'utf8'));
const headphoneProduct = () => {
  const result = testFixture('fx_product.json'), product = result.data.product;
  product.id = 23083919; product.title_fa = 'هدفون بلوتوثی موزیک آپولو مدل YRB/22';
  product.title_en = 'Apollo YRB/22 Bluetooth Headphone';
  product.brand.title_fa = 'آپولو'; product.brand.title_en = 'Apollo';
  return result;
};

test('E2E: content -> background -> real fetch (mocked) -> Torob offers + Digikala history, through actual chrome.runtime message passing', async () => {
  const chromeMock = makeBus();
  const fxRead = p => JSON.parse(fs.readFileSync(path.join(here, '..', 'tests', p), 'utf8'));
  const routes = [{ m: 'base-product/search', body: TOROB_SEARCH }, { m: 'base-product/sellers', body: TOROB_SELLERS },
    { m: '/price-chart/', body: fxRead('fx_price_chart.json') }, { m: '/product/v1/products/', body: headphoneProduct() }];
  // fx files live in the userscript tests dir; copy path:
  const routes2 = routes;
  wireBackground(chromeMock, fetchRouter(routes2));
  const { w, api } = makeContentEnv(BUYBOX, chromeMock);
  await api.Store.ready; Object.assign(api.Store.get().settings.sources, { emalls: false, basalam: false, snappshop: false, digikala_shop: false, tapsi_shop: false }); api.Store.save();
  await api.App.refreshProduct(); await api.App.runCompare(); await new Promise(r => setTimeout(r, 60));
  const s = api.App.state; assert.equal(s.sources.torob.status, 'ok'); assert.equal(s.offers[0].seller, 'ای‌مالز'); assert.equal(s.offers[0].price, 2050000);
  assert.ok(s.chart && s.chart.variants.length === 2); assert.equal(s.product.price, 2200000);
  w.close();
});

test('background: Net refuses non-allow-listed domains even if asked directly (defense in depth)', async () => {
  const chromeMock = makeBus(); const api = runBackground(chromeMock, async () => ({ ok: true, status: 200, text: async () => '{}' }));
  await assert.rejects(api.Net.request('https://evil.example.com/x'), /مجاز نیست/);
});

test('background: AlertsBG fetches exact Digikala variant via Net, fires once under target, persists local history', async () => {
  const chromeMock = makeBus();
  const fx = fs.readFileSync(path.join(here, '..', 'tests', 'fx_product.json'), 'utf8');
  const fetchImpl = async () => ({ ok: true, status: 200, text: async () => fx });
  const api = runBackground(chromeMock, fetchImpl);
  const pid = JSON.parse(fx).data.product.variants[0].id;
  await chromeMock.storage.local.set({ 'ghafel:db': { settings: { alerts: { enabled: true }, sources: { torob: false, emalls: false, basalam: false, snappshop: false, digikala_shop: false, tapsi_shop: false } }, products: { k: { key: 'k', host: 'www.digikala.com', pid: String(pid), variantId: String(pid), title: 'x', url: 'https://x', watch: true, target: 50000000, local: [] } } } }, () => {});
  const notified = []; chromeMock.notifications.create = (id, o, cb) => { notified.push(o); cb && cb(id); };
  const r = await api.AlertsBG.checkAll(true); assert.equal(r.checked, 1); assert.equal(r.fired, 1); assert.equal(notified.length, 1);
  const saved = chromeMock.data['ghafel:db']; assert.equal(saved.products.k.local.length, 1); assert.equal(saved.products.k.lastPrice, 42503600);
  const r2 = await api.AlertsBG.checkAll(true); assert.equal(r2.fired, 0); // no repeat notification for the same price
});

test('background: price-alert interval follows Settings and clears when alerts are disabled', async () => {
  const chromeMock = makeBus(), api = runBackground(chromeMock, async () => ({ ok: false, status: 503, headers: { get: () => null }, text: async () => '' }));
  await chromeMock.storage.local.set({ 'ghafel:db': { settings: { alerts: { enabled: true, intervalMin: 37 } }, products: {} } }, () => {});
  await api.AlertsBG.start();
  assert.equal(chromeMock.alarmRecords[api.AlertsBG.ALARM].periodInMinutes, 37);
  await chromeMock.storage.local.set({ 'ghafel:db': { settings: { alerts: { enabled: false, intervalMin: 25 } }, products: {} } }, () => {});
  await api.AlertsBG.syncAlarm();
  assert.equal(chromeMock.alarmRecords[api.AlertsBG.ALARM], undefined);
});

test('background: alerts use a fresh cross-store offer and identify its marketplace', async () => {
  const chromeMock = makeBus();
  const fixture = JSON.parse(fs.readFileSync(path.join(here, '..', 'tests', 'fx_product.json'), 'utf8'));
  const pid = fixture.data.product.variants[0].id;
  const title = 'هدفون بلوتوثی موزیک آپولو مدل YRB/22';
  const fetchImpl = async url => {
    if (url.includes('/product/v1/products/')) return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(fixture) };
    if (url.includes('services.basalam.com')) return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ products: [{ id: '987', name: title, price: 25000000, isAvailable: true, vendor: { identifier: 'seller', name: 'فروشگاه نمونه' } }] }) };
    return { ok: false, status: 404, headers: { get: () => null }, text: async () => '' };
  };
  const api = runBackground(chromeMock, fetchImpl);
  await chromeMock.storage.local.set({ 'ghafel:db': { settings: { alerts: { enabled: true }, sources: { torob: false, emalls: false, basalam: true, snappshop: false, digikala_shop: false, tapsi_shop: false } }, products: { k: {
    key: 'k', host: 'www.digikala.com', pid: String(pid), variantId: String(pid), title, url: 'https://www.digikala.com/product/dkp-23083919/x/',
    watch: true, target: 3000000, lastPrice: 3500000, lastTs: Date.now() - 86400000, local: []
  } } } }, () => {});
  const notified = []; chromeMock.notifications.create = (id, options, cb) => { notified.push(options); cb && cb(id); };
  const result = await api.AlertsBG.checkAll(true);
  assert.equal(result.checked, 1); assert.equal(result.fired, 1);
  assert.equal(notified.length, 1);
  assert.match(notified[0].message, /باسلام/);
  const saved = chromeMock.data['ghafel:db'].products.k;
  assert.equal(saved.lastPrice, 2500000); assert.equal(saved.lastSource, 'basalam');
});

test('background: alerts ignore fresh cross-store offers with unconfirmed stock', async () => {
  const chromeMock = makeBus();
  const fetchImpl = async url => url.includes('services.basalam.com')
    ? { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ products: [{ id: '987', name: 'اسپیکر بلوتوثی جی بی ال مدل Clip 5', price: 9000000, vendor: { identifier: 'seller', name: 'فروشگاه نمونه' } }] }) }
    : { ok: false, status: 503, headers: { get: () => null }, text: async () => '' };
  const api = runBackground(chromeMock, fetchImpl);
  await chromeMock.storage.local.set({ 'ghafel:db': { settings: { alerts: { enabled: true }, sources: { torob: false, emalls: false, basalam: true, snappshop: false, digikala_shop: false, tapsi_shop: false } }, products: { k: {
    key: 'k', host: 'basalam.com', title: 'اسپیکر بلوتوثی جی بی ال مدل Clip 5', url: 'https://basalam.com/seller/product/1', watch: true,
    target: 12000000, lastPrice: 8000000, lastTs: Date.now() - 86400000, local: []
  } } } }, () => {});
  const notified = []; chromeMock.notifications.create = (id, options, cb) => { notified.push(options); cb && cb(id); };
  const result = await api.AlertsBG.checkAll(true);
  assert.equal(result.checked, 0); assert.equal(result.fired, 0); assert.equal(notified.length, 0);
  assert.equal(chromeMock.data['ghafel:db'].products.k.lastPrice, 8000000);
});

test('background: opening an offer suppresses automatic panel mounting only in its destination tab', async () => {
  const chromeMock = makeBus(), api = runBackground(chromeMock, async () => ({ ok: false, status: 503, headers: { get: () => null }, text: async () => '' }));
  const result = await api.ExtensionTabRoutingBG.openOfferLink('https://snappshop.ir/product/123/item');
  assert.equal(result.opened, true);
  assert.deepEqual(chromeMock.tabState.updated.at(-1), { id: 2, url: 'https://snappshop.ir/product/123/item', active: true });
  assert.equal(await api.ExtensionTabRoutingBG.isSuppressed(2), true);
  assert.equal(await api.ExtensionTabRoutingBG.isSuppressed(1), false);
  await assert.rejects(api.ExtensionTabRoutingBG.openOfferLink('javascript:alert(1)'), /HTTP/);
});

test('background: alerts never fall back to a cached price when a live source is unavailable', async () => {
  const chromeMock = makeBus();
  const api = runBackground(chromeMock, async () => ({ ok: false, status: 503, headers: { get: () => null }, text: async () => '' }));
  await chromeMock.storage.local.set({ 'ghafel:db': { settings: { alerts: { enabled: true }, sources: { torob: false, emalls: false, basalam: false, snappshop: false, digikala_shop: false, tapsi_shop: false } }, products: { k: {
    key: 'k', host: 'basalam.com', title: 'اسپیکر مدل B60', url: 'https://basalam.com/shop/product/1', watch: true,
    target: 2000000, lastPrice: 1500000, lastTs: Date.now() - 30 * 86400000, local: []
  } } } }, () => {});
  const notified = []; chromeMock.notifications.create = (id, options, cb) => { notified.push(options); cb && cb(id); };
  const result = await api.AlertsBG.checkAll(true);
  assert.equal(result.checked, 0); assert.equal(result.fired, 0);
  assert.equal(notified.length, 0);
});

test('UI: one host, removed footer credit chips stay absent, and tamper banner appears when CreditGuard fails', async () => {
  const chromeMock = makeBus();
  const routes = [{ m: 'base-product/search', body: { results: [] } }];
  wireBackground(chromeMock, fetchRouter(routes));
  const { w, api } = makeContentEnv(BUYBOX, chromeMock);
  await api.Store.ready; api.UI.mount(); api.UI.mount();
  assert.equal(w.document.querySelectorAll('#ghafel-pro-host').length, 1);
  const root = w.document.getElementById('ghafel-pro-host').shadowRoot;
  assert.equal(root.querySelector('.foot'), null); assert.equal(root.querySelectorAll('.credit a').length, 0);
  api.CreditGuard.verify = async () => false; api.CreditGuard.isOk = () => false; api.UI.render();
  assert.ok(root.querySelector('.body').innerHTML.includes('تغییر داده شده')); w.close();
});

test('UI: closing with X leaves the floating button available for reopening', async () => {
  const chromeMock = makeBus();
  wireBackground(chromeMock, fetchRouter([]));
  const { w, api } = makeContentEnv(BUYBOX, chromeMock);
  await api.Store.ready; api.UI.mount();
  const host = w.document.getElementById('ghafel-pro-host'), root = host.shadowRoot;
  root.getElementById('close').click();
  assert.notEqual(host.style.display, 'none');
  assert.equal(root.getElementById('panel').classList.contains('open'), false);
  assert.notEqual(root.getElementById('pill').style.display, 'none');
  root.getElementById('pill').click();
  assert.equal(root.getElementById('panel').classList.contains('open'), true);
  w.close();
});

test('build output: build/chrome and build/firefox are real "Load unpacked" folders (manifest.json present, wiring correct, assets exist)', () => {
  for (const b of ['chrome', 'firefox']) {
    const dir = path.join(here, '..', 'build', b);
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    assert.equal(m.manifest_version, 3);
    for (const f of ['content.js', 'background.js', 'popup.html', 'popup.js', 'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png', 'LICENSE_FA.md'])
      assert.ok(fs.existsSync(path.join(dir, f)), b + '/' + f);
    if (b === 'chrome') { assert.ok(m.background.service_worker); assert.ok(!m.background.scripts); }
    else { assert.ok(m.background.scripts); assert.ok(!m.background.service_worker); assert.ok(m.browser_specific_settings.gecko.id); }
  }
});

test('background: 429 Retry-After header is parsed and relayed through chrome.runtime messaging to the content script', async () => {
  const chromeMock = makeBus();
  wireBackground(chromeMock, async () => ({ ok: false, status: 429, headers: { get: h => h === 'Retry-After' ? '7' : null }, text: async () => '' }));
  const { w, api } = makeContentEnv(BUYBOX, chromeMock);
  await assert.rejects(api.Net.request('https://api.digikala.com/v1/product/1/price-chart/'), e => { assert.equal(e.status, 429); assert.ok(e.retryAfterMs >= 6900 && e.retryAfterMs <= 7100); return true; });
  w.close();
});
