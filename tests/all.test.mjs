import test from 'node:test'; import assert from 'node:assert/strict';
import { makeEnv, J } from './test-env.mjs';

test('match: accessories, model suffixes, package counts and explicit colors stay distinct', () => {
  const { api, w } = makeEnv();
  const check = (source, candidate) => api.Match.evaluate(source, candidate, { strict: true });
  assert.equal(check('گوشی سامسونگ Galaxy A07', 'قاب گوشی سامسونگ Galaxy A07').flags[0], 'category-mismatch');
  assert.equal(check('قاب گوشی سامسونگ Galaxy A07', 'گوشی سامسونگ Galaxy A07').flags[0], 'category-mismatch');
  assert.equal(check('گوشی آیفون iPhone 15 Pro Max', 'گوشی آیفون iPhone 15 Pro').flags[0], 'model-mismatch');
  assert.equal(check('گوشی آیفون iPhone 15 Pro', 'گوشی آیفون iPhone 15 Pro Max').flags[0], 'model-mismatch');
  assert.equal(check('شیر میهن بسته ۲ عددی', 'شیر میهن بسته ۳ عددی').flags[0], 'package-mismatch');
  assert.equal(check('شیر میهن بسته ۲ عددی', 'شیر میهن').flags[0], 'package-unverified');
  assert.equal(check('هدفون سامسونگ A07 مشکی', 'هدفون سامسونگ A07 سفید').flags[0], 'variant-mismatch');
  w.close();
});

test('match: storage and network must be confirmed when specified', () => {
  const { api, w } = makeEnv();
  const source = 'گوشی سامسونگ Galaxy A07 4G حافظه 64 رم 4';
  assert.equal(api.Match.evaluate(source, 'گوشی سامسونگ Galaxy A07', { strict: true }).flags[0], 'spec-unverified');
  assert.equal(api.Match.evaluate(source, 'گوشی سامسونگ Galaxy A07 5G حافظه 64 رم 4', { strict: true }).flags[0], 'spec-mismatch');
  assert.equal(api.Match.evaluate(source, 'گوشی سامسونگ Galaxy A07 4G حافظه 128 رم 64', { strict: true }).ok, false);
  w.close();
});

test('feedback: seller reports stay local to the seller and product reports affect Torob ranking', async () => {
  const { api, w } = makeEnv(); api.Store.load();
  const title = 'هدفون سامسونگ A07', product = { key: 'shop:1', id: '1', title, variantId: '' };
  const productKey = 'shop:1|variant|';
  const offer = { sourceId: 'torob', candidateId: 'bad', matchTitle: title, seller: 'فروشنده یک' };
  api.Store.setMatchFeedback(productKey, title, offer, 'wrong', { reason: 'seller' });
  assert.equal(api.Store.matchFeedbackFor(productKey, offer)?.reason, 'seller');
  assert.equal(api.Store.matchFeedbackFor(productKey, { ...offer, seller: 'فروشنده دو' }), null);
  api.Store.setMatchFeedback(productKey, title, offer, 'wrong', { reason: 'model' });
  const originalSearch = api.Sources.torob.search, originalSellers = api.Sources.torob.sellers;
  api.Sources.torob.search = async () => ({ results: ['bad', 'good'].map(random_key => ({ random_key, name1: title, price: 1000 })) });
  api.Sources.torob.sellers = async (_, row) => [{ ...offer, candidateId: row.random_key, price: 1000, flags: [] }];
  const result = await api.Sources.torob.fetch(product);
  assert.equal(result.chosenKey, 'good');
  api.Sources.torob.search = originalSearch; api.Sources.torob.sellers = originalSellers; w.close();
});

test('panel lifecycle: survives transient markup loss and respects navigation and manual opening', () => {
  const { api, w } = makeEnv();
  const lifecycle = api.PanelLifecycle.create();
  assert.equal(lifecycle.observe('/product/1', true), true);
  assert.equal(lifecycle.observe('/product/1', false), true);
  assert.equal(lifecycle.observe('/product/1', false), true);
  assert.equal(lifecycle.observe('/listing', false), true);
  assert.equal(lifecycle.observe('/listing', false), false);
  lifecycle.pin('/listing');
  assert.equal(lifecycle.observe('/listing', false), true);
  assert.equal(lifecycle.observe('/other', false), true);
  assert.equal(lifecycle.observe('/other', false), false);
  w.close();
});

test('UI: restores an open panel if the page removes the host', () => {
  const { api, w } = makeEnv(); api.Store.load(); api.UI.mount(); api.UI.setOpen(true);
  w.document.getElementById(api.UI.HOST_ID).remove(); api.UI.mount();
  assert.ok(w.document.getElementById(api.UI.HOST_ID).shadowRoot.querySelector('#panel').classList.contains('open'));
  api.UI.unmount(); w.close();
});

test('match: grouped phone storage and RAM and compound model codes remain distinct', () => {
  const { api, w } = makeEnv();
  const source = 'گوشی موبایل سامسونگ مدل Galaxy A07 4G ظرفیت 64 گیگابایت';
  const same = 'گوشی سامسونگ (چین) A07 4G | حافظه 64 رم 4 گیگابایت Samsung Galaxy A07 4G (China) 64/4 GB';
  assert.equal(api.Match.evaluate(source, same, { strict: true }).ok, true);
  assert.equal(api.Match.evaluate(source, same.replaceAll('64', '128'), { strict: true }).ok, false);
  const cable = 'کابل شارژ باسئوس مدل CATKLF-AL01 طول ۱ متر';
  assert.equal(api.Match.evaluate(cable, 'کابل شارژ بیسوس مدل CATKLF-AL01 طول ۱ متر', { strict: true }).ok, true);
  assert.equal(api.Match.evaluate(cable, 'کابل شارژ بیسوس مدل CATKLF-ALG1 طول ۱ متر', { strict: true }).ok, false);
  w.close();
});

test('manual search: a newer query wins over a slower previous response', async () => {
  const { api, w } = makeEnv(); const db = api.Store.load();
  for (const id of Object.keys(db.settings.sources)) db.settings.sources[id] = id === 'torob';
  api.App.state.product = api.Model.product({ title: 'محصول', host: 'example.com', url: 'https://example.com/product/1', id: '1' });
  const pending = new Map();
  api.Sources.registry.torob.fetch = (_, options) => new Promise(resolve => pending.set(options.query, resolve));
  const first = api.App.runCompare({ query: 'اول', freeSearch: true });
  const second = api.App.runCompare({ query: 'دوم', freeSearch: true });
  pending.get('دوم')({ status: 'ok', offers: [{ seller: 'دوم' }] }); await second;
  pending.get('اول')({ status: 'ok', offers: [{ seller: 'اول' }] }); await first;
  assert.equal(api.App.state.searchQuery, 'دوم');
  assert.deepEqual(Array.from(api.App.state.offers, offer => offer.seller), ['دوم']);
  assert.equal(api.App.state.running, false); w.close();
});

test('Jalali -> Gregorian matches jdatetime for 1395..1415 (every day)', () => {
  const { api } = makeEnv(); const fx = J('fx_jalali.json'); let n = 0;
  for (const [j, g] of Object.entries(fx)) { const t = api.U.jalaliToTime(j); assert.equal(api.U.isoDay(t), g, j); n++; }
  assert.ok(n > 7000);
});

test('differential: normalize / price parsers / title cleaner identical to 8.7', () => {
  const { api, old } = makeEnv();
  const samples = ['هدفون بلوتوثی موزیک آپولو مدل YRB/22', 'گوشی موبایل سامسونگ Galaxy A07 ظرفیت 64 گیگابایت | دیجی‌کالا', 'خرید شیر ۱ لیتری با قیمت روز', '۲٬۲۰۰٬۰۰۰ تومان', '15,000,000 ریال و 2,200,000 تومان', 'قیمت ۱۲۳۴۵ ت', 'كتاب يك', 'مدل TWSDX C22 اپولو - ۲۵۰ گرم - ترب'];
  for (const s of samples) {
    assert.equal(api.U.normalize(s), old.norm(s)); assert.deepEqual(api.U.pricesWithCurrency(s), old.cur(s)); assert.deepEqual(api.U.numbersIn(s), old.nums(s));
    assert.equal(api.Extract.cleanTitle(s), old.clean(s));
  }
  for (const d of ['digikala.com', 'ترب', 'www.emalls.ir', 'foo.com', 'Technolife', 'باسلام']) assert.equal(api.Extract.matchKnownSite(d), old.known(d));
});

test('extract: strips the Torob SEO prefix "خرید و قیمت" without leaving "و قیمت"', () => {
  const { api } = makeEnv();
  assert.equal(api.Extract.cleanTitle('خرید و قیمت ضد آفتاب فلوئیدی بی رنگ مای اسمارت دیفنس SPF50 | ترب'), 'ضد آفتاب فلوئیدی بی رنگ مای اسمارت دیفنس SPF50');
});

test('extract: Torob listing cards are not a page product, while /p/ details are', () => {
  const html = `<html><head><title>محصولات محبوب من</title><script type="application/ld+json">{"@type":"Product","name":"ضد آفتاب نمونه SPF50","offers":{"price":"250000"}}</script></head><body><h1>محصولات محبوب من</h1><article>ضد آفتاب نمونه SPF50</article></body></html>`;
  const listing = makeEnv(html, 'https://torob.com/browse7037d8aad8a7d9bed988d8/');
  assert.equal(listing.api.Extract.looksLikeProductPage(), false);
  const listingProduct = listing.api.Extract.product(listing.w.document);
  assert.equal(listingProduct.title, ''); assert.equal(listingProduct.price, null);
  const detail = makeEnv(html, 'https://torob.com/p/12345678/product-name/');
  assert.equal(detail.api.Extract.looksLikeProductPage(), true);
});

test('main: rapid SPA URL changes debounce automatic product refresh', () => {
  const html = `<html><head><script type="application/ld+json">{"@type":"Product","name":"محصول آزمایشی"}</script></head><body><h1>محصول آزمایشی</h1></body></html>`;
  const { api, w } = makeEnv(html, 'https://shop.example.com/product/1');
  api.Store.load();
  const timers = [], intervals = [];
  w.setTimeout = (fn, ms) => { const timer = { fn, ms, cancelled: false }; timers.push(timer); return timer; };
  w.clearTimeout = timer => { if (timer) timer.cancelled = true; };
  w.setInterval = fn => { intervals.push(fn); return intervals.length; };
  api.UI.mount = () => { const host = w.document.createElement('div'); host.id = api.UI.HOST_ID; w.document.body.append(host); };
  api.UI.unmount = () => w.document.getElementById(api.UI.HOST_ID)?.remove();
  let refreshes = 0; api.App.refreshProduct = () => { refreshes++; };
  api.Main.init();
  timers.find(t => t.ms === 600).fn();
  w.history.pushState({}, '', '/product/2'); intervals[0]();
  w.history.pushState({}, '', '/product/3'); intervals[0]();
  const pending = timers.filter(t => t.ms === 1200 && !t.cancelled);
  assert.equal(pending.length, 1);
  pending[0].fn();
  assert.equal(refreshes, 1);
  w.close();
});

test('differential: baseline match rule identical to 8.7 on a grid of pairs', () => {
  const { api, old } = makeEnv();
  const names = ['هدفون بلوتوثی موزیک آپولو مدل YRB/22', 'هدفون بلوتوث موزیک آپولو مدل TWSDX C22', 'گوشی سامسونگ Galaxy A07 64GB', 'Samsung Galaxy A07 64 GB گوشی موبایل', 'شیر کم چرب ۱ لیتری', 'شیر پرچرب ۲ لیتری', 'ماگ سرامیکی', 'هدفون آپولو YRB22 مشکی'];
  for (const a of names) for (const b of names) assert.equal(api.Match.baseline(a, b), old.base(a, b), a + ' | ' + b);
});

