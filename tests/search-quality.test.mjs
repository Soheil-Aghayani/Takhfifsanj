import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeEnv } from './test-env.mjs';

// Regression examples from the ten-page review. Seller titles are representative.
test('ten product identities and explicit conflicts', () => {
  const { api, w } = makeEnv();
  const cases = [
    ['ماوس بی سیم لاجیتک مدل M185', 'ماوس بی سیم لاجیتک LOGITECH مدل M185', 'ماوس لاجیتک M186'],
    ['ماشین حساب سیوزیو مدل GY-140C', 'ماشین حساب سیوزیو GY-140C', 'ماشین حساب کاسیو GY-140C'],
    ['سشوار حرفه ای 2200 وات فیلیپس مدل BHD274', 'سشوار 2200 وات فلیپس مدل BHD274/03', 'سشوار فیلیپس BHD275'],
    ['مجموعه 20 عددی دریل پیچ گوشتی شارژی 10 میلی متری 158 ولت جاب مدل JB-158 NEW WORK', 'مجموعه 20 عددی دریل پیچگوشتی جاب JB-158', 'دریل جاب JB-158 مجموعه 25 عددی'],
    ['ماشین اصلاح موی صورت میجیا مدل S101', 'ریش تراش شیائومی مدل S101 ضد آب', 'ریش تراش شیائومی S102'],
    ['کرم مرطوب کننده نیوآ مناسب انواع پوست حجم 150 میلی لیتر', 'کرم مرطوب کننده نیوا 150 میل', 'کرم مرطوب کننده نیوآ 200 میل'],
    ['کتاب سمفونی مردگان اثر عباس معروفی', 'کتاب سمفونی مردگان نشر ققنوس', 'کتاب سمفونی مردگان اثر نویسنده دیگر'],
    ['چای خارجی ارل گری احمد - 250 گرم', 'چای سیاه ارل گری احمد 250 گرمی', 'چای ارل گری احمد 500 گرم'],
    ['ترازو دیجیتال شیائومی مدل S400 MJTZC01YM', 'ترازو هوشمند شیائومی مدل S400', 'ترازو شیائومی مدل S500 MJTZC01YM'],
    ['فلش مموری سن دیسک Cruzer Blade CZ50 ظرفیت 32 گیگابایت', 'فلش مموری سن دیسک Cruzer Blade CZ50 32GB', 'فلش مموری سن دیسک CZ50 64GB']
  ];
  for (const [source, good, bad] of cases) {
    const yes = api.Match.evaluate(source, good, { strict: true });
    const no = api.Match.evaluate(source, bad, { strict: true });
    assert.ok(yes.ok && yes.level !== 'low', source + ' => ' + JSON.stringify(yes));
    assert.equal(no.ok, false, source + ' => ' + JSON.stringify(no));
  }
  w.close();
});

test('recorded marketplace titles preserve identity and reject unrelated brands', () => {
  const { api, w } = makeEnv();
  const fixtures = JSON.parse(readFileSync(new URL('./fixtures-search-review.json', import.meta.url), 'utf8'));
  const accepted = fixtures.map(({ prod, rows }) => rows.filter(row => {
    const result = api.Sources.torob.evalCand(prod, row);
    return result.ok && result.level !== 'low';
  }));
  for (const index of [0, 2, 3, 4, 6, 7]) assert.ok(accepted[index].length, fixtures[index].prod.title);
  // The recorded calculator and cream searches contained no verified matching brand.
  for (const index of [1, 5]) assert.equal(accepted[index].length, 0, fixtures[index].prod.title);
  w.close();
});

test('Digikala product routes retain the product and variant identity', () => {
  for (const [url, id] of [
    ['https://www.digikala.com/product/dkp-7363967/?variant_id=12', '7363967'],
    ['https://www.digikala.com/supermarket/product/7363967/?variant_id=12', '7363967'],
    ['https://www.digikala.com/supermarket/product/7363967/?viewSource=dk_product&dkPid=7363967', '7363967'],
    ['https://www.digikala.com/supermarket/product/tea/?product_id=7363967&variant_id=12', '7363967']
  ]) {
    const { api, w } = makeEnv('<h1>چای احمد</h1>', url);
    assert.equal(api.Extract.digikalaIds()?.pid, id);
    assert.equal(api.Extract.digikalaIds()?.variantId, new URL(url).searchParams.get('variant_id') || '');
    assert.ok(api.Extract.looksLikeProductPage());
    w.close();
  }
  const { api, w } = makeEnv('<h1>سوپرمارکت</h1>', 'https://www.digikala.com/supermarket/');
  assert.equal(api.Extract.looksLikeProductPage(), false);
  w.close();
});

test('supermarket product title is read from the detail view without an h1', () => {
  const { api, w } = makeEnv('<title>هایپرمارکت دیجی‌کالا</title><body><button>جزئیات محصول</button><button>بازگشت به دیجی‌کالا</button><div>چای و دمنوش</div><div>چای ارل گری احمد - 250 گرم</div><div>نظرات</div></body>',
    'https://www.digikala.com/supermarket/product/7363967/?viewSource=dk_product&dkPid=7363967');
  assert.match(api.Extract.product(w.document).title, /چای ارل گری احمد.*250 گرم/);
  w.close();
});

test('unavailable YRB/22 heading preserves identity and suppresses stale price', () => {
  const { api, w } = makeEnv('<h1><span>ناموجود</span>هدفون بلوتوثی موزیک آپولو مدل YRB/22</h1><meta property="product:price:amount" content="2530000">');
  const product = api.Extract.product(w.document);
  assert.equal(product.title, 'هدفون بلوتوثی موزیک آپولو مدل YRB/22');
  assert.equal(product.price, null);
  assert.equal(api.Model.product(product).unavailable, true);
  w.close();
});
