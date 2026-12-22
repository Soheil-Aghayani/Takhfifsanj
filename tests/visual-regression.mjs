import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeEnv } from './test-env.mjs';
import { screenshotDifference } from './png-compare.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const visualDir = path.join(root, 'tests', 'visual');
const baselineDir = path.join(visualDir, 'baseline');
const currentDir = path.join(visualDir, 'current');
const update = process.argv.includes('--update');
const FIXED_NOW = Date.UTC(2026, 10, 25, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const tabs = ['compare', 'compare-offers', 'history', 'inspect', 'watch', 'settings'];
const sizes = [
  { id: 'compact', width: 460, height: 760, wide: false },
  { id: 'wide', width: 600, height: 850, wide: true }
];
const defaultChrome = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].find(file => fs.existsSync(file));
const chrome = process.env.CHROME_BIN || defaultChrome;

if (!chrome || !fs.existsSync(chrome)) throw new Error('Chrome/Edge پیدا نشد؛ مسیر را در CHROME_BIN قرار دهید.');
// Keep headless screenshots independent of an existing browser session.
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'takhfifsanj-visual-'));
process.on('exit', () => {
  try {
    const resolved = path.resolve(profile);
    if (path.dirname(resolved) === path.resolve(os.tmpdir()) && path.basename(resolved).startsWith('takhfifsanj-visual-'))
      fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 3 });
  } catch {}
});
if (!currentDir.startsWith(visualDir + path.sep)) throw new Error('مسیر خروجی تصویری خارج از tests/visual است.');
fs.rmSync(currentDir, { recursive: true, force: true });
fs.mkdirSync(currentDir, { recursive: true });
fs.mkdirSync(baselineDir, { recursive: true });