test('match: screenshot false-positive (YRB/22 vs TWSDX C22) is rejected; same model accepted', () => {
  const { api } = makeEnv(); const src = 'هدفون بلوتوثی موزیک آپولو مدل YRB/22';
  const bad = api.Match.evaluate(src, 'هدفون بلوتوث موزیک آپولو مدل TWSDX C22');
  assert.equal(bad.ok, false); assert.ok(bad.flags.includes('model-mismatch'));
  const good = api.Match.evaluate(src, 'هدفون بلوتوثی آپولو مدل YRB22 مشکی');
  assert.equal(good.ok, true); assert.notEqual(good.level, 'low'); assert.ok(good.score >= 0.65);
});

test('match: a known competing cable brand cannot pass on the same numeric model', () => {
  const { api } = makeEnv();
  const src = 'کابل USB-C روموس مدل 3241 طول 1.2 متر';
  const bad = api.Match.evaluate(src, 'کابل USB-C Baseus مدل 3241 طول 1.2 متر', { strict: true, brandAliases: ['روموس', 'Romoss'] });
  const good = api.Match.evaluate(src, 'کابل USB-C ROMOSS مدل 3241 طول 1.2 متر', { strict: true, brandAliases: ['روموس', 'Romoss'] });
  assert.equal(bad.ok, false); assert.ok(bad.flags.includes('brand-mismatch'));
  assert.equal(good.ok, true);
});

test('match: same generic model cannot bridge unrelated audio types or unknown brands', () => {
  const { api } = makeEnv();
  const source = 'اسپیکر بلوتوثی هیسکا مدل B60';
  const aliases = ['هیسکا', 'Hiska'];
  const wrongType = api.Match.evaluate(source, 'هدست مخصوص بازی بلوتوثی اونیکوما مدل B60', { strict: true, brandAliases: aliases });
  const wrongBrand = api.Match.evaluate(source, 'اسپیکر بلوتوثی اونیکوما مدل B60', { strict: true, brandAliases: aliases });
  const right = api.Match.evaluate(source, 'اسپیکر بلوتوثی هیسکا مدل B60', { strict: true, brandAliases: aliases });
  const weakContext = api.Match.evaluate('محصول بلوتوثی مدل B60', 'کالای بلوتوثی مدل B60', { strict: true });
  assert.equal(wrongType.ok, false); assert.ok(wrongType.flags.includes('category-mismatch'));
  assert.equal(wrongBrand.ok, false); assert.ok(wrongBrand.flags.includes('brand-mismatch'));
  assert.equal(weakContext.ok, false); assert.ok(weakContext.flags.includes('low-context'));
  assert.equal(right.ok, true);
});

test('match: spec mismatch (capacity) rejected, model w/o code flagged', () => {
  const { api } = makeEnv();
  assert.equal(api.Match.evaluate('گوشی سامسونگ Galaxy A07 ظرفیت 64 گیگابایت', 'گوشی سامسونگ Galaxy A07 ظرفیت 128 گیگابایت').ok, false);
  assert.equal(api.Match.evaluate('گوشی سامسونگ Galaxy A07 ظرفیت 64 گیگابایت', 'گوشی موبایل سامسونگ Galaxy A07 ظرفیت 64 گیگابایت').ok, true);
  const nc = api.Match.evaluate('شیر کم چرب میهن یک لیتری', 'شیر کم چرب میهن یک لیتری'); assert.ok(nc.flags.includes('no-model-code')); assert.ok(nc.score <= 0.85);
});

test('match: Samsung EB-P4520 power bank rejects a conflicting capacity, wattage, or product type', () => {
  const { api } = makeEnv();
  const source = 'پاوربانک سامسونگ 45 وات مدل EB-P4520 ظرفیت 20000 میلی‌آمپر ساعت';
  const aliases = ['سامسونگ', 'Samsung'];
  const match = title => api.Match.evaluate(source, title, { strict: true, brandAliases: aliases });
  assert.equal(match('پاوربانک 45W سامسونگ EB-P4520 ظرفیت 20000mAh').ok, true);
  assert.equal(match('پاوربانک 45W سامسونگ EB-P4520 ظرفیت 10000mAh').ok, false);
  assert.equal(match('پاوربانک 25W سامسونگ EB-P4520 ظرفیت 20000mAh').ok, false);
  assert.equal(match('شارژر سامسونگ 45W مدل EB-P4520 ظرفیت 20000mAh').ok, false);
});

test('match: cable lengths normalize across units and reject conflicting or mixed length evidence', () => {
  const { api } = makeEnv();
  const source = 'کابل تبدیل USB-C به USB-C انکر مدل Nylon A8753 طول 1.8 متر';
  assert.equal(api.Match.evaluate(source, 'کابل تبدیل USB-C به USB-C انکر مدل A8753 طول 180 سانتی‌متر', { strict: true }).ok, true);
  assert.equal(api.Match.evaluate(source, 'کابل تبدیل USB-C به USB-C انکر مدل A8753 طول 1 متر', { strict: true }).ok, false);
  assert.equal(api.Match.evaluate(source, source + ' مشخصات فنی: طول کابل 1 متر', { strict: true }).ok, false);
  assert.ok(api.Match.specCompatibility(source, 'کابل تبدیل USB-C به USB-C انکر مدل A8753').missing.includes('length'));
});

test('Torob: B&D polish shade survives generic brand metadata', () => {
  const { api } = makeEnv();
  const product = { title: 'لاک ناخن بی اند دی شماره N28', brand: 'متفرقه' };
  const torob = api.Sources.torob;
  assert.deepEqual(Array.from(torob.queries(product)).slice(0, 2), ['لاک ناخن بی اند دی N28', 'لاک ناخن B&D N28']);
  const match = name1 => torob.evalCand(product, { name1 }).ok;
  assert.equal(match('لاک ناخن بی اند دی N28 رنگ شیرشکلاتی حجم ۱۰ میل'), true);
  assert.equal(match('لاک ناخن B&D N28'), true);
  assert.equal(match('لاک ناخن B&D N29'), false);
  assert.equal(match('لاک ناخن برند دیگر N28'), false);
});

test('pressure cooker capacity remains a specification and appears in Torob search', () => {
  const { api } = makeEnv();
  const title = 'زودپز تفال مدل Clipso Minut Easy گنجایش 6 لیتر';
  const english = 'Tefal Clipso Minut Easy Pressure Cooker 6 L';
  assert.deepEqual(Array.from(api.Match.modelCodes(english)), []);
  assert.deepEqual(Array.from(api.Match.specs(english).l), [6]);
  assert.deepEqual(Array.from(api.Match.specs('زودپز تفال ۷/۵ لیتری').l), [7.5]);
  assert.ok(api.Match.specCompatibility(title, 'Tefal Clipso Minut Easy Pressure Cooker 7.5L').conflicts.includes('l'));
  const queries = api.Sources.torob.queries({ title, altTitles: [english] });
  assert.ok(queries.some(query => /6 لیتر$/.test(query)));
  assert.ok(queries.every(query => !query.includes('cooker6')));
  const row = { name1: 'زودپز تفال مدل P4620768 _ Minut Easy ظرفیت 6 لیتر', name2: 'Tefal P4620768 Minut Easy Pressure Cooker 6L' };
  const verdict = api.Sources.torob.evalCand({ title, altTitles: [english] }, row);
  assert.ok(verdict.ok && verdict.level !== 'low', JSON.stringify(verdict));
  assert.ok(api.Sources.torob.sameCandidateProduct({ name1: title }, row));
  const larger = { name1: 'زودپز تفال مدل P4624866 _ Minut Easy ظرفیت ۷٫۵ لیتر' };
  const differentSeries = { name1: 'زودپز تفال مدل P4620733 _ Minut Perfect ظرفیت ۶ لیتر' };
  for (const wrong of [larger, differentSeries]) {
    assert.equal(api.Sources.torob.evalCand({ title }, wrong).ok, false);
    assert.equal(api.Sources.torob.sameCandidateProduct(row, wrong), false);
  }
});

test('match feedback: wrong offer hides only for that product variant and can be restored', () => {
  const { api } = makeEnv(); api.Store.load();
  const offer = api.Model.offer({ sourceId: 'basalam', productId: '51697120', seller: 'mi home',
    sellerUrl: 'https://basalam.com/mihome/product/51697120', price: 7800000, matchTitle: 'کابل انکر A8753 طول 1 متر' });
  api.App.state.product = { key: 'digikala:19225108', variantId: '92294865', title: 'کابل انکر A8753 طول 1.8 متر', variantTitle: 'مشکی' };
  api.App.state.freeSearch = false;
  assert.equal(api.App.setMatchFeedback(offer, 'wrong', 'spec').verdict, 'wrong');
  assert.equal(api.App.partitionMatchFeedback([offer]).visible.length, 0);
  assert.equal(api.App.partitionMatchFeedback([offer]).rejected.length, 1);
  api.App.state.product.variantId = 'another-variant';
  assert.equal(api.App.partitionMatchFeedback([offer]).visible.length, 1);
  api.App.state.product.variantId = '92294865';
  assert.equal(api.App.setMatchFeedback(offer, null), null);
  assert.equal(api.App.partitionMatchFeedback([offer]).visible.length, 1);
});

test('match feedback: stable offer identity survives title edits but keeps recognized variants separate', () => {
  const { api } = makeEnv(); api.Store.load();
  const original = api.Model.offer({ sourceId: 'basalam', candidateId: '51697120', seller: 'mi home',
    sellerUrl: 'https://basalam.com/mihome/product/51697120?utm_source=Torob', price: 7800000,
    matchTitle: 'کابل انکر A8753 طول 1.8 متر رنگ مشکی' });
  api.Store.setMatchFeedback('digikala:19225108|variant:92294865', 'کابل انکر مشکی', original, 'wrong', { reason: 'spec' });
  const renamed = api.Model.offer({ ...original, candidateId: '51697120', matchTitle: 'کابل USB-C انکر مدل A8753، 180 سانتی‌متر، مشکی' });
  const otherVariant = api.Model.offer({ ...original, candidateId: '51697120', matchTitle: 'کابل انکر A8753 طول 1.8 متر رنگ قرمز' });
  assert.equal(api.Store.matchFeedbackFor('digikala:19225108|variant:92294865', renamed)?.verdict, 'wrong');
  assert.equal(api.Store.matchFeedbackFor('digikala:19225108|variant:92294865', otherVariant), null);
});

test('match: code-free title similarity remains below model-backed scores', () => {
  const { api } = makeEnv();
  const result = api.Match.evaluate('کابل شارژ روموس USB-C', 'کابل شارژ روموس USB-C', { strict: true, brandAliases: ['روموس', 'Romoss'] });
  assert.equal(result.ok, true); assert.equal(result.score, 0.72); assert.equal(result.level, 'medium');
});

test('Torob: current page title rejects a same-code product from another type and brand', () => {
  const { api } = makeEnv();
  const product = api.Model.product({ title: 'اسپیکر بلوتوثی هیسکا مدل B60' });
  product.brand = 'هیسکا'; product.brandEn = 'Hiska'; product.brandAliases = ['هیسکا', 'Hiska'];
  const result = api.Sources.torob.evalCand(product, { name1: 'هدست مخصوص بازی بلوتوثی اونیکوما', name2: 'مدل B60' });
  assert.equal(result.ok, false);
  assert.ok(result.flags.includes('category-mismatch') || result.flags.includes('brand-mismatch'));
});

