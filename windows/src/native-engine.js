class URL {
  constructor(raw, base = '') {
    const data = parseUrl(String(raw), String(base));
    if (!data) throw new Error('Invalid URL');
    const parsed = JSON.parse(data);
    const { href, ...fields } = parsed;
    this.originalHref = href;
    Object.assign(this, fields);
  }
  get href() { return this.toString(); }
  get search() { return this.query || ""; }
  set search(value) {
    this.query = value ? "?" + String(value).replace(/^\?/, "") : "";
    this.searchParams = new URLSearchParams(this.query);
  }
  toString() { return this.originalHref.replace(/[?#].*$/, "") + this.search; }
}
class URLSearchParams {
  constructor(value = '') {
    this.values = new Map(typeof value === 'string'
      ? value.replace(/^\?/, '').split('&').filter(Boolean).map(part => part.split('=').map(decodeURIComponent))
      : Object.entries(value));
  }
  get(key) { return this.values.get(key) ?? null; }
  set(key, value) { this.values.set(key, String(value)); }
  append(key, value) { this.set(key, value); }
  toString() { return [...this.values].map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(value)).join('&'); }
}
const location = new URL('http://127.0.0.1:39176/');
const Log = { info(){}, warn(){}, error(){} };
const Store = { get:()=>({settings:{}}), getTorobCooldown:cooldown, setTorobCooldown:setCooldown };
function setTimeout(fn, delay) { sleep(delay); fn(); }
let torobStarted = 0;
const Net = {
  async request(url, options = {}) {
    if (new URL(url).hostname === 'api.torob.com') {
      if (cooldown() > Date.now()) throw Object.assign(Error('محدودیت موقت ترب'), {torobCooldown:true});
      sleep(Math.max(0, TOROB_REQUEST_MIN_GAP_MS - (Date.now() - torobStarted)));
      torobStarted = Date.now();
    }
    const result = JSON.parse(request(url, JSON.stringify(options)));
    if (result.status >= 400) throw Object.assign(Error('HTTP ' + result.status), {status:result.status});
    return result.text;
  },
  async json(url, options) { return JSON.parse(await this.request(url, options)); }
};
async function compare() {
  const product = JSON.parse(input);
  if (!product.manual && /^(?:www\.)?digikala\.com$/.test(product.host) && /^\d+$/.test(product.id)) {
    try {
      const data = await Sources.dk.product(product.id, product.variantId);
      if (data) {
        product.altTitles = [data.title, data.titleEn].filter(Boolean);
        product.brandAliases = [data.brand, data.brandEn].filter(Boolean);
        product.variantTitle = data.chosen?.title || product.color || '';
        if (!data.marketable) product.unavailable = true;
      }
    } catch {}
  }
  const sources = Object.values(Sources.registry);
  const results = new Map();
  const status = new Map();
  const sourceResults = new Map();
  let productUrl = '';
  const emit = progress => publish(JSON.stringify({product, productUrl, progress,
    offers:[...results.values()].flat().sort((a,b)=>a.price-b.price), status:[...status]}));
  for (const source of sources) {
    emit('در حال بررسی ' + source.label);
    try {
      const result = await source.fetch(Model.product(product), {
        freeSearch:!!product.manual, query:product.manual ? product.title : '',
        onProgress:(label, offers)=>{if(offers)results.set(source.id,offers);emit(label)}
      });
      results.set(source.id, result.offers);
      sourceResults.set(source.id, result.status);
      status.set(source.label, result.offers.length ? result.offers.length + ' پیشنهاد' : result.status === 'error' ? 'پاسخ دریافت نشد' : 'تطبیق تأیید نشد');
      if (source.id === 'torob') productUrl = result.productUrl || '';
    } catch {
      status.set(source.label, source.id === 'torob' && cooldown() > Date.now() ? 'محدودیت موقت درخواست' : 'پاسخ دریافت نشد');
    }
    emit('');
  }
  const mirrored = { 'basalam.com':'basalam', 'digikala.com':'digikala_shop', 'snappshop.ir':'snappshop', 'tapsi.shop':'tapsi_shop' };
  const old = results.get('emalls') || [];
  const clean = old.filter(offer => {
    const source = mirrored[offer.sellerKey], state = sourceResults.get(source);
    if (state === 'no-match') return false;
    return !(state === 'ok' && offer.availabilityStatus !== 'unavailable' &&
      (results.get(source) || []).some(row => row.availabilityStatus === 'available' &&
        row.sellerKey === offer.sellerKey && Match.evaluate(offer.matchTitle, row.matchTitle, {strict:true}).ok));
  });
  if (clean.length !== old.length) {
    results.set('emalls', clean);
    status.set('ایمالز', clean.length ? clean.length + ' پیشنهاد' : 'پیشنهاد تکراری یا تأییدنشده کنار گذاشته شد');
    emit('');
  }
}