function renderFixture(tab, size) {
  const activeTab = tab === 'compare-offers' ? 'compare' : tab;
  const offerScroll = tab === 'compare-offers' ? 540 : 0;
  const { w, api } = makeEnv();
  const NativeDate = w.Date;
  w.Date = class FixedDate extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [FIXED_NOW])); }
    static now() { return FIXED_NOW; }
  };
  const db = api.Store.load();
  Object.assign(db.settings, {
    theme: 'dark', open: false, tab: activeTab, wide: size.wide, pos: { left: 6, top: 6 },
    sources: { torob: true, emalls: true, basalam: true, snappshop: true, digikala_shop: true, tapsi_shop: true }
  });
  api.Store.save();
  api.UI.mount();

  const state = api.App.state;
  const key = 'digikala:15969670|variant:920001';
  const product = {
    key, host: 'digikala.com', id: '15969670', variantId: '920001', variantTitle: 'سفید',
    title: 'پاوربانک سامسونگ 45 وات مدل EB-P4520 ظرفیت 20000 میلی‌آمپر ساعت',
    price: 4_500_000, priceSource: 'data-testid', seller: 'دیجی‌کالا', warranty: 'گارانتی ۱۸ ماهه'
  };
  state.product = product;
  state.key = key;
  state.sources = {
    torob: { status: 'ok', count: 8, note: 'قیمت‌ها دریافت شد', tried: ['پاوربانک سامسونگ EB-P4520'] },
    emalls: { status: 'ok', count: 5, note: 'قیمت‌ها دریافت شد' },
    basalam: { status: 'ok', count: 3, note: 'قیمت‌ها دریافت شد' },
    snappshop: { status: 'ok', count: 2, note: 'قیمت‌ها دریافت شد' },
    digikala_shop: { status: 'ok', count: 1, note: 'قیمت مستقیم دیجی‌کالا' },
    tapsi_shop: { status: 'ok', count: 1, note: 'قیمت‌های جست‌وجوی تپسی‌شاپ' }
  };
  state.offers = [
    ['torob', 'فروشگاه همراه', 4_280_000, .96, 'high'],
    ['emalls', 'دیجی‌کالا', 4_500_000, .94, 'high'],
    ['basalam', 'بازار دیجیتال', 4_390_000, .82, 'medium'],
    ['snappshop', 'فروشگاه موبایل', 4_720_000, .78, 'medium'],
    ['digikala_shop', 'دیجی‌کالا', 4_500_000, .94, 'high'],
    ['tapsi_shop', 'فروشگاه تپسی', 4_410_000, .84, 'medium']
  ].map(([sourceId, seller, price, matchConfidence, matchLevel], index) => api.Model.offer({
    sourceId, seller, price, matchConfidence, matchLevel,
    sellerUrl: `https://${sourceId === 'snappshop' ? 'snappshop.ir' : sourceId === 'digikala_shop' ? 'www.digikala.com' : sourceId === 'tapsi_shop' ? 'tapsi.shop' : sourceId + '.com'}/product/demo-${index + 1}`,
    matchTitle: 'پاوربانک سامسونگ مدل EB-P4520 ظرفیت 20000mAh توان 45W',
    ts: FIXED_NOW - index * 60_000,
    shippingInfo: index === 0 ? ['ارسال پستی'] : [], warrantyInfo: index === 1 ? ['گارانتی ۱۸ ماهه'] : [],
    shippingCost: sourceId === 'tapsi_shop' ? 85_000 : null,
    stockInfo: sourceId === 'digikala_shop' || sourceId === 'tapsi_shop' ? ['موجود'] : [],
    cityInfo: sourceId === 'snappshop' ? ['تهران'] : []
  }));
  state.sort = 'price';
  state.range = 90;
  const points = Array.from({ length: 30 }, (_unused, i) => ({
    t: FIXED_NOW - (29 - i) * DAY, price: 4_950_000 - (i % 7) * 55_000,
    rrp: 5_200_000, seller: i % 2 ? 'دیجی‌کالا' : 'فروشگاه همراه',
    warranty: 'گارانتی ۱۸ ماهه', marketable: true, day: `2026-10-${String(i + 1).padStart(2, '0')}`
  }));
  state.chart = { variants: [{ id: 0, title: 'سفید', points }, { id: 1, title: 'مشکی', points }], range: { days: 30 } };
  state.chartFetchedAt = FIXED_NOW;
  state.chartFromCache = false;
  state.chartStale = false;
  state.variantIdx = 0;
  state.variantExact = true;
  state.variantManual = false;

  const saved = api.Store.touchProduct(key, {
    ...product, watch: true, target: 4_200_000, lastPrice: product.price,
    lastTs: FIXED_NOW, lastSource: 'دیجی‌کالا', collectionId: 'electronics',
    local: points.slice(-8).map(point => ({ t: point.t, p: point.price, src: 'page:data-testid', variantId: product.variantId }))
  });
  saved.url = 'https://www.digikala.com/product/dkp-15969670/sample/';
  db.collections.electronics = { id: 'electronics', name: 'لوازم دیجیتال', icon: 'layers' };
  api.Store.save();
  api.UI.render();

  const host = w.document.getElementById(api.UI.HOST_ID);
  const shadow = host.shadowRoot;
  shadow.querySelector('#panel').classList.add('open');
  shadow.querySelector('#pill').style.display = 'none';
  const tabButtons = [...shadow.querySelectorAll('.tab')];
  const expected = ['compare', 'history', 'inspect', 'watch', 'settings'];
  if (tabButtons.length !== expected.length || tabButtons.some((button, i) => button.dataset.tab !== expected[i])) {
    throw new Error(`ترتیب پنج تب در snapshot ${tab}/${size.id} تغییر کرده است.`);
  }
  if (shadow.querySelectorAll('.tab.on').length !== 1 || !shadow.querySelector('.tab.on .tab-label')?.textContent.trim()) {
    throw new Error(`برچسب تب فعال در snapshot ${tab}/${size.id} خوانا نیست.`);
  }
  const css = shadow.querySelector('style')?.textContent || '';
  if (!/\.tab\.on \.tab-icon\{[^}]*visibility:hidden/.test(css) || !/\.card\{[^}]*margin-bottom:\s*9px/.test(css)) {
    throw new Error('قواعد نمایش آیکون تب و فاصلهٔ کارت‌ها در UI موجود نیست.');
  }
  const markup = shadow.innerHTML.replace('</style>', '</style><style>*{animation:none!important;transition:none!important;scroll-behavior:auto!important}</style>');
  const encoded = Buffer.from(markup, 'utf8').toString('base64');
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#e8eaf0}#ghafel-pro-host{position:fixed;left:6px;top:6px;z-index:2147483646}</style><div id="ghafel-pro-host"></div><script>const raw=atob('${encoded}');const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const shadow=document.getElementById('ghafel-pro-host').attachShadow({mode:'open'});shadow.innerHTML=new TextDecoder().decode(bytes);function placeIndicator(){const body=shadow.getElementById('body');if(${offerScroll})body.scrollTop=${offerScroll};const nav=shadow.getElementById('tabs'),indicator=nav?.querySelector('.tab-indicator'),active=nav?.querySelector('.tab.on');if(!nav||!indicator||!active)return;const navRect=nav.getBoundingClientRect(),activeRect=active.getBoundingClientRect(),labelWidth=active.querySelector('.tab-label')?.scrollWidth||0,width=Math.min(activeRect.width,Math.max(48,Math.ceil(labelWidth+12)));indicator.style.left=(activeRect.left-navRect.left+(activeRect.width-width)/2)+'px';indicator.style.top=((navRect.height-40)/2)+'px';indicator.style.width=width+'px';indicator.style.height='40px';indicator.style.opacity='1'}requestAnimationFrame(()=>requestAnimationFrame(placeIndicator));</script>`;
  w.close();
  return html;
}