test('Digikala price-chart parser on the REAL API fixture: rial->toman, Jalali dates, gaps kept', () => {
  const { api } = makeEnv(); const c = api.Sources.dk.parseChart(J('fx_price_chart.json'));
  assert.equal(c.variants.length, 2); const v = c.variants[0];
  assert.equal(v.points[0].price, 34500000); assert.equal(v.points[0].rrp, 34500000);
  assert.equal(api.U.isoDay(v.points[0].t), '2026-09-29'); assert.equal(v.points[0].day, '1405/07/07');
  assert.equal(v.points[0].source, 'digikala:price-chart'); assert.equal(c.range.days, 4);
  assert.equal(c.variants[1].points.every(p => p.marketable === false), true);
  assert.equal(api.Sources.dk.parseChart({ data: {} }), null);
  const pick = api.Sources.dk.pickVariant(c, 'مشکی'); assert.equal(pick.variant.title, 'مشکی'); assert.equal(pick.exact, true);
});

test('Digikala product parser on the REAL API fixture: exact variant, rrp only when discounted', () => {
  const { api } = makeEnv(); const fx = J('fx_product.json');
  const id = String(fx.data.product.variants[0].id);
  const d = api.Sources.dk.parseProduct(fx, id);
  assert.equal(d.exact, true); assert.equal(d.chosen.price, 42503600); assert.equal(d.chosen.rrp, null); assert.ok(d.lowest30dOfficial > 0);
  assert.equal(api.Sources.dk.parseProduct(fx, '1').exact, false);
});

const BUYBOX = `<html><head><title>هدفون بلوتوثی موزیک آپولو مدل YRB/22 | دیجی‌کالا</title></head><body>
<h1>هدفون بلوتوثی موزیک آپولو مدل YRB/22</h1>
<div id="buy"><div>فروشنده</div><div><del>۱۵,۰۰۰,۰۰۰</del><span>۸۵٪</span></div><div><span>۲,۲۰۰,۰۰۰</span> <span>تومان</span></div><button>افزودن به سبد خرید</button></div>
<div><div>رنگ: مشکی</div></div></body></html>`;

test('extract (8.7 port) on Digikala-like buy box: price from buy bar, struck price = claimed old', () => {
  const { api, w } = makeEnv(BUYBOX);
  const p = api.Extract.product(w.document);
  assert.equal(p.price, 2200000); assert.equal(p.priceSource, 'نوار خرید'); assert.equal(p.oldPrice, 15000000);
  assert.equal(p.id, '23083919'); assert.equal(p.variantId, '91941577'); assert.equal(p.color, 'مشکی');
  assert.ok(p.title.includes('YRB/22')); assert.equal(api.Extract.looksLikeProductPage(), true);
});

test('extract: ignores the cheaper-price banner and keeps the product price', () => {
  const html = BUYBOX.replace('<div><span>۲,۲۰۰,۰۰۰</span>', '<div>این کالا را «۲۳۷,۰۰۰ تومان» ارزان‌تر بخرید</div><div><span>۱۱,۲۳۷,۰۰۰</span>');
  const { api, w } = makeEnv(html);
  const p = api.Extract.product(w.document);
  assert.equal(p.price, 11237000);
  assert.equal(p.priceSource, 'نوار خرید');
});

test('extract: Digikala nested savings banner cannot replace the current buy-box price', () => {
  const html = `<html><body><h1>اسپیکر بلوتوثی قابل حمل جی بی ال مدل Clip5</h1>
  <div id="buy">
    <div class="savings"><span>این کالا را «<div>۲۳۷,۰۰۰ تومان</div>» ارزان‌تر بخرید</span></div>
    <div class="prices"><span class="line-through" data-testid="price-no-discount">۱۲,۷۶۹,۳۰۰</span>
      <span>۱۲٪</span><span data-testid="price-final"><div>۱۱,۲۳۷,۰۰۰</div></span></div>
    <button>افزودن به سبد خرید</button>
  </div></body></html>`;
  const { api, w } = makeEnv(html);
  const p = api.Extract.product(w.document);
  assert.equal(p.price, 11237000);
  assert.equal(p.oldPrice, 12769300);
  assert.equal(p.priceSource, 'data-testid');
});

test('extract: JSON-LD unit reconciliation (rial vs toman) like 8.7', () => {
  const { api } = makeEnv();
  const R = (a, b) => JSON.stringify(api.Extract.reconcileJsonLd(a, b));
  assert.equal(R({ raw: 22000000, cur: 'IRR' }, 2200000), JSON.stringify({ price: 2200000, note: '' }));
  assert.equal(R({ raw: 22000000, cur: '' }, 2200000), JSON.stringify({ price: 2200000, note: ' (واحد JSON-LD اصلاح شد)' }));
  assert.equal(api.Extract.reconcileJsonLd({ raw: 9999999, cur: 'IRR' }, 2200000), null);
});

// ---- analysis: SYNTHETIC series, used only in tests ----
const mk = (api, prices, opt = {}) => prices.map((p, i) => api.Model.point({ t: Date.UTC(2026, 8, 1, 12) + i * 86400000, price: p, rrp: opt.rrp?.[i] ?? null, seller: opt.seller || 'A', marketable: p != null, source: 'test' })).filter(x => x.price != null);
const flat = (n, v) => Array(n).fill(v);
const inspectAtEnd = (api, pts, ctx = {}) => api.Analysis.inspect(pts, { now: pts.length ? pts[pts.length - 1].t : Date.now(), ...ctx });

test('inspector: insufficient data is never turned into a verdict', () => {
  const { api } = makeEnv();
  assert.equal(inspectAtEnd(api, mk(api, flat(8, 100)), { currentPrice: 70 }).verdict, 'insufficient');
  assert.equal(api.Analysis.inspect([]).verdict, 'insufficient');
  const r = inspectAtEnd(api, mk(api, flat(25, 100)), { currentPrice: 100 }); assert.equal(r.verdict, 'insufficient'); assert.equal(r.detail, 'no-drop');
});
test('inspector: genuine drop is confirmed', () => {
  const { api } = makeEnv(); const r = inspectAtEnd(api, mk(api, [...flat(28, 1000), ...flat(2, 800)]), { currentPrice: 800, claimedOld: 1000 });
  assert.equal(r.verdict, 'confirmed'); assert.ok(Math.abs(r.numbers.realDropPct - 20) < 0.01);
});
test('inspector: price raised before campaign -> rise-signal (with explanation, not accusation)', () => {
  const { api } = makeEnv(); const s = [...flat(20, 1000), ...flat(6, 1500), ...flat(4, 900)];
  const r = inspectAtEnd(api, mk(api, s), { currentPrice: 900, claimedOld: 1500 });
  assert.equal(r.verdict, 'rise-signal'); assert.ok(r.signals.some(x => x.code === 'pre-rise')); assert.ok(r.reasons[0].includes('اثبات تخلف نیست'));
});
test('inspector: inflated claimed discount vs real baseline -> rise-signal', () => {
  const { api } = makeEnv(); const r = inspectAtEnd(api, mk(api, flat(30, 1000)), { currentPrice: 950, claimedOld: 2000 });
  assert.equal(r.verdict, 'rise-signal'); assert.ok(r.signals.some(x => x.code === 'claim-gap'));
});
test('inspector: stale history cannot certify a current discount', () => {
  const { api } = makeEnv(); const pts = mk(api, [...flat(28, 1000), ...flat(2, 800)]);
  const r = api.Analysis.inspect(pts, { currentPrice: 800, now: pts.at(-1).t + 8 * 86400000 });
  assert.equal(r.verdict, 'insufficient'); assert.equal(r.detail, 'stale'); assert.equal(r.confidence, 'low');
});
test('inspector: ambiguous multi-variant history cannot be compared without user confirmation', () => {
  const { api } = makeEnv(); const pts = mk(api, [...flat(28, 1000), ...flat(2, 800)]);
  const r = inspectAtEnd(api, pts, { currentPrice: 800, variantCount: 3, variantVerified: false });
  assert.equal(r.verdict, 'insufficient'); assert.equal(r.detail, 'variant-ambiguous');
  const confirmed = inspectAtEnd(api, pts, { currentPrice: 800, variantCount: 3, variantVerified: true });
  assert.equal(confirmed.verdict, 'confirmed');
});
test('inspector: a reference price below current price is not treated as an advertised discount', () => {
  const { api } = makeEnv(); const r = inspectAtEnd(api, mk(api, flat(30, 1000)), { currentPrice: 950, claimedOld: 900 });
  assert.equal(r.numbers.claimedOld, null); assert.equal(r.numbers.claimedPct, null);
});
test('stats: gaps are not interpolated; non-marketable excluded; heldLow ignores one-day dip', () => {
  const { api } = makeEnv(); const pts = mk(api, [100, 100, 50, 100, 100]); pts.splice(1, 1);
  const st = api.Analysis.stats(pts); assert.equal(st.count, 4); assert.equal(st.missingDays, 1); assert.equal(st.min, 50); assert.equal(st.heldLow, 100);
});
test('advisor: only trusted offers count; suspicious ones are ignored', () => {
  const { api } = makeEnv(); const O = (price, level) => api.Model.offer({ sourceId: 'torob', seller: 'S' + price, price, matchLevel: level, matchConfidence: .9 });
  const a = api.Analysis.advise({ current: 1000, offers: [O(500, 'low'), O(900, 'high')], hostKey: 'digikala.com' });
  assert.ok(a.points[0].text.includes('S900')); assert.ok(!a.points.some(p => p.text.includes('S500')));
  assert.equal(api.Analysis.advise({ current: null }).headline, 'قیمت فعلی پیدا نشد');
});

test('store: local history dedup, cap, never mixed with store history', () => {
  const { api } = makeEnv(); api.Store.load(); const p = api.Store.touchProduct('k'); const t0 = Date.now();
  assert.equal(api.Store.recordLocal(p, 100, 'x', t0), true); assert.equal(api.Store.recordLocal(p, 100, 'x', t0 + 1000), false);
  assert.equal(api.Store.recordLocal(p, 90, 'x', t0 + 2000), true); assert.equal(p.local.length, 2); assert.equal(api.Store.recordLocal(p, 0, 'x'), false);
  api.Store.save(); assert.ok(JSON.parse(globalThis.__x = JSON.stringify(1)) === 1);
});

test('export/import CSV roundtrip; store rows are never imported as local', () => {
  const { api } = makeEnv(); api.Store.load(); api.Store.touchProduct('k', { title: 'T' });
  const csv = 'product_key,title,date_iso,price_toman,kind,source\nk,T,2026-09-01,100,store,digikala:price-chart\nk,T,2026-09-02T10:00:00.000Z,90,local,manual';
  const rows = api.Exporter.parseCsv(csv); assert.equal(rows.length, 1); assert.equal(api.Exporter.importLocal('k', rows), 1); assert.equal(api.Exporter.importLocal('k', rows), 0);
  assert.throws(() => api.Exporter.parseCsv('a,b\n1,2'));
});

