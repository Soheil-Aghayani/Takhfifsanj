/* ===== App: single shared state. Every UI tab and alert reads from here (no module keeps private copies). ===== */
const App = (() => {
  const state = {
    product: null,            // Model.product
    key: '',
    offers: [],               // Model.offer[] from all sources
    sources: {},              // id -> {status, count, note, error, ts, nearMiss}
    dk: null,                 // parsed Digikala product record
    chart: null, chartError: '', chartLoading: false, chartFromCache: false, chartFetchedAt: 0, chartStale: false, historyNotice: '', variantIdx: 0, variantExact: false, variantManual: false,
    range: 90, tab: 'compare', running: false, sort: 'price', banner: '', freeSearch: false, searchQuery: '', searchMode: 'product',
    pageComparisonProducts: [], pageComparisonSelected: [], pageComparisonLoading: false, pageComparisonError: '',
    dkFetching: false, dkTs: 0, dkPromise: null, dkProductId: '', compareGeneration: 0, compareAfterVariantChange: false,
    historyCooldownUntil: 0, historyCooldownNote: ''
  };
  const subs = new Set(); const emit = () => subs.forEach(f => { try { f(state); } catch (e) { Log.error('ui', e.message); } });
  const on = f => subs.add(f);
  let variantCompareTimer = null, activeCompareGeneration = 0;
  const TRUSTED_PAGE_PRICE = /JSON-LD|نوار خرید|متای صفحه|data-testid|دستی/;

  function applyDigikalaMatchMetadata(product, data) {
    if (!product || !data) return;
    product.altTitles = [data.title, data.titleEn].filter(Boolean);
    product.brand = data.brand; product.brandEn = data.brandEn;
    product.brandAliases = [...new Set([data.brand, data.brandEn].filter(Boolean))];
  }

  const settings = () => Store.get().settings;
  const keyFor = p => `${p.host}:${p.id || U.compact(location.pathname).slice(0, 60)}`;
  function comparisonKey(product) {
    const host = String(product?.host || '').toLowerCase().replace(/^www\./, '');
    const url = (() => { try { return new URL(product?.url || ''); } catch { return null; } })();
    const pageColor = host.endsWith('digikala.com') ? (product?.color || product?.variantTitle || '') : '';
    const variant = pageColor ? `color:${U.compact(pageColor)}` : String(product?.variantId || url?.searchParams.get('variant_id') || U.normalize(product?.variantTitle || ''));
    const route = product?.id || url?.pathname || '';
    const optionParams = url ? [...url.searchParams.entries()].filter(([key]) => /^(?:variant_id|attribute_pa_[a-z0-9_-]+|color|size|sku)$/i.test(key)).sort(([a], [b]) => a.localeCompare(b)) : [];
    return `${host}:${route}|variant:${variant}|options:${optionParams.map(([key, value]) => `${key}=${value}`).join('&')}`;
  }
  function pickDigikalaVariant(data, color, variantId) {
    const variants = Array.isArray(data?.variants) ? data.variants : [];
    const byId = variants.find(item => String(item.variantId) === String(variantId || '')) || null;
    const wanted = U.compact(color || '');
    if (!wanted) return byId || data?.chosen || null;
    const sameColor = variants.filter(item => U.compact(item.title || '') === wanted);
    if (sameColor.length === 1) return sameColor[0];
    if (byId && U.compact(byId.title || '').includes(wanted)) return byId;
    const containingColor = variants.filter(item => U.compact(item.title || '').includes(wanted));
    return containingColor.length === 1 ? containingColor[0] : null;
  }
  function applyDigikalaVariant(product, variant) {
    if (!product || !variant) return;
    product.variantId = String(variant.variantId || product.variantId || '');
    product.variantTitle = variant.title || product.color || product.variantTitle || '';
    product.seller = variant.seller || product.seller;
    product.warranty = variant.warranty || product.warranty;
    if (!product.oldPrice && variant.rrp) product.oldPrice = variant.rrp;
    if (product.unavailable) return;
    if (!product.price) { product.price = variant.price; product.priceSource = 'API دیجی‌کالا (واریانت دقیق)'; }
    else if (variant.price && Math.abs(product.price - variant.price) / variant.price > 0.02) {
      Log.warn('price', `اختلاف قیمت صفحه (${product.price}) و API (${variant.price})`);
      product.priceNote = 'قیمت صفحه با API دیجی‌کالا اختلاف دارد';
    }
  }
  function queueVariantCompare(key) {
    if (state.running) { state.compareAfterVariantChange = true; return; }
    if (variantCompareTimer !== null) clearTimeout(variantCompareTimer);
    variantCompareTimer = setTimeout(() => {
      variantCompareTimer = null;
      if (state.running) { state.compareAfterVariantChange = true; return; }
      if (state.product && comparisonKey(state.product) === key) runCompare({ automaticVariantRefresh: true }).catch(error => Log.error('compare', error.message));
    }, 350);
  }
  function finishInvalidatedCompare(generation) {
    if (activeCompareGeneration !== generation) return;
    state.running = false;
    const rerun = state.compareAfterVariantChange;
    state.compareAfterVariantChange = false; state.offers = []; state.sources = {};
    if (rerun && state.product && !state.freeSearch) {
      state.banner = `در حال به‌روزرسانی قیمت‌های رنگ «${state.product.color || state.product.variantTitle || ''}»…`;
      emit(); queueVariantCompare(comparisonKey(state.product));
    } else emit();
  }
  function comparisonSnapshot(product, extra = {}) {
    if (!product?.title || !product?.url) return null;
    const record = Model.product(product);
    return { ...record, key: comparisonKey(record), host: String(record.host || '').toLowerCase().replace(/^www\./, ''), active: !!extra.active, tabId: Number.isInteger(extra.tabId) ? extra.tabId : null };
  }
  function uniqueComparisonProducts(products) {
    const unique = new Map();
    for (const item of products) { const snapshot = comparisonSnapshot(item, item); if (snapshot && !unique.has(snapshot.key)) unique.set(snapshot.key, snapshot); }
    return [...unique.values()].sort((a, b) => Number(b.active) - Number(a.active));
  }
  function currentComparisonSnapshot() { return state.product ? comparisonSnapshot(state.product, { active: true }) : null; }

  async function loadOpenProductTabs() {
    if (state.pageComparisonLoading) return;
    if (typeof Ext === 'undefined' || !Ext.tabs) { state.pageComparisonError = 'خواندن تب‌های باز در نسخهٔ افزونهٔ مرورگر در دسترس است.'; emit(); return; }
    state.pageComparisonLoading = true; state.pageComparisonError = ''; emit();
    try {
      const result = await Ext.runtime.sendMessage({ type: 'ghafel:list-open-products' });
      if (!result || result.error) throw new Error(result?.error || 'خواندن صفحه‌های باز ناموفق بود.');
      state.pageComparisonProducts = uniqueComparisonProducts([...(result.products || []), currentComparisonSnapshot()].filter(Boolean));
      state.pageComparisonSelected = state.pageComparisonProducts.filter(product => product.active).map(product => product.key);
      if (!state.pageComparisonProducts.length) state.pageComparisonError = 'صفحهٔ محصولی از فروشگاه‌های پشتیبانی‌شده پیدا نشد.';
      else if (state.pageComparisonProducts.length < 2) state.pageComparisonError = 'برای مقایسه، دست‌کم دو صفحهٔ محصول را در تب‌های باز داشته باشید.';
    } catch (error) { state.pageComparisonError = error.message || 'خواندن صفحه‌های باز ناموفق بود.'; }
    state.pageComparisonLoading = false; emit();
  }
  async function addProductLink(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (state.pageComparisonLoading) return;
    if (typeof Ext === 'undefined' || !Ext.tabs) { state.pageComparisonError = 'افزودن لینک در نسخهٔ افزونهٔ مرورگر در دسترس است.'; emit(); return; }
    state.pageComparisonLoading = true; state.pageComparisonError = ''; emit();
    try {
      const result = await Ext.runtime.sendMessage({ type: 'ghafel:read-product-link', url });
      if (!result || result.error || !result.product) throw new Error(result?.error || 'محصول از این لینک خوانده نشد.');
      const current = currentComparisonSnapshot(), linked = comparisonSnapshot(result.product);
      if (!linked) throw new Error('عنوان یا نشانی صفحهٔ محصول خوانده نشد.');
      state.pageComparisonProducts = uniqueComparisonProducts([...state.pageComparisonProducts, current, { ...linked, active: false }].filter(Boolean));
      state.pageComparisonSelected = [...new Set([current?.key, linked.key].filter(Boolean))];
      state.pageComparisonError = '';
    } catch (error) { state.pageComparisonError = error.message || 'خواندن لینک محصول ناموفق بود.'; }
    state.pageComparisonLoading = false; emit();
  }
  function setPageComparisonSelection(keys) {
    const allowed = new Set(state.pageComparisonProducts.map(product => product.key));
    state.pageComparisonSelected = [...new Set((Array.isArray(keys) ? keys : []).filter(key => allowed.has(key)))];
    emit();
  }
  function clearPageComparison() {
    state.pageComparisonProducts = []; state.pageComparisonSelected = []; state.pageComparisonError = ''; emit();
  }

  async function refreshProduct() {
    const x = Extract.product(document);
    const prev = state.product;
    const p = Model.product({ ...x, key: '', priceTs: Date.now() });
    p.key = keyFor(p);
    const sameProduct = !!prev && prev.key === p.key;
    p.color = String(x.color || '').trim();
    if (sameProduct && !p.color) {
      p.color = prev.color || '';
      if (!x.variantId) p.variantTitle = prev.variantTitle || p.color;
      if (!x.variantId) p.variantId = prev.variantId || '';
    }
    if (p.host.endsWith('digikala.com') && p.color) p.variantTitle = p.color;
    if (p.host.endsWith('digikala.com') && state.dk && state.dkProductId === String(p.id)) {
      const selected = pickDigikalaVariant(state.dk, p.color || p.variantTitle, p.variantId);
      state.dk = { ...state.dk, chosen: selected, exact: !!selected };
      if (selected) applyDigikalaVariant(p, selected);
      else if (p.color) p.variantId = '';
    } else if (p.host.endsWith('digikala.com') && sameProduct && p.color && U.compact(prev.color || prev.variantTitle || '') !== U.compact(p.color)) {
      p.variantId = '';
    }
    const previousComparisonKey = sameProduct ? comparisonKey(prev) : '';
    const nextComparisonKey = comparisonKey(p);
    const variantChanged = sameProduct && previousComparisonKey !== nextComparisonKey;
    const hadComparison = !state.freeSearch && (state.offers.length > 0 || Object.keys(state.sources).length > 0);
    // A manually entered price belongs to the old color; do not carry it to another variant.
    if (!p.unavailable && !p.price && sameProduct && !variantChanged && prev.priceSource === 'دستی') { p.price = prev.price; p.priceSource = 'دستی'; }
    if (state.key && state.key !== p.key) {
      state.compareGeneration++; state.compareAfterVariantChange = false;
      state.running = false; activeCompareGeneration = 0;
      state.offers = []; state.sources = {}; state.chart = null; state.chartError = ''; state.chartFromCache = false; state.chartFetchedAt = 0; state.chartStale = false; state.historyNotice = ''; state.dk = null; state.dkTs = 0; state.dkPromise = null; state.dkProductId = ''; state.dkFetching = false; state.variantIdx = 0; state.variantExact = false; state.variantManual = false;
    }
    if (variantChanged && !state.freeSearch) {
      state.compareGeneration++;
      state.offers = []; state.sources = {}; state.variantIdx = 0; state.variantExact = false; state.variantManual = false;
      state.banner = `رنگ «${p.color || p.variantTitle}» انتخاب شد؛ قیمت‌های قبلی کنار گذاشته شدند.`;
      if (state.chart) selectHistoryVariant(p, p.color || p.variantTitle);
      if (state.running) state.compareAfterVariantChange = true;
    }
    state.product = p; state.key = p.key;
    const rec = Store.touchProduct(p.key, { host: p.host, pid: p.id, title: p.title || '', url: p.url, variantTitle: p.variantTitle || p.color || '', variantId: p.variantId });
    // Only trustworthy readings enter local history (page still loading / weak heuristics would pollute it).
    if (p.price && p.title && TRUSTED_PAGE_PRICE.test(p.priceSource || '') && !(p.host.endsWith('digikala.com') && p.color && !p.variantId)) { if (Store.recordLocal(rec, p.price, 'page:' + p.priceSource, Date.now(), p.variantId)) Log.info('store', 'نقطهٔ محلی ثبت شد'); }
    else if (p.price) Log.info('store', 'قیمت برای تاریخچهٔ محلی ثبت نشد (منبع ضعیف یا نام خالی)');
    Store.save(); emit();
    // Guard against overlapping refreshProduct() calls racing to fetch the SAME in-flight Digikala product:
    // state.dk only becomes truthy once the fetch RESOLVES, so a second call arriving while the first is still
    // in flight must NOT see "!state.dk" as a green light — that was the bug behind the 429 storm.
    if (p.id && p.host.endsWith('digikala.com') && !state.dkFetching && (!state.dk || Date.now() - state.dkTs > 120000)) {
      state.dkFetching = true; state.dkTs = Date.now();
      state.dkProductId = String(p.id);
      const pending = loadDigikala(p, x.color);
      state.dkPromise = pending;
      const clearPending = () => {
        if (state.dkPromise === pending) { state.dkPromise = null; state.dkFetching = false; }
      };
      pending.then(clearPending, clearPending);
    }
    if (variantChanged && !state.freeSearch && hadComparison) queueVariantCompare(nextComparisonKey);
    return p;
  }

  async function loadDigikala(p, color) {
    try {
      const d = await Sources.dk.product(p.id, p.variantId);
      if (state.product?.key !== p.key || state.dkProductId !== String(p.id)) return;
      const current = state.product;
      const selected = pickDigikalaVariant(d, current.color || current.variantTitle || color, current.variantId);
      state.dk = d ? { ...d, chosen: selected, exact: !!selected } : null;
      if (d) {
        applyDigikalaMatchMetadata(current, d);
        if (current !== p) applyDigikalaMatchMetadata(p, d);
      }
      if (selected) {
        applyDigikalaVariant(current, selected);
        if (current !== p) applyDigikalaVariant(p, selected);
        const rec = Store.touchProduct(current.key, { variantTitle: current.variantTitle, variantId: current.variantId });
        if (current.price && current.title && TRUSTED_PAGE_PRICE.test(current.priceSource || '')) Store.recordLocal(rec, current.price, 'page:' + current.priceSource, Date.now(), current.variantId);
        Store.save();
      } else if (d && !current.price && d.variants.length && !current.color) {
        if (!current.unavailable) current.price = d.variants[0].price;
        if (!current.unavailable) current.priceSource = 'API دیجی‌کالا (ارزان‌ترین واریانت؛ واریانت دقیق نامشخص)';
      }
      emit();
    } catch (e) { Log.warn('dk-product', e.message); }
    if (!state.chart) loadHistory(state.product?.color || state.product?.variantTitle || color); // loadHistory checks the persisted cache and shared cooldown before making a request
  }

  const HISTORY_CACHE_TTL = 6 * 60 * 60 * 1000;
  function historyCacheFor(p) {
    const cached = Store.get().products[p.key]?.officialHistory;
    return cached && String(cached.productId) === String(p.id) && Number.isFinite(cached.fetchedAt) && Array.isArray(cached.chart?.variants) ? cached : null;
  }
  function selectHistoryVariant(p, color) {
    const preferred = [state.dk?.chosen?.title, p.variantTitle, color, Extract.selectedColor()].filter(Boolean);
    const pick = Sources.dk.pickVariant(state.chart, preferred);
    state.variantIdx = pick ? Math.max(0, state.chart.variants.indexOf(pick.variant)) : 0;
    state.variantExact = !!(pick && pick.exact); state.variantManual = false;
  }
  async function loadHistory(color, { refresh = false } = {}) {
    const p = state.product; if (!p || !p.id || state.chartLoading) return;
    const cached = historyCacheFor(p), age = cached ? Date.now() - cached.fetchedAt : Infinity;
    if (cached && !state.chart) {
      state.chart = cached.chart; state.chartFromCache = true; state.chartFetchedAt = cached.fetchedAt;
      state.chartStale = age > HISTORY_CACHE_TTL; selectHistoryVariant(p, color);
    }
    if (!refresh && cached && age <= HISTORY_CACHE_TTL) {
      state.chartError = ''; state.historyNotice = ''; state.chartLoading = false; emit(); return;
    }
    if (Date.now() < state.historyCooldownUntil) {
      state.chartLoading = false; state.historyNotice = 'rate-limit'; state.chartError = '';
      if (cached) { state.chart = cached.chart; state.chartFromCache = true; state.chartFetchedAt = cached.fetchedAt; state.chartStale = true; selectHistoryVariant(p, color); }
      emit(); return;
    }
    state.chartLoading = true; state.chartError = ''; state.historyNotice = ''; emit();
    try {
      const sharedCooldown = Number(await Store.getHistoryCooldown?.()) || 0;
      if (sharedCooldown > Date.now()) {
        state.historyCooldownUntil = Math.max(state.historyCooldownUntil, sharedCooldown);
        state.chartLoading = false; state.historyNotice = 'rate-limit'; state.chartError = '';
        if (cached) { state.chart = cached.chart; state.chartFromCache = true; state.chartFetchedAt = cached.fetchedAt; state.chartStale = true; selectHistoryVariant(p, color); }
        emit(); return;
      }
      state.chart = await Sources.dk.chart(p.id);
      state.historyCooldownUntil = 0; state.historyCooldownNote = ''; state.chartFromCache = false;
      state.chartFetchedAt = Date.now(); state.chartStale = false; state.historyNotice = '';
      selectHistoryVariant(p, color);
      Store.touchProduct(p.key).officialHistory = { productId: String(p.id), fetchedAt: state.chartFetchedAt, chart: state.chart };
      Store.save();
      Log.info('history', `بازهٔ داده: ${state.chart.range ? state.chart.range.days + ' روز' : '—'}, واریانت‌ها: ${state.chart.variants.length}`);
    } catch (e) {
      const retryMs = e.retryAfterMs > 0 ? e.retryAfterMs : (e.status === 429 ? 90000 : 20000);
      state.historyCooldownUntil = Date.now() + retryMs; state.historyCooldownNote = e.status === 429 ? 'rate-limit' : 'error';
      state.historyNotice = e.status === 429 ? 'rate-limit' : 'error';
      if (e.status === 429 && retryMs >= 30000) await Store.setHistoryCooldown?.(state.historyCooldownUntil);
      if (cached) {
        state.chart = cached.chart; state.chartFromCache = true; state.chartFetchedAt = cached.fetchedAt; state.chartStale = true;
        selectHistoryVariant(p, color); state.chartError = '';
      } else { state.chart = null; state.chartFromCache = false; state.chartFetchedAt = 0; state.chartStale = false; state.chartError = e.status === 429 ? '' : e.message; }
      const message = e.status === 429
        ? `HTTP 429؛ تلاش بعدی پس از ${Math.ceil(retryMs / 1000)} ثانیه`
        : e.message;
      if (e.status === 429) Log.warn('history', message); else Log.error('history', message);
    }
    state.chartLoading = false; emit();
  }

  async function runCompare(opts = {}) {
    if (state.running && !opts.freeSearch) return;
    const pageProduct = state.product || await refreshProduct();
    const generation = ++state.compareGeneration;
    activeCompareGeneration = generation;
    const comparedVariantKey = comparisonKey(pageProduct);
    const searchQuery = String(opts.query || '').trim();
    const freeSearch = opts.freeSearch === true && !!searchQuery;
    state.freeSearch = freeSearch; state.searchQuery = freeSearch ? searchQuery : ''; state.searchMode = freeSearch ? (opts.mode === 'related' ? 'related' : 'manual') : 'product';
    if (!pageProduct.title && !freeSearch) { state.offers = []; state.sources = {}; state.banner = 'نام محصول در این صفحه پیدا نشد.'; emit(); return; }
    const p = freeSearch
      ? Model.product({ id: `manual-search:${U.compact(searchQuery)}`, key: `manual-search:${U.compact(searchQuery)}`, host: 'manual-search', title: searchQuery })
      : pageProduct;
    state.banner = opts.automaticVariantRefresh
      ? `در حال مقایسهٔ قیمت‌های رنگ «${pageProduct.color || pageProduct.variantTitle || ''}»…`
      : '';
    state.running = true; state.offers = []; state.sources = {};
    emit();
    if (!freeSearch && p.host.endsWith('digikala.com')) {
      const pending = state.dkProductId === String(p.id) ? state.dkPromise : null;
      if (pending) await pending;
      if (generation !== state.compareGeneration || state.product?.key !== p.key || comparisonKey(state.product) !== comparedVariantKey) { finishInvalidatedCompare(generation); return; }
      if (state.product?.key === p.key && state.dkProductId === String(p.id) && state.dk) {
        applyDigikalaMatchMetadata(p, state.dk);
        if (state.product !== p) applyDigikalaMatchMetadata(state.product, state.dk);
      }
    }
    const reg = Sources.registry, cfg = settings().sources;
    for (const id of Object.keys(reg)) state.sources[id] = { status: reg[id].implemented ? (cfg[id] ? 'loading' : 'off') : 'unavailable', count: 0, note: reg[id].implemented ? '' : reg[id].note };
    emit();
    await Promise.all(Object.keys(reg).filter(id => reg[id].implemented && cfg[id]).map(async id => {
      try {
        const isCurrent = () => generation === state.compareGeneration;
        const onProgress = (label, offers) => {
          if (!isCurrent()) return;
          state.sources[id].progress = label;
          if (offers) {
            state.sources[id].count = offers.length;
            state.offers = state.offers.filter(o => o.sourceId !== id).concat(offers);
          }
          emit();
        };
        const r = await reg[id].fetch(p, { ...opts, onProgress, isCurrent, query: freeSearch ? searchQuery : opts.query, freeSearch });
        if (generation !== state.compareGeneration) return;
        state.sources[id] = { status: r.status === 'no-match' && r.rejected === 0 && !r.nearMiss?.length ? 'empty' : r.status, count: r.offers.length, note: r.note || '', error: r.error || '', nearMiss: r.nearMiss || [], candidates: r.candidates || [], chosenKey: r.chosenKey || '', query: r.query || '', productUrl: r.productUrl || '', tried: r.tried || [], ts: Date.now() };
        state.offers = state.offers.filter(o => o.sourceId !== id).concat(r.offers);
      } catch (e) { if (generation !== state.compareGeneration) return; state.sources[id] = { status: 'error', count: 0, error: e.message, ts: Date.now() }; Log.error(id, e.message); }
      emit();
    }));
    if (generation !== state.compareGeneration) { finishInvalidatedCompare(generation); return; }
    const mirroredSource = { 'basalam.com': 'basalam', 'digikala.com': 'digikala_shop', 'snappshop.ir': 'snappshop', 'tapsi.shop': 'tapsi_shop' };
    let removedDuplicates = 0, removedUnverified = 0;
    state.offers = state.offers.filter(offer => {
      if (offer.sourceId !== 'emalls') return true;
      const sourceId = mirroredSource[offer.sellerKey], sourceState = sourceId && state.sources[sourceId];
      if (!sourceState || !['ok', 'no-match'].includes(sourceState.status)) return true;
      const verifiedDuplicate = sourceState.status === 'ok' && offer.availabilityStatus !== 'unavailable' &&
        state.offers.some(native => native !== offer && native.sourceId === sourceId && native.availabilityStatus === 'available' &&
          native.sellerKey === offer.sellerKey && Match.evaluate(offer.matchTitle, native.matchTitle, { strict: true }).ok);
      if (verifiedDuplicate) { removedDuplicates++; return false; }
      if (sourceState.status === 'no-match') { removedUnverified++; return false; }
      return true;
    });
    if (removedDuplicates || removedUnverified) {
      const emallsState = state.sources.emalls;
      if (emallsState) {
        emallsState.count = state.offers.filter(offer => offer.sourceId === 'emalls').length;
        if (!emallsState.count) emallsState.status = 'no-match';
        emallsState.note = [emallsState.note,
          removedDuplicates ? `${U.toFa(removedDuplicates)} پیشنهاد تکراری ایمالز با منبع اصلی یکی بود و حذف شد` : '',
          removedUnverified ? `${U.toFa(removedUnverified)} پیشنهاد ایمالز در فروشگاه اصلی تأیید نشد و کنار گذاشته شد` : ''].filter(Boolean).join('؛ ');
      }
      if (removedDuplicates) Log.info('emalls', `${U.toFa(removedDuplicates)} پیشنهاد تکراری با منبع اصلی ادغام شد`);
      if (removedUnverified) Log.warn('emalls', `${U.toFa(removedUnverified)} پیشنهاد فروش ایمالز در منبع مستقیم تأیید نشد و نمایش داده نشد`);
    }
    state.running = false;
    if (opts.automaticVariantRefresh) state.banner = `نتایج قیمت برای رنگ «${state.product?.color || state.product?.variantTitle || ''}» به‌روز شد.`;
    emit();
  }
  function runRelatedSearch() {
    const query = Match.broadenedQuery(state.product?.title || '');
    if (!query) { state.banner = 'عبارت کافی برای گسترش جست‌وجو پیدا نشد.'; emit(); return; }
    return runCompare({ query, freeSearch: true, mode: 'related' });
  }

  // Switch the matched Torob product (e.g. another colour/model variant) without re-running other sources.
  async function pickCandidate(key) {
    const p = state.product, st = state.sources.torob; if (!p || !st || state.running) return;
    const generation = ++state.compareGeneration; activeCompareGeneration = generation;
    state.running = true; emit();
    try {
      const r = await Sources.torob.fetch(p, { query: st.query, pickKey: key });
      if (generation !== state.compareGeneration) { finishInvalidatedCompare(generation); return; }
      state.offers = state.offers.filter(o => o.sourceId !== 'torob').concat(r.offers);
      state.sources.torob = { ...st, status: r.status, count: r.offers.length, note: r.note, candidates: r.candidates, chosenKey: r.chosenKey || key, productUrl: r.productUrl || '', ts: Date.now(), error: '' };
    } catch (e) {
      if (generation !== state.compareGeneration) { finishInvalidatedCompare(generation); return; }
      state.sources.torob = { ...st, status: 'error', error: e.message }; Log.error('torob', e.message);
    }
    state.running = false; emit();
  }
  function setManualPrice(n) {
    const p = state.product; if (!p || !(n > 0)) return;
    p.price = n; p.priceSource = 'دستی'; p.priceTs = Date.now();
    const rec = Store.touchProduct(p.key); Store.recordLocal(rec, n, 'manual', Date.now(), p.variantId); Store.save(); emit();
  }
  function feedbackProductKey(product) {
    return String(product?.key || '') + '|variant|' + String(product?.variantId || '');
  }
  function matchFeedback(offer) {
    if (!state.product || state.freeSearch || !offer) return null;
    return Store.matchFeedbackFor(feedbackProductKey(state.product), offer);
  }
  function partitionMatchFeedback(offers) {
    const visible = [], rejected = [];
    for (const offer of offers || []) {
      if (matchFeedback(offer)?.verdict === 'wrong') rejected.push(offer);
      else visible.push(offer);
    }
    return { visible, rejected };
  }
  function setMatchFeedback(offer, verdict, reason = '') {
    const product = state.product;
    if (!product || state.freeSearch || !offer || (verdict !== null && verdict !== 'correct' && verdict !== 'wrong')) return null;
    if (verdict === 'wrong' && !Model.matchFeedbackReason(reason)) return null;
    const title = [product.title, product.variantTitle].filter(Boolean).join(' ');
    const evidence = Match.evidence(product.title, offer.matchTitle, { brandAliases: product.brandAliases || [], variantTitle: product.variantTitle || '' });
    const saved = Store.setMatchFeedback(feedbackProductKey(product), title, offer, verdict, { reason, evidence });
    Log.info('match', verdict === 'wrong' ? 'پیشنهاد به‌عنوان محصول اشتباه ثبت شد (محلی)' : verdict === 'correct' ? 'تطبیق درست ثبت شد (محلی)' : 'بازخورد تطبیق بازگردانی شد (محلی)');
    emit();
    return saved;
  }

  const selectedVariant = () => state.chart && state.chart.variants[state.variantIdx] || null;
  function historyPoints() { const v = selectedVariant(); return v ? v.points : []; }
  function localHistoryPoints() {
    const p = state.product || {}, rec = p.key && Store.get().products[p.key];
    const points = rec && Array.isArray(rec.local) ? rec.local : [];
    const chartVariants = state.chart && state.chart.variants || [], selected = selectedVariant();
    const selectedTitle = U.compact(selected && selected.title || '');
    const currentTitle = U.compact(state.dk?.chosen?.title || p.variantTitle || Extract.selectedColor() || '');
    if (selectedTitle && currentTitle && !selectedTitle.includes(currentTitle) && !currentTitle.includes(selectedTitle)) return [];
    // Older local records have no variant id. Use them only when the chart is unambiguous.
    return points.filter(x => x.variantId
      ? String(x.variantId) === String(p.variantId || '')
      : !p.id || chartVariants.length === 1);
  }
  function combinedHistoryPoints() {
    const byDay = new Map();
    for (const x of localHistoryPoints()) {
      const point = { t: x.t, day: U.isoDay(x.t), price: x.p, rrp: null, seller: '', warranty: '', marketable: x.p > 0, source: x.src || 'local', kind: 'local' };
      byDay.set(point.day, point);
    }
    // Official points take precedence on a day with both sources.
    for (const point of Analysis.valid(historyPoints())) byDay.set(U.isoDay(point.t), point);
    return [...byDay.values()].sort((a, b) => a.t - b.t);
  }
  function inspector() {
    const pts = combinedHistoryPoints(); const p = state.product || {};
    const variantCount = state.chart?.variants.length || 0;
    return Analysis.inspect(pts, {
      currentPrice: p.price, claimedOld: p.oldPrice,
      variantCount,
      variantVerified: variantCount <= 1 || state.variantExact || state.variantManual
    });
  }
  function advice() {
    const p = state.product || {}; const pts = combinedHistoryPoints();
    const hostKey = Extract.matchKnownSite(p.host || '') || '';
    const purchasableOffers = partitionMatchFeedback(state.offers).visible.filter(offer => offer.availabilityStatus === 'available' && !offer.flags?.includes('variant-unverified'));
    return Analysis.advise({ current: p.price, offers: purchasableOffers, hostKey, st: Analysis.stats(pts), insp: pts.length ? inspector() : null });
  }
  return { state, on, emit, pickCandidate, settings, refreshProduct, loadHistory, runCompare, runRelatedSearch, loadOpenProductTabs, addProductLink, setPageComparisonSelection, clearPageComparison, setManualPrice, matchFeedback, setMatchFeedback, partitionMatchFeedback, selectedVariant, historyPoints, localHistoryPoints, combinedHistoryPoints, inspector, advice };
})();