const failures = [];
for (const size of sizes) for (const tab of tabs) {
  const name = `${tab}-${size.id}.png`;
  const htmlPath = path.join(currentDir, `${tab}-${size.id}.html`);
  const imagePath = path.join(currentDir, name);
  fs.writeFileSync(htmlPath, renderFixture(tab, size), 'utf8');
  const result = spawnSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--no-first-run',
    `--user-data-dir=${profile}`, '--disable-extensions',
    '--disable-background-networking', '--run-all-compositor-stages-before-draw',
    `--window-size=${size.width},${size.height}`, '--virtual-time-budget=1800', `--screenshot=${imagePath}`,
    pathToFileURL(htmlPath).href
  ], { encoding: 'utf8', timeout: 30_000, windowsHide: true });
  for (let i = 0; result.status === 0 && !fs.existsSync(imagePath) && i < 100; i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  if (result.error || result.status !== 0 || !fs.existsSync(imagePath)) {
    throw new Error(`گرفتن تصویر ${name} ناموفق بود: ${result.error?.message || result.stderr || result.stdout || `exit ${result.status}`}`);
  }
  if (update) {
    fs.copyFileSync(imagePath, path.join(baselineDir, name));
    console.log(`updated ${name}`);
  } else {
    const baselinePath = path.join(baselineDir, name);
    if (!fs.existsSync(baselinePath)) failures.push(`${name}: مرجع تصویری وجود ندارد`);
    else {
      // Ignore small antialiasing and indicator-position variations between Chromium runs.
      const difference = screenshotDifference(imagePath, baselinePath);
      if (difference > 0.001) failures.push(`${name}: تصویر با مرجع فرق دارد (${(difference * 100).toFixed(2)}٪)`);
      else console.log(`passed ${name}`);
    }
  }
}

if (update) {
  fs.writeFileSync(path.join(baselineDir, 'README.md'), [
    '# Visual UI references', '',
    'These screenshots come from the production Shadow DOM UI with deterministic product, offers, and history fixtures.',
    'The five product tabs are captured at 460×760 (compact panel) and 600×850 (wide panel).',
    'Regenerate intentionally with `npm run update:visual`; check the resulting PNGs before committing them.',
    'Run `npm run test:visual` before publishing. Chrome or Edge must be installed; set `CHROME_BIN` when it is outside the standard Windows paths.', ''
  ].join('\n'), 'utf8');
}
if (failures.length) {
  console.error(failures.join('\n'));
  console.error('اگر تغییر UI عمدی است، تصاویر جدید را ببینید و سپس `npm run update:visual` را اجرا کنید.');
  process.exitCode = 1;
} else {
  fs.rmSync(currentDir, { recursive: true, force: true });
  console.log(update ? 'visual references updated' : 'all visual snapshots match');
}