test('finance plan clipboard export follows v1 schema and keeps only canonical offer details', () => {
  const { api } = makeEnv();
  const checkedAt = Date.UTC(2026, 10, 25, 12, 0, 0);
  const product = {
    title: 'کابل انکر مدل A8753', variantTitle: 'مشکی',
    url: 'https://www.digikala.com/product/dkp-1/cable/?variant_id=42&utm_source=mail#price'
  };
  const offer = api.Model.offer({
    sourceId: 'basalam', seller: 'فروشگاه نمونه', price: 1_234_000,
    shippingCost: null, availabilityStatus: 'unknown', ts: checkedAt,
    sellerUrl: 'https://shop.example/product/1?variant_id=42&utm_campaign=test&torob_clid=abc#seller'
  });
  const json = api.Exporter.financeOfferJson(product, offer), data = JSON.parse(json);
  assert.deepEqual(Object.keys(data), ['schema', 'title', 'variant', 'seller', 'priceToman', 'shippingToman', 'stockStatus', 'url', 'source', 'checkedAt']);
  assert.deepEqual(data, {
    schema: 'ir.soheilaghayani.finance.offer/v1', title: 'کابل انکر مدل A8753', variant: 'مشکی', seller: 'فروشگاه نمونه',
    priceToman: 1_234_000, shippingToman: null, stockStatus: 'unknown',
    url: 'https://shop.example/product/1?variant_id=42', source: 'Takhfifsanj', checkedAt: new Date(checkedAt).toISOString()
  });
  const redirectOffer = api.Model.offer({ sourceId: 'emalls', seller: 'فروشگاه نمونه', price: 1, sellerUrl: 'https://click.emalls.ir/click?itemid=1&sig=secret' });
  assert.equal(JSON.parse(api.Exporter.financeOfferJson(product, redirectOffer)).url, 'https://www.digikala.com/product/dkp-1/cable/?variant_id=42');
  assert.throws(() => api.Exporter.financeOfferJson({ url: '' }, api.Model.offer({ seller: 'فروشگاه', price: 1 })), /پیوند معتبر/);
});

test('UI: finance plan copy action works in both offer card and table views', async () => {
  const { api, w } = makeEnv();
  api.Store.load();
  const key = 'digikala.com:finance-copy';
  api.Store.get().settings.tab = 'compare';
  Object.assign(api.App.state, {
    tab: 'compare', key,
    product: { key, host: 'digikala.com', id: '1', title: 'اسپیکر نمونه Clip 5', variantTitle: 'صورتی', variantId: '42', price: 1200000, url: 'https://www.digikala.com/product/dkp-1/speaker/?variant_id=42' },
    sources: { torob: { status: 'ok', count: 1 } },
    offers: [api.Model.offer({ sourceId: 'torob', seller: 'فروشگاه نمونه', price: 1100000, availabilityStatus: 'available', shippingCost: null, sellerUrl: 'https://shop.example/product/1', ts: Date.UTC(2026, 10, 25) })],
    freeSearch: false, running: false, table: false, showAll: false, sort: 'price'
  });
  let copied = '';
  Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; } } });
  api.UI.mount();
  const root = w.document.getElementById('ghafel-pro-host').shadowRoot;
  let button = root.querySelector('.offer-copy');
  assert.ok(button, 'offer card should expose the clipboard action');
  button.click(); await new Promise(resolve => w.setTimeout(resolve, 0));
  assert.equal(JSON.parse(copied).variant, 'صورتی');
  assert.equal(button.dataset.copyState, 'success');
  root.querySelector('[data-act="toggleTable"]').click();
  button = root.querySelector('.offer-copy');
  assert.ok(button, 'table row should expose the clipboard action');
  button.click(); await new Promise(resolve => w.setTimeout(resolve, 0));
  assert.equal(JSON.parse(copied).seller, 'فروشگاه نمونه');
  w.close();
});

test('match-learning export contains only explicit labels and product titles, not user or listing identifiers', () => {
  const { api, w } = makeEnv(); api.Store.load();
  const offer = api.Model.offer({ sourceId: 'tapsi_shop', seller: 'فروشنده نمونه', sellerUrl: 'https://tapsi.shop/product/private-id/item', productId: 'private-id', price: 123000, matchTitle: 'کابل مدل A8753 طول 1.8 متر' });
  api.Store.setMatchFeedback('digikala.com:19225108|variant:92294865', 'کابل انکر مدل A8753 طول 1.8 متر · مشکی', offer, 'wrong', { reason: 'spec' });
  const exported = api.Exporter.matchFeedbackJson(), data = JSON.parse(exported);
  assert.deepEqual(data.samples, [{ sourceId: 'tapsi_shop', sourceTitle: 'کابل انکر مدل A8753 طول 1.8 متر · مشکی', candidateTitle: 'کابل مدل A8753 طول 1.8 متر', verdict: 'wrong', reason: 'spec', evidence: [] }]);
  assert.doesNotMatch(exported, /private-id|19225108|92294865|tapsi\.shop|123000|فروشنده نمونه/);
  w.close();
});

// ---- network layer ----
test('Net: refuses non-allow-listed domains', async () => {
  const { api } = makeEnv({}.x, undefined, { GM_xmlhttpRequest: () => { throw new Error('must not be called'); } });
  await assert.rejects(api.Net.request('https://evil.example.com/x'), /دامنهٔ مجاز نیست/);
});

// ---- integration with MOCKED network (shapes taken from the 8.7 code and the real Digikala fixtures) ----
function mockGM(routes) {
  return (o) => { const hit = routes.find(r => o.url.includes(r.m)); setTimeout(() => hit ? o.onload({ status: hit.status || 200, responseText: JSON.stringify(hit.body) }) : o.onload({ status: 404, responseText: '' }), 0); };
}
const TOROB_SEARCH = { search_id: 'sid1', results: [
  { name1: 'هدفون بلوتوث موزیک آپولو مدل TWSDX C22', name2: '', price: 2590000, random_key: 'bad', is_adv: false },
  { name1: 'هدفون بلوتوثی موزیک آپولو مدل YRB22', name2: 'مشکی', price: 2100000, random_key: 'good', is_adv: false }] };
const TOROB_SELLERS = { results: [
  { shop_name: 'دیجی‌کالا', domain: 'digikala.com', price: 2200000, page_url: 'https://torob.com/r/1' },
  { shop_name: 'ایمالز', domain: 'emalls.ir', price: 2050000, page_url: 'https://torob.com/r/2', more_info: { shipping_types: ['پست', 'تیپاکس'], free_shipping: true }, guarantee_info: { status: 'enabled', title: 'گارانتی اصالت' } },
  { shop_name: 'ایمالز', domain: 'emalls.ir', price: 2150000, page_url: 'https://torob.com/r/3' },
  { shop_name: 'shop.example.ir', price: 1990000, page_url: 'https://torob.com/r/4' }] };
const headphoneProduct = () => {
  const result = J('fx_product.json'), product = result.data.product;
  product.id = 23083919; product.title_fa = 'هدفون بلوتوثی موزیک آپولو مدل YRB/22';
  product.title_en = 'Apollo YRB/22 Bluetooth Headphone';
  product.brand.title_fa = 'آپولو'; product.brand.title_en = 'Apollo';
  return result;
};
const torobOnly = api => { for (const id of ['emalls', 'basalam', 'snappshop', 'digikala_shop', 'tapsi_shop']) api.Store.get().settings.sources[id] = false; api.Store.save(); };

test('Digikala Shop: converts rial, checks exact title, and only exposes source-backed warranty/stock', async () => {
  const title = 'پاوربانک سامسونگ 45 وات مدل EB-P4520 ظرفیت 20000 میلی‌آمپر ساعت';
  const result = { data: { widgets: [{ type: 'vertical_product_listing', data: { widgets: [
    { type: 'product', data: { id: '15969670', title_fa: title, status: 'marketable', url: { uri: '/product/dkp-15969670/power-bank/' }, default_variant: { price: { selling_price: 50000000 }, seller: { title: 'فروشندهٔ دیجی‌کالا' }, warranty: { title_fa: 'گارانتی ۱۸ ماهه' } } } },
    { type: 'product', data: { id: '15969671', title_fa: title, status: 'marketable', properties: { is_ad: true }, default_variant: { price: { selling_price: 45000000 } } } }
  ] } }] } };
  const { api, w } = makeEnv('<html><body></body></html>', undefined, { GM_xmlhttpRequest: mockGM([{ m: '/discovery/api/v2/search', body: result }]) });
  const product = api.Model.product({ id: '15969670', title });
  const fetched = await api.Sources.digikalaShop.fetch(product);
  assert.equal(fetched.offers.length, 1);
  assert.equal(fetched.offers[0].price, 5000000);
  assert.deepEqual(Array.from(fetched.offers[0].warrantyInfo), ['گارانتی ۱۸ ماهه']);
  assert.deepEqual(Array.from(fetched.offers[0].stockInfo), ['موجود']);
  assert.equal(fetched.offers[0].shippingCost, null);
  w.close();
});

test('Tapsi Shop: anonymous public search keeps price, shipping cost, stock and seller as explicit API data', async () => {
  const title = 'کابل تبدیل USB-C به USB-C انکر مدل Nylon A8753 طول 1.8 متر';
  const routes = [{ m: '/SearchView', body: { data: { searchResult: { items: [{ product: { name: title, finalPrice: 1250000, hsin: 'hsin-1', slug: 'anker-a8753', availability: true, shipping_cost_toman: 85000, deliveryBadge: { expressText: 'فروشنده', shippingText: 'ارسال فوری' }, shippingByVendorBadge: { title: 'فروشنده' } }, store: { name: 'فروشگاه نمونه' } }] } } } }];
  const requests = [], mock = mockGM(routes);
  const { api, w } = makeEnv('<html><body></body></html>', undefined, { GM_xmlhttpRequest: options => { requests.push({ url: options.url, anonymous: options.anonymous }); return mock(options); } });
  const product = api.Model.product({ id: '19225108', title });
  const fetched = await api.Sources.tapsiShop.fetch(product);
  assert.equal(fetched.offers.length, 1);
  assert.equal(fetched.offers[0].price, 1250000);
  assert.equal(fetched.offers[0].shippingCost, 85000);
  assert.deepEqual(Array.from(fetched.offers[0].shippingInfo), ['روش اعلام‌شدهٔ تپسی‌شاپ: فروشنده', 'روش اعلام‌شدهٔ تپسی‌شاپ: ارسال فوری']);
  assert.deepEqual(Array.from(fetched.offers[0].stockInfo), ['موجود']);
  assert.equal(fetched.offers[0].seller, 'فروشگاه نمونه');
  assert.equal(fetched.offers[0].sellerUrl, 'https://tapsi.shop/product/hsin-1/anker-a8753');
  assert.equal(requests.length, 2);
  assert.ok(requests.every(request => request.anonymous === true));
  assert.ok(requests.every(request => /^https:\/\/qcommercegw\.tapsi\.shop\//.test(request.url)));
  w.close();
});

test('SnappShop search rejects a different product sharing generic model B60', async () => {
  const wrong = { title: 'هدست مخصوص بازی بلوتوثی اونیکوما مدل B60', href: '/product/snp-wrong-b60', price: { discounted_price: 5475000 } };
  const right = { title: 'اسپیکر بلوتوثی هیسکا مدل B60', href: '/product/snp-right-b60', price: { discounted_price: 6090000 } };
  const routes = [
    { m: '/guest/v2/token', body: { data: { token: 'test-token' } } },
    { m: '/search/v1', body: { data: { structure: [{ items: [wrong, right] }] } } }
  ];
  const { api } = makeEnv('<html><body></body></html>', undefined, { GM_xmlhttpRequest: mockGM(routes) });
  const prod = api.Model.product({ title: 'اسپیکر بلوتوثی هیسکا مدل B60' });
  prod.brand = 'هیسکا'; prod.brandEn = 'Hiska'; prod.brandAliases = ['هیسکا', 'Hiska'];
  const result = await api.Sources.snappshop.fetch(prod);
  assert.equal(result.offers.length, 1);
  assert.equal(result.offers[0].matchTitle, right.title);
  assert.ok(result.rejected >= 1);
});

test('Basalam: detail page rejects the A8753 listing whose description identifies A8752 and a 1m cable', async () => {
  const sourceTitle = 'کابل تبدیل USB-C به USB-C انکر مدل Nylon A8753 طول 1.8 متر';
  const row = { id: 51697120, name: 'کابل تبدیل USB-C به USB-C انکر مدل Nylon A8753', price: 78000000,
    IsAvailable: true, IsSaleable: true, status: { title: 'در دسترس' }, vendor: { identifier: 'mihome', name: 'mi home' } };
  const html = '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps: { product: {
    id: 51697120, title: row.name, description: 'کابل تبدیل USB-C به USB-C انکر مدل A8752. طول کابل: 1 متر',
    isSaleable: true, canAddToCart: true, status: { title: 'در دسترس' }, hasSelectableVariation: false, variants: []
  } } } }) + '</script>';
  const { api } = makeEnv('<html><body></body></html>', undefined, { GM_xmlhttpRequest: o => setTimeout(() => o.onload({ status: 200, responseText: html }), 0) });
  const product = api.Model.product({ title: sourceTitle });
  const parsed = api.Sources.basalam.parseProductPage(html);
  assert.equal(parsed.id, '51697120'); assert.equal(parsed.saleable, true); assert.ok(parsed.detailText.includes('طول کابل: 1 متر'));
  api.Sources.basalam.search = async () => ({ products: [row] });
  const result = await api.Sources.basalam.fetch(product, { query: 'Anker A8753' });
  assert.equal(result.offers.length, 0); assert.equal(result.rejected, 1);
});

test('Basalam: vague result is accepted only after its live detail page confirms the exact length', async () => {
  const { api } = makeEnv();
  const sourceTitle = 'کابل تبدیل USB-C به USB-C انکر مدل Nylon A8753 طول 1.8 متر';
  const product = api.Model.product({ title: sourceTitle });
  const row = { id: 51697121, name: 'کابل تبدیل USB-C به USB-C انکر مدل Nylon A8753', price: 78000000,
    IsAvailable: true, IsSaleable: true, status: { title: 'در دسترس' }, vendor: { identifier: 'mihome', name: 'mi home' } };
  const html = '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps: { product: {
    id: 51697121, title: row.name, description: 'کابل تبدیل USB-C به USB-C انکر مدل A8753 با طول 180 سانتی‌متر',
    isSaleable: true, canAddToCart: true, status: { title: 'در دسترس' }, hasSelectableVariation: false, variants: []
  } } } }) + '</script>';
  api.Sources.basalam.search = async () => ({ products: [row] });
  api.Sources.basalam.productDetails = async () => api.Sources.basalam.parseProductPage(html);
  const result = await api.Sources.basalam.fetch(product, { query: 'Anker A8753' });
  assert.equal(result.offers.length, 1); assert.equal(result.offers[0].matchTitle, row.name);
  assert.equal(result.offers[0].dataSource, 'basalam:guest-product-search+product-page');
});

test('torob: keeps the user-provided product redirect and still excludes the named Basalam page', async () => {
  const productRedirect = 'https://api.torob.com/v4/product-page/redirect/?uid=4688671&prk=2db1d0a1-c8f0-455b-82fc-9d64497dfed4';
  const sellers = { results: [
    { uid: '4688671', shop_name: 'فروشگاه نمونه', domain: 'shop.example.ir', price: 140000, page_url: 'https://torob.com/r/opaque', redirect_url: productRedirect },
    { uid: 'blocked-id', shop_name: 'باسلام', domain: 'basalam.com', price: 140000, page_url: 'https://basalam.com/pakhshshop/product/25406964?utm_source=Torob' },
    { uid: 'safe-id', shop_name: 'دیجی‌کالا', domain: 'digikala.com', price: 2200000, page_url: 'https://torob.com/r/safe' }
  ] };
  const { api } = makeEnv('<html><body></body></html>', undefined, { GM_xmlhttpRequest: mockGM([{ m: 'base-product/sellers', body: sellers }]) });
  const prod = api.Model.product({ id: '23248296', title: 'کابل USB-C روموس مدل 3241' });
  const offers = await api.Sources.torob.sellers(prod, { random_key: 'base', name1: 'کابل USB-C روموس مدل 3241' }, { score: 0.9, level: 'high', flags: [] }, '');
  assert.equal(offers.length, 2); assert.ok(offers.some(o => o.price === 140000)); assert.ok(offers.some(o => o.sellerKey === 'digikala.com'));
});

test('torob: drops the 7.5 L seller listing from the 6 L catalog page', async () => {
  const title = 'زودپز تفال مدل Clipso Minut Easy گنجایش 6 لیتر';
  const sellers = { results: [
    { shop_name: 'لوازم خانگی عسلویه کالا', name1: 'زودپز 6 لیتر تفال فرانسه مدل P4620768 ا 331', price: 27142000 },
    { shop_name: 'ستاره جنوب چابهار', name1: 'زودپز تفال مدل ClipsoMinutEasy گنجایش 7.5', price: 28417000 },
  ] };
  const { api } = makeEnv('<html></html>', undefined, { GM_xmlhttpRequest: mockGM([{ m: 'base-product/sellers', body: sellers }]) });
  const prod = api.Model.product({ id: '313778', title });
  const base = { random_key: 'catalog-record', name1: 'زودپز تفال مدل P4620768 _ Minut Easy ظرفیت 6 لیتر' };
  const offers = await api.Sources.torob.sellers(prod, base, { score: 0.74, level: 'medium', flags: [] }, '');
  assert.deepEqual(Array.from(offers, offer => offer.price), [27142000]);
});

test('Emalls: a failed first search does not block the next query; Persian price and reversed shop URL parse correctly', async () => {
  const title = 'کابل Type-C به Type-C روموس 100 وات 1.2 متر مدل ROMOSS CB3241';
  const buyLink = 'https://click.emalls.ir/offer/3241'.split('').reverse().join('');
  const html = `<div id="mainlist"><div class="item product-block"><h2 class="prd-name">${title}</h2><div class="prd-price">۱,۲۰۰,۰۰۰ تومان</div><a class="btn-buyshop" data-esrever="${buyLink}">خرید از فروشگاه نمونه</a></div></div>`;
  let calls = 0;
  const gm = o => {
    if (!o.url.includes('skey')) return setTimeout(() => o.onload({ status: 404, responseText: '' }), 0);
    calls++;
    if (calls === 1) return setTimeout(() => o.onload({ status: 502, responseText: 'temporary error' }), 0);
    setTimeout(() => o.onload({ status: 200, responseText: html }), 0);
  };
  const { api } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: gm }); api.Store.load();
  const result = await api.Sources.emalls.fetch({ id: 'cb3241', title, altTitles: [], brandAliases: ['Romoss'] });
  assert.ok(calls >= 2); assert.equal(result.status, 'ok'); assert.equal(result.offers.length, 1);
  assert.equal(result.offers[0].price, 1200000); assert.equal(result.offers[0].sellerUrl, 'https://click.emalls.ir/offer/3241');
});

test('E2E (mock net): Torob picks the right base product, dedups sellers, DOES NOT use the wrong model', async () => {
  const routes = [{ m: 'base-product/search', body: TOROB_SEARCH }, { m: 'base-product/sellers', body: TOROB_SELLERS }, { m: '/price-chart/', body: J('fx_price_chart.json') }, { m: '/product/v1/products/', body: headphoneProduct() }];
  const { api, w } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: mockGM(routes) });
  api.Store.load(); torobOnly(api); await api.App.refreshProduct(); await api.App.runCompare();
  const s = api.App.state; assert.equal(s.sources.torob.status, 'ok'); assert.equal(s.offers.length, 3);
  assert.ok(!s.offers.some(o => o.price === 2590000)); const em = s.offers.find(o => o.sellerKey === 'emalls.ir'); assert.equal(em.price, 2050000); assert.ok(em.flags.includes('dedup:2'));
  assert.equal(em.shippingCost, 0); assert.ok(em.ts > 0 && em.dataSource.startsWith('torob:'));
  assert.equal(s.sources.emalls.status, 'off'); assert.equal(s.sources.basalam.status, 'off'); assert.equal(s.sources.snappshop.status, 'off');
});

test('E2E (mock net): Torob failure is isolated; history still loads; price source reported', async () => {
  const routes = [{ m: 'base-product/search', status: 500, body: {} }, { m: '/price-chart/', body: J('fx_price_chart.json') }, { m: '/product/v1/products/', body: headphoneProduct() }];
  const { api } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: mockGM(routes) });
  api.Store.load(); torobOnly(api); await api.App.refreshProduct(); await api.App.runCompare(); await new Promise(r => setTimeout(r, 50));
  const s = api.App.state; assert.equal(s.sources.torob.status, 'error'); assert.match(s.sources.torob.error, /HTTP 500/);
  assert.ok(s.chart && s.chart.variants.length === 2); assert.equal(s.product.price, 2200000);
  assert.ok(api.Log.all().some(e => e.level === 'error' && e.scope === 'torob'));
});

test('UI: exactly ONE panel host, mount is idempotent, every tab renders, legacy panels are reported', async () => {
  const routes = [{ m: 'base-product/search', body: TOROB_SEARCH }, { m: 'base-product/sellers', body: TOROB_SELLERS }, { m: '/price-chart/', body: J('fx_price_chart.json') }, { m: '/product/v1/products/', body: headphoneProduct() }];
  const { api, w } = makeEnv(BUYBOX + '<div id="ghpro12-host"></div>', undefined, { GM_xmlhttpRequest: mockGM(routes) });
  api.Store.load(); torobOnly(api); api.UI.mount(); api.UI.mount(); api.UI.mount();
  assert.equal(w.document.querySelectorAll('#ghafel-pro-host').length, 1);
  await api.App.refreshProduct(); await api.App.runCompare(); await new Promise(r => setTimeout(r, 50));
  const root = w.document.getElementById('ghafel-pro-host').shadowRoot;
  assert.equal(root.querySelector('.foot'), null); assert.equal(root.querySelectorAll('.credit a').length, 0); assert.ok(root.querySelector('#pill').textContent.includes('تخفیف‌سنج'));
  assert.doesNotMatch(root.querySelector('#price').textContent, /نوار خرید/);
  assert.ok(root.querySelector('#price .currency-symbol path'));
  assert.equal(root.querySelector('.hero-main').children[0].id, 'name');
  assert.equal(root.querySelector('.hero-main').children[1].id, 'price');
  assert.doesNotMatch(root.querySelector('#meta').textContent, /قبل از تخفیف|کمینهٔ ۳۰روزه/);
  for (const t of ['compare', 'history', 'inspect', 'watch', 'settings', 'log']) { api.App.state.tab = t; api.UI.render(); assert.ok(root.querySelector('#body').innerHTML.length > 20, t); }
  api.App.state.tab = 'settings'; api.UI.render();
  assert.equal(root.querySelector('#ival').type, 'text');
  assert.equal(root.querySelector('#ival').getAttribute('inputmode'), 'numeric');
  assert.match(root.querySelector('#ival').value, /^[۰-۹]+$/);
  assert.ok(root.querySelectorAll('#snappCity option').length >= 15);
  assert.doesNotMatch([...root.querySelectorAll('.settings-section')].map(section => section.textContent).join(' '), /قیمت اسنپ‌شاپ با توجه به شهر انتخابی محاسبه می‌شود/);
  assert.ok(root.querySelector('input[data-src="emalls"]')?.closest('.switch-row').querySelector('.brand-logo'));
  assert.match(root.querySelector('#body').textContent, /درباره، تماس و داده‌ها/);
  assert.equal(root.querySelectorAll('.contact-links a').length, 2);
  assert.equal(root.querySelector('.contact-links a[href^="mailto:"]')?.getAttribute('href'), 'mailto:soheyl.aghayani@gmail.com');
  assert.equal(root.querySelector('.contact-links a[href*="t.me"]')?.getAttribute('href'), 'https://t.me/env_soh');
  assert.ok(root.querySelector('.diagnostics-back') === null || root.querySelector('.diagnostics-back').getBoundingClientRect().height > 0);
  assert.equal(root.querySelectorAll('.tab').length, 5); assert.equal(root.querySelector('.tab-main').nextElementSibling, null);
  const legacyDiagnostic = w.document.createElement('button'); legacyDiagnostic.className = 'tab diagnostics-dock'; legacyDiagnostic.dataset.tab = 'diagnostics';
  root.querySelector('.tab-main').append(legacyDiagnostic); api.UI.render();
  assert.deepEqual([...root.querySelectorAll('.tab')].map(tab => tab.dataset.tab), ['compare', 'history', 'inspect', 'watch', 'settings']);
  assert.equal(root.querySelector('#tab-log'), null); assert.ok(root.querySelector('.diagnostics-option')); assert.ok(root.querySelectorAll('.switch-input').length > 0); assert.equal(root.querySelectorAll('.switch-input').length, root.querySelectorAll('.switch-track').length); root.querySelector('.diagnostics-open').click();
  assert.equal(api.App.state.tab, 'log'); assert.equal(root.querySelector('#tab-settings').getAttribute('aria-selected'), 'true'); assert.ok(root.querySelector('.diagnostics-back')); assert.equal(root.querySelector('.body-transition-exit'), null);
  root.querySelector('.diagnostics-back').click(); assert.equal(api.App.state.tab, 'settings'); assert.ok(root.querySelector('#tab-settings').classList.contains('on'));
  api.App.state.tab = 'log'; api.UI.render(); assert.ok(root.querySelector('.banner').textContent.includes('ghpro12-host'));
  api.App.state.tab = 'compare'; api.UI.render(); assert.ok(root.querySelectorAll('.offer').length === 3);
  assert.doesNotMatch(root.querySelector('#body').textContent, /تطبیق مطمئن/);
  assert.equal(root.querySelectorAll('.offer-top-row').length, 3);
  assert.equal(root.querySelectorAll('.offer-bottom-row .offer-price').length, 3);
  assert.ok(root.querySelector('.offer-top-row .offer-link'));
  assert.equal(root.querySelector('.offer-top-row .offer-link')?.dataset.offerLink, 'true');
  assert.doesNotMatch(root.querySelector('#body').textContent, /اطمینان تطبیق محصول در ترب|سابقهٔ قیمت کافی برای قضاوت|هزینهٔ ارسال و گارانتی در مقایسه لحاظ نشده/);
  assert.ok(![...root.querySelectorAll('.offer')].some(e => e.textContent.includes('TWSDX')) && !root.innerHTML.includes('2,590,000') && !root.innerHTML.includes('۲٬۵۹۰٬۰۰۰'));
  assert.ok(root.querySelector('details.rejected-results')); assert.equal(root.querySelector('details.rejected-results').open, false);
  for (const card of root.querySelectorAll('.offer')) {
    assert.doesNotMatch(card.textContent, /ارسال: نامشخص|تکراری‌ها حذف شد/);
    assert.match(card.querySelector('.match-score')?.textContent || '', /^[۰-۹]+٪$/);
  }
  assert.doesNotMatch(root.querySelector('#body').textContent, /تطبیق احتمالی|تطبیق قوی|تطبیق نامطمئن/);
  const emallsCard = [...root.querySelectorAll('.offer')].find(card => [...card.querySelectorAll('.offer-info summary')].some(summary => summary.textContent.includes('روش ارسال')));
  const shipping = [...emallsCard.querySelectorAll('.offer-info')].find(item => item.querySelector('summary')?.textContent.includes('روش ارسال')); assert.ok(shipping); assert.equal(shipping.open, false);
  shipping.open = true; assert.match(shipping.querySelector('.offer-info-body').textContent, /پست.*تیپاکس.*ارسال رایگان/);
  const offerInfo = [...emallsCard.querySelectorAll('.offer-info')];
  assert.deepEqual(offerInfo.map(item => item.querySelector('summary').textContent.trim()).sort(), ['گارانتی', 'هزینهٔ ارسال', 'روش ارسال', 'موجودی نامشخص'].sort());
  const shippingCostInfo = offerInfo.find(item => item.querySelector('summary').textContent.includes('هزینهٔ ارسال'));
  assert.match(shippingCostInfo.querySelector('.offer-info-body').textContent, /ارسال رایگان/);
  const bareCard = [...root.querySelectorAll('.offer')].find(card => ![...card.querySelectorAll('.offer-info summary')].some(summary => /روش ارسال|گارانتی|هزینهٔ ارسال/.test(summary.textContent)));
  assert.ok(bareCard); assert.ok([...bareCard.querySelectorAll('.offer-info summary')].every(summary => summary.textContent.includes('موجودی نامشخص')));
  const originalOffers = api.App.state.offers;
  const exemplar = originalOffers[0];
  api.App.state.offers = [
    { ...exemplar, seller: 'فروشنده الف', price: 1200000, availabilityStatus: 'available' },
    { ...exemplar, seller: 'فروشنده ب', price: 1100000, availabilityStatus: 'available' },
    { ...exemplar, seller: 'فروشنده پ', price: 1300000, availabilityStatus: 'available' },
    { ...exemplar, seller: 'فروشنده ت', price: 600000, availabilityStatus: 'available' }
  ];
  api.UI.render();
  assert.ok([...root.querySelectorAll('.offer .chip.warn')].some(chip => chip.textContent.includes('قیمت غیرمعمول')));
  api.App.state.offers = originalOffers;
  api.UI.render();
  root.querySelector('[data-act="toggleTable"]').click();
  assert.equal(root.querySelectorAll('.tb .match-score').length, 3);
  for (const score of root.querySelectorAll('.tb .match-score')) assert.match(score.textContent, /^[۰-۹]+٪$/);
});

test('UI: target price is Persian and grouped; blur does not cancel its save click', () => {
  const { api, w } = makeEnv();
  api.Store.load();
  const key = 'digikala.com:price-input-test';
  api.Store.touchProduct(key, { host: 'digikala.com', pid: 'price-input-test', title: 'محصول آزمایشی', url: 'https://www.digikala.com/product/test/' });
  api.Store.get().settings.tab = 'watch';
  api.App.state.key = key;
  api.App.state.product = { key, title: 'محصول آزمایشی', price: 1000000 };
  api.UI.mount();
  const root = w.document.getElementById('ghafel-pro-host').shadowRoot;
  const input = root.querySelector('#tgt'), saveButton = root.querySelector('[data-act="setTarget"]');
  assert.equal(input.type, 'text');
  assert.equal(input.getAttribute('inputmode'), 'numeric');
  assert.ok(saveButton.querySelector('svg').innerHTML, 'Solar Check icon should be visible');
  input.value = '22222222';
  input.setSelectionRange(input.value.length, input.value.length);
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(input.value, '۲۲٬۲۲۲٬۲۲۲');
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(root.querySelector('#tgt'), input, 'blur should not replace the form before the click');
  saveButton.click();
  assert.equal(api.Store.get().products[key].target, 22222222);
  assert.equal(api.Store.get().products[key].watch, true);
  assert.match(root.querySelector('.banner').textContent, /۲۲٬۲۲۲٬۲۲۲/);
  w.close();
});

test('alerts: fires once per drop under target, not above, not repeatedly', () => {
  const { api } = makeEnv(); api.Store.load(); const p = api.Store.touchProduct('a', { watch: true, target: 1000, title: 'x', url: 'https://x' });
  assert.equal(api.Alerts.evaluate(p, 1200), false); assert.equal(api.Alerts.evaluate(p, 950), true); assert.equal(api.Alerts.evaluate(p, 950), false); assert.equal(api.Alerts.evaluate(p, 900), true);
});

test('Net: GM failure on Digikala falls back to page fetch; HTTP errors do not fall back; Torob has no fallback', async () => {
  let gmCalls = 0, fetchCalls = 0;
  const { api } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: o => { gmCalls++; setTimeout(() => o.onerror({ error: '' }), 0); }, fetch: async () => { fetchCalls++; return { ok: true, status: 200, text: async () => JSON.stringify(J('fx_price_chart.json')) }; } });
  const c = await api.Sources.dk.chart('23083919'); assert.equal(c.variants.length, 2); assert.equal(gmCalls, 1); assert.equal(fetchCalls, 1);
  await assert.rejects(api.Net.request('https://api.torob.com/x'), /خطای شبکه/); assert.equal(fetchCalls, 1);
});
test('local history: weak price source or empty title is not recorded', async () => {
  const { api, w } = makeEnv('<html><body><div><span>8,350,264</span></div></body></html>', 'https://www.digikala.com/product/dkp-1/x/', { GM_xmlhttpRequest: o => setTimeout(() => o.onerror({}), 0), fetch: async () => { throw new Error('x'); } });
  api.Store.load(); await api.App.refreshProduct(); assert.equal(Object.values(api.Store.get().products).every(p => p.local.length === 0), true);
});

test('UI: pill is draggable (drag moves + saves, tap opens); wide toggle; show-all for long lists; chrome never shrinks', async () => {
  const many = { results: Array.from({ length: 9 }, (_, i) => ({ shop_name: 'shop' + i + '.ir', price: 2000000 + i * 1000, page_url: 'https://torob.com/r/' + i })) };
  const routes = [{ m: 'base-product/search', body: TOROB_SEARCH }, { m: 'base-product/sellers', body: many }, { m: '/price-chart/', body: J('fx_price_chart.json') }, { m: '/product/v1/products/', body: headphoneProduct() }];
  const { api, w } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: mockGM(routes) });
  api.Store.load(); torobOnly(api); api.UI.mount(); await api.App.refreshProduct(); await api.App.runCompare(); await new Promise(r => setTimeout(r, 50));
  const host = w.document.getElementById('ghafel-pro-host'), root = host.shadowRoot, pill = root.querySelector('#pill');
  host.getBoundingClientRect = () => { const l = parseFloat(host.style.left) || 0, t = parseFloat(host.style.top) || 0; return { left: l, top: t, width: 150, height: 40, right: l + 150, bottom: t + 40 }; };
  await new Promise(r => setTimeout(r, 40)); host.style.left = '0px'; host.style.top = '0px';
  const ev = (t, x, y) => pill.dispatchEvent(new w.MouseEvent(t, { clientX: x, clientY: y, bubbles: true }));
  ev('pointerdown', 10, 10); ev('pointermove', 200, 150); ev('pointerup', 200, 150);
  assert.equal(host.style.left, '190px'); assert.ok(!root.querySelector('#panel').classList.contains('open')); assert.equal(api.Store.get().settings.pos.left !== undefined, true);
  ev('pointerdown', 5, 5); ev('pointerup', 5, 5); pill.click(); assert.ok(root.querySelector('#panel').classList.contains('open'));
  api.App.state.tab = 'compare'; api.UI.render(); assert.equal(root.querySelectorAll('.offer').length, 5);
  api.App.state.offers.push(...Array.from({ length: 4 }, (_, i) => api.Model.offer({ sourceId: 'emalls', seller: 'other' + i, price: 2500000 + i * 1000, matchLevel: 'high' })));
  api.UI.render();
  root.querySelector('[data-act="toggleAll"]').click(); assert.equal(root.querySelectorAll('.offer').length, 9);
  const adv = root.innerHTML.indexOf('مشاور خرید'), first = root.innerHTML.indexOf('class="card offer'); assert.ok(adv > 0 && adv < first);
  root.querySelector('#wide').click(); assert.ok(root.querySelector('#panel').classList.contains('wide'));
  const css = root.querySelector('style').textContent; assert.match(css, /\.tabs\{[^}]*flex-direction:row/); assert.match(css, /\.tab-main\{[^}]*display:grid[^}]*grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/); assert.match(css, /\.tab\.on \.tab-icon\{visibility:hidden/); assert.match(css, /\.tab\.on \.tab-label\{position:static/); assert.match(css, /\.tab-label\{[^}]*white-space:normal/); assert.doesNotMatch(css, /diagnostics-dock|diagnostics-on/); assert.match(css, /\.diagnostics-option\{/); assert.doesNotMatch(css, /body-transition-exit|body-exit-content/); assert.match(css, /\.tab-morph-overlay\{[^}]*will-change:transform/); assert.match(css, /\.body\{min-height:0/);
});

// ---- v14 ----
const routeBy = (fn) => (o) => { const r = fn(decodeURIComponent(o.url)); setTimeout(() => r ? o.onload({ status: r.status || 200, responseText: JSON.stringify(r.body) }) : o.onload({ status: 404, responseText: '' }), 0); };
const CAND = (name2, price, key) => ({ name1: 'هدفون بلوتوثی موزیک آپولو مدل YRB22', name2, price, random_key: key, is_adv: false });

test('torob: searches every query, deduplicates product candidates and reports the full search ladder', async () => {
  const urls = [];
  const sameProductReordered = { ...CAND('مشکی', 2050000, 'k2'), name1: 'موزیک آپولو هدفون بلوتوثی مدل YRB22' };
  const sameProductRepeated = { ...CAND('مشکی هدفون بلوتوثی', 2070000, 'k3'), name1: 'هدفون بلوتوثی موزیک آپولو YRB22' };
  const whiteVariant = CAND('سفید', 2200000, 'k4');
  const gm = routeBy(u => { urls.push(u); if (u.includes('base-product/search')) { const query = new URL(u).searchParams.get('query') || ''; return { body: { search_id: 's', results: /آپولو|apollo/i.test(query) ? [CAND('مشکی', 2100000, 'k1'), sameProductReordered, sameProductRepeated, whiteVariant] : [] } }; } if (u.includes('/sellers/')) return { body: TOROB_SELLERS }; return null; });
  const { api, w } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: gm });
  const identity = api.Sources.torob.candidateIdentity;
  assert.equal(identity({ name1: 'اسپیکر JBL Clip 5', name2: '' }), identity({ name1: 'JBL Clip5', name2: 'اسپیکر' }));
  assert.notEqual(identity({ name1: 'محصول مدل 5', name2: '' }), identity({ name1: 'محصول مدل 6', name2: '' }));
  const sameJbl = { name1: 'اسپیکر بلوتوثی قابل حمل جی بی ال مدل JBL Clip 5', name2: 'مشکی' };
  const duplicateJbl = { name1: 'JBL Clip5 Portable Bluetooth Speaker', name2: 'اسپیکر بلوتوثی مشکی' };
  assert.equal(api.Sources.torob.sameCandidateProduct(sameJbl, duplicateJbl), true);
  assert.equal(api.Sources.torob.sameCandidateProduct(sameJbl, { ...duplicateJbl, name1: 'JBL Clip6 Portable Bluetooth Speaker' }), false);
  assert.equal(api.Sources.torob.sameCandidateProduct(sameJbl, { ...duplicateJbl, name2: 'اسپیکر بلوتوثی سفید' }), false);
  assert.equal(api.Sources.torob.sameCandidateProduct(sameJbl, { name1: 'JBL Clip5 Portable Bluetooth Speaker', name2: '' }), false);
  assert.equal(api.Sources.torob.sameCandidateProduct(
    { name1: 'اسپیکر بلوتوثی قابل حمل جی بی ال مدل Clip5 Pro', name2: '' },
    { name1: 'اسپیکر بلوتوثی قابل حمل جی بی ال مدل Clip5', name2: '' }
  ), false);
  assert.equal(api.Sources.torob.sameCandidateProduct(
    { name1: 'گوشی سامسونگ Galaxy A26 ظرفیت 128 گیگابایت', name2: '' },
    { name1: 'گوشی سامسونگ Galaxy A26 ظرفیت 256 گیگابایت', name2: '' }
  ), false);
  api.Store.load(); torobOnly(api); await api.App.refreshProduct(); await api.App.runCompare();
  const t = api.App.state.sources.torob; assert.equal(t.status, 'ok'); assert.ok(t.tried.length > 1); assert.equal(urls.filter(u => u.includes('base-product/search')).length, t.tried.length); assert.ok(t.tried.some(q => /آپولو|apollo/i.test(q))); assert.match(t.query, /yrb22/); assert.equal(t.candidates.length, 1); assert.equal(t.candidates.filter(c => c.title.includes('مشکی')).length, 1); assert.equal(t.candidates.filter(c => c.title.includes('سفید')).length, 0); assert.equal(api.App.state.offers.length, 3); w.close();
});

test('torob: candidate switch replaces only Torob offers; manual query overrides the ladder', async () => {
  const searches = [];
  const gm = routeBy(u => { if (u.includes('base-product/search')) { searches.push(u); return { body: { search_id: 's', results: [CAND('مشکی 30 میلیمتر', 2100000, 'k1'), CAND('مشکی 40 میلیمتر', 2300000, 'k2')] } }; }
    if (u.includes('prk=k1')) return { body: { results: [{ shop_name: 'A', price: 2000000, page_url: 'https://torob.com/r/a' }] } };
    if (u.includes('prk=k2')) return { body: { results: [{ shop_name: 'B', price: 2250000, page_url: 'https://torob.com/r/b' }] } }; return null; });
  const { api, w } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: gm });
  api.Store.load(); torobOnly(api); await api.App.refreshProduct(); await api.App.runCompare();
  let st = api.App.state; assert.equal(st.sources.torob.candidates.length, 2); assert.equal(st.sources.torob.chosenKey, 'k1'); assert.equal(st.offers[0].seller, 'A');
  await api.App.pickCandidate('k2'); assert.equal(st.offers.length, 1); assert.equal(st.offers[0].seller, 'B'); assert.equal(st.sources.torob.chosenKey, 'k2');
  searches.length = 0; await api.App.runCompare({ query: 'yrb22 apolo' }); assert.equal(searches.length, 1); assert.match(searches[0], /query=yrb22 apolo/); assert.deepEqual([...st.sources.torob.tried], ['yrb22 apolo']); w.close();
});

test('torob: uses one same-code record and preserves explicit pack counts', async () => {
  const title = 'خودکار شیائومی مدل jel ink کد MJZXBO1WC';
  const exact = { name1: title, name2: '', price: 239990, random_key: 'pen-exact', is_adv: false };
  const alternate = { name1: 'خودکار شیائومی مدل MJZXBO1WC قطر نوشتاری ۰.۵ میلیمتر', name2: '', price: 300000, random_key: 'pen-spec', is_adv: false };
  const multiPack = { name1: 'خودکار شیائومی مدل MJZXBO1WC بسته ۳ عددی', name2: '', price: 690000, random_key: 'pen-pack', is_adv: false };
  const sellers = {
    'pen-exact': { results: [
      { shop_name: 'فروشگاه الف', price: 260000, page_url: 'https://torob.com/r/a' },
      { shop_name: 'فروشگاه ب', price: 245000, page_url: 'https://torob.com/r/b' }
    ] },
    'pen-spec': { results: [
      { shop_name: 'فروشگاه الف', price: 239990, page_url: 'https://torob.com/r/a' },
      { shop_name: 'فروشگاه ج', price: 300000, page_url: 'https://torob.com/r/c' }
    ] }
  };
  const sellerCalls = [];
  const gm = routeBy(u => {
    if (u.includes('base-product/search')) return { body: { search_id: 'pen-search', results: [exact, alternate, multiPack] } };
    if (u.includes('/sellers/')) {
      const key = new URL(u).searchParams.get('prk'); sellerCalls.push(key);
      return { body: sellers[key] || { results: [] } };
    }
    return null;
  });
  const { api, w } = makeEnv('<html><body></body></html>', 'https://www.digikala.com/product/dkp-2511188/', { GM_xmlhttpRequest: gm });
  const prod = api.Model.product({ id: '2511188', title, url: 'https://www.digikala.com/product/dkp-2511188/' });
  assert.equal(api.Sources.torob.sameCandidateProduct(exact, alternate), true);
  assert.equal(api.Sources.torob.sameCandidateProduct(exact, multiPack), false);
  const result = await api.Sources.torob.fetch(prod, { query: 'خودکار شیائومی jel ink کد mjzxbo1wc' });
  assert.equal(result.candidates.filter(candidate => ['pen-exact', 'pen-spec'].includes(candidate.key)).length, 1);
  assert.deepEqual(sellerCalls, ['pen-exact']);
  assert.equal(result.offers.length, 2);
  const lowest = result.offers.find(offer => offer.seller === 'فروشگاه الف');
  assert.equal(lowest.price, 260000);
  w.close();
});

test('UI v14: tab memory, table view, edge snap, shortcut, manual search and viewport-scaled panel', async () => {
  const gm = routeBy(u => u.includes('base-product/search') ? { body: { search_id: 's', results: [CAND('مشکی', 2100000, 'k1')] } } : u.includes('/sellers/') ? { body: TOROB_SELLERS } : null);
  const { api, w } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: gm });
  api.Store.load(); torobOnly(api); api.Store.get().settings.tab = 'watch'; api.UI.mount();
  const host = w.document.getElementById('ghafel-pro-host'), root = host.shadowRoot;
  host.getBoundingClientRect = () => { const l = parseFloat(host.style.left) || 0, t = parseFloat(host.style.top) || 0; return { left: l, top: t, width: 150, height: 40, right: l + 150, bottom: t + 40 }; };
  assert.equal(api.App.state.tab, 'watch'); assert.ok(root.querySelector('.tab.on').textContent.includes('واچ‌لیست'));
  root.querySelector('[data-tab="compare"]').click(); assert.equal(api.Store.get().settings.tab, 'compare'); assert.ok(root.querySelector('#q'));
  await api.App.refreshProduct(); await api.App.runCompare(); await new Promise(r => setTimeout(r, 30));
  root.querySelector('[data-act="toggleTable"]').click(); assert.equal(api.Store.get().settings.table, true); assert.equal(root.querySelectorAll('table.tb tr').length, 3); assert.equal(root.querySelectorAll('.offer').length, 0);
  const ev = (el, t, x, y) => el.dispatchEvent(new w.MouseEvent(t, { clientX: x, clientY: y, bubbles: true }));
  await new Promise(r => setTimeout(r, 40)); host.style.left = '0px'; host.style.top = '0px';
  const pill = root.querySelector('#pill'); ev(pill, 'pointerdown', 10, 10); ev(pill, 'pointermove', 20, 300); ev(pill, 'pointerup', 20, 300);
  assert.equal(host.style.left, '8px'); assert.equal(host.style.top, '290px');
  host.style.left = '0px'; host.style.top = '0px'; ev(pill, 'pointerdown', 10, 10); ev(pill, 'pointermove', 1000, 300); ev(pill, 'pointerup', 1000, 300); assert.equal(host.style.left, '866px');
  const css = root.querySelector('style').textContent;
  assert.ok(css.includes('height:min(62vh,560px)')); assert.ok(css.includes('height:min(62dvh,560px)')); assert.equal(root.querySelector('#rs'), null);
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { altKey: true, shiftKey: true, code: 'KeyG', bubbles: true }));
  api.Main.init(); w.document.dispatchEvent(new w.KeyboardEvent('keydown', { altKey: true, shiftKey: true, code: 'KeyG', bubbles: true }));
  assert.ok(root.querySelector('#panel').classList.contains('open'));
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { altKey: true, shiftKey: true, code: 'KeyG', bubbles: true })); assert.ok(!root.querySelector('#panel').classList.contains('open')); w.close();
});

// ---- regressions from real-world field log ----
test('match: different brand, same category, no model code is REJECTED even with >50% token overlap (real 429/mismatch log)', () => {
  const { api } = makeEnv();
  const r = api.Match.evaluate('مغز تخمه آفتابگردان خام ممتاز هوشمند کالا - 520 گرم', 'مغز تخمه آفتابگردان خام ممتاز زعفرینو');
  assert.equal(r.ok, false); assert.ok(r.flags.includes('no-model-code')); assert.ok(r.flags.includes('low-coverage'));
});
test('match: identical no-code product text still accepted (regression guard)', () => {
  const { api } = makeEnv(); const r = api.Match.evaluate('شیر کم چرب میهن یک لیتری', 'شیر کم چرب میهن یک لیتری');
  assert.equal(r.ok, true); assert.ok(r.score >= 0.65);
});

test('App: overlapping refreshProduct() calls do not fire duplicate Digikala product requests (fixes the 429 storm)', async () => {
  let calls = 0;
  const routes = (url) => { if (url.includes('/product/v1/products/')) { calls++; return { body: J('fx_product.json'), delay: 40 }; } if (url.includes('base-product/search')) return { body: { results: [] } }; return null; };
  const gm = (o) => { const r = routes(o.url); setTimeout(() => r ? o.onload({ status: 200, responseText: JSON.stringify(r.body) }) : o.onload({ status: 404, responseText: '' }), r?.delay || 0); };
  const { api } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: gm });
  api.Store.load();
  await Promise.all([api.App.refreshProduct(), api.App.refreshProduct(), api.App.refreshProduct()]);
  await new Promise(r => setTimeout(r, 80));
  assert.equal(calls, 1);
});

test('App: a 429 on price-chart sets a cooldown; automatic retry is skipped until it expires; Retry-After header is honored', async () => {
  let chartCalls = 0;
  const gm = (o) => {
    if (o.url.includes('/price-chart/')) { chartCalls++; setTimeout(() => o.onload({ status: 429, responseText: '', responseHeaders: 'Retry-After: 5\\r\\n' }), 0); return; }
    if (o.url.includes('/product/v1/products/')) return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify(J('fx_product.json')) }), 0);
    setTimeout(() => o.onload({ status: 404, responseText: '' }), 0);
  };
  const { api } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: gm });
  api.Store.load(); await api.App.refreshProduct(); await new Promise(r => setTimeout(r, 30));
  assert.equal(chartCalls, 1); assert.ok(api.App.state.historyCooldownUntil - Date.now() > 4000);
  await api.App.refreshProduct(); await new Promise(r => setTimeout(r, 20)); assert.equal(chartCalls, 1); // still in cooldown, no retry
  await api.App.loadHistory(); assert.equal(chartCalls, 1); // manual retry also respects cooldown
  api.App.state.historyCooldownUntil = Date.now() - 1; await api.App.loadHistory(); await new Promise(r => setTimeout(r, 20)); assert.equal(chartCalls, 2); // cooldown expired: retries
});

test('UI: history tab disables "دریافت دوباره" and shows a countdown while in cooldown', async () => {
  const { api, w } = makeEnv(BUYBOX, undefined, { GM_xmlhttpRequest: o => setTimeout(() => o.onload({ status: 404, responseText: '' }), 0) }); api.Store.load(); api.UI.mount();
  await api.App.refreshProduct(); api.App.state.tab = 'history'; api.App.state.historyCooldownUntil = Date.now() + 12000; api.UI.render();
  const root = w.document.getElementById('ghafel-pro-host').shadowRoot;
  const btn = root.querySelector('[data-act="reloadHistory"]'); assert.ok(btn.hasAttribute('disabled')); assert.match(btn.textContent, /منتظر بمانید/);
});

test('UI: rate-limited history uses one clear status card and never leaks raw SVG text', () => {
  const { api, w } = makeEnv(BUYBOX); api.Store.load(); api.UI.mount();
  Object.assign(api.App.state, { product: { id: '123', key: 'digikala:123', title: 'کالای آزمایشی' }, tab: 'history', historyNotice: 'rate-limit', historyCooldownUntil: Date.now() + 90000 });
  api.UI.render();
  const root = w.document.getElementById('ghafel-pro-host').shadowRoot;
  assert.equal(root.querySelectorAll('#body .history-status').length, 1); assert.equal(root.querySelectorAll('#body .empty-state').length, 0);
  assert.match(root.querySelector('#body').textContent, /دریافت تاریخچه موقتاً محدود شده/); assert.doesNotMatch(root.querySelector('#body').textContent, /\bsvg\b/i);
});

test('torob: long product headings search by model/core title and still reject a different model', () => {
  const { api } = makeEnv();
  const title = 'پرزگیر برقی لباس میجیا مدل MQXJQ01KL، دارای 1 عدد رول، سر متحرک، ابعاد 6×6×14 سانتی‌متر، وزن 210 گرم، 90 دقیقه فعالیت با یک بار شارژ';
  const prod = { title, altTitles: [] };
  assert.equal(api.Extract.coreTitle(title), 'پرزگیر برقی لباس میجیا مدل MQXJQ01KL');
  const queries = api.Sources.torob.queries(prod);
  assert.equal(queries[0], 'پرزگیر برقی لباس میجیا mqxjq01kl');
  assert.equal(queries[1], 'mqxjq01kl');
  assert.ok(!queries.includes(title));
  const good = api.Sources.torob.evalCand(prod, { name1: 'پرزگیر برقی لباس میجیا مدل MQXJQ01KL', name2: '' });
  const bad = api.Sources.torob.evalCand(prod, { name1: 'پرزگیر برقی لباس میجیا مدل MQXJQ00KL', name2: '' });
  assert.equal(good.ok, true); assert.equal(bad.ok, false); assert.ok(bad.flags.includes('model-mismatch'));
});

test('torob: prefers English brand plus model and skips the noisy standalone numeric query', () => {
  const { api } = makeEnv();
  const prod = {
    title: 'کابل USB-C روموس مدل 3241 طول 1.2 متر',
    altTitles: ['کابل USB-C روموس مدل 3241 طول 1.2 متر'],
    brand: 'روموس', brandEn: 'Romoss', brandAliases: ['روموس', 'Romoss']
  };
  const queries = api.Sources.torob.queries(prod);
  assert.equal(queries[0], 'Romoss 3241');
  assert.ok(queries[1].includes('روموس'));
  assert.ok(!queries.includes('3241'));
  assert.ok(api.Sources.torob.queries({ title: prod.title }).includes('3241'));
});

test('history: exact variant title wins over an earlier partial color match', () => {
  const { api } = makeEnv();
  const chart = { variants: [{ id: '0', title: 'سفید', points: [] }, { id: '1', title: 'سفید صدفی', points: [] }] };
  const picked = api.Sources.dk.pickVariant(chart, ['سفید صدفی', 'سفید']);
  assert.equal(picked.variant.title, 'سفید صدفی'); assert.equal(picked.exact, true);
});

test('safety: seller URLs allow only HTTP(S)', () => {
  const { api } = makeEnv();
  assert.equal(api.Model.offer({}).sellerUrl, '');
  assert.equal(api.Model.offer({ sellerUrl: 'javascript:alert(1)' }).sellerUrl, '');
  assert.equal(api.Model.offer({ sellerUrl: 'https://shop.example/item' }).sellerUrl, 'https://shop.example/item');
});

test('safety: CSV export neutralizes spreadsheet formula prefixes', () => {
  const { api } = makeEnv(); api.Store.load();
  api.Store.touchProduct('example:1', { title: '=1+1', local: [] });
  const csv = api.Exporter.csvFor('example:1', [{ t: Date.UTC(2026, 10, 1), price: 10, source: 'fixture' }]);
  assert.ok(csv.includes(",'=1+1,"));
});
test('torob: limits requests and returns only five cheapest offers with a product link', async () => {
  const { api, w } = makeEnv(); api.Store.load();
  const torob = api.Sources.torob, title = 'خودکار شیائومی مدل jel ink کد MJZXBO1WC';
  const uuid = '2db1d0a1-c8f0-455b-82fc-9d64497dfed4';
  const row = { name1: title, price: 240000, random_key: uuid };
  let searches = 0, sellers = 0;
  torob.search = async () => { searches++; return { results: [row, { ...row, random_key: 'other' }] }; };
  torob.sellers = async () => { sellers++; return [7, 3, 5, 1, 6, 2, 4].map(price => ({ price })); };
  const result = await torob.fetch({ title });
  assert.equal(searches, 1); assert.equal(sellers, 1);
  assert.deepEqual(Array.from(result.offers, o => o.price), [1, 2, 3, 4, 5]);
  assert.equal(result.productUrl, 'https://torob.com/p/' + uuid + '/');
  assert.match(torob.productUrl({ random_key: 'invalid' }, title), /^https:\/\/torob\.com\/search\/\?query=/);
  assert.match(torob.productUrl({ web_client_absolute_url: 'https://evil.example/p/x' }, title), /^https:\/\/torob\.com\/search\//);
  w.close();
});

test('torob: retries only an empty matching record and stops on HTTP 490', async () => {
  const { api, w } = makeEnv(); api.Store.load();
  const torob = api.Sources.torob, title = 'خودکار شیائومی مدل jel ink کد MJZXBO1WC';
  const rows = ['first', 'second', 'third'].map(random_key => ({ name1: title, price: 240000, random_key }));
  const calls = [];
  torob.search = async () => ({ results: rows });
  torob.sellers = async (_, row) => { calls.push(row.random_key); return row.random_key === 'first' ? [] : [{ price: 10 }]; };
  const result = await torob.fetch({ title });
  assert.deepEqual(calls, ['first', 'second']); assert.equal(result.chosenKey, 'second');
  calls.length = 0;
  torob.sellers = async (_, row) => { calls.push(row.random_key); throw Object.assign(new Error('HTTP 490'), { status: 490 }); };
  await assert.rejects(torob.fetch({ title }), /490/);
  assert.deepEqual(calls, ['first']); w.close();
});

test('torob: free search uses one seller lookup and falls back at most once', async () => {
  const { api, w } = makeEnv(); api.Store.load();
  const torob = api.Sources.torob;
  const rows = ['A01', 'A02', 'A03'].map((code, i) => ({ name1: 'گوشی سامسونگ Galaxy ' + code, price: 100 + i, random_key: code }));
  const calls = [];
  torob.search = async () => ({ results: rows });
  torob.sellers = async (_, row) => { calls.push(row.random_key); return calls.length === 1 ? [] : [{ price: 100 }]; };
  const result = await torob.fetch({ title: '' }, { query: 'گوشی سامسونگ', freeSearch: true });
  assert.equal(calls.length, 2); assert.equal(result.offers.length, 1);
  calls.length = 0;
  torob.sellers = async (_, row) => { calls.push(row.random_key); throw Object.assign(new Error('HTTP 490'), { status: 490 }); };
  await assert.rejects(torob.fetch({ title: '' }, { query: 'گوشی سامسونگ', freeSearch: true }), /490/);
  assert.equal(calls.length, 1); w.close();
});
