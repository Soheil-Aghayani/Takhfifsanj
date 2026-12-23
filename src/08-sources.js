/* ===== Sources: independent modules. A failing source never disables the others. ===== */
const Sources = (() => {
  const TOROB_REF = 'https://torob.com/';
  const getTorobCooldown = () => typeof Store !== 'undefined' && Store.getTorobCooldown ? Store.getTorobCooldown() : Promise.resolve(0);
  const saveTorobCooldown = until => typeof Store !== 'undefined' && Store.setTorobCooldown ? Store.setTorobCooldown(until) : Promise.resolve();
  const DK_REF = 'https://www.digikala.com/';
  const SEARCH_QUERY_NOISE = new Set(['مخصوص', 'مدل', 'قیمت', 'خرید', 'ارزان', 'ارزانترین', 'اورجینال', 'اصل', 'مناسب', 'و', 'با', 'از', 'برای', 'در', 'به']);
  const TOROB_FREE_SEARCH_PRODUCT_LIMIT = 2;
  const TOROB_PRODUCT_RECORD_LIMIT = 2;
  const TOROB_OFFER_LIMIT = 5;
  // Torob appends VAR-* catalog identifiers to some titles. These identify
  // Torob records, not shopper-facing models or variants, so ignore them in
  // matching, deduplication, and the visible candidate title.
  const candidateTitle = r => [r?.name1, r?.name2].filter(Boolean).join(' ')
    .replace(/\bVAR[\s._-]*\d+\b/gi, ' ').replace(/\s+/g, ' ').trim();
  function manualTerms(raw) {
    const original = String(raw || '').trim();
    if (!original) return [];
    const normalized = U.digits(original).replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200e\u200f]/g, ' ').replace(/\s+/g, ' ').trim();
    const codes = Match.modelCodes(original), brands = Match.brandFamilies(original);
    const focused = codes.length && brands.length === 1 ? [Match.brandLabel(brands[0]), ...codes].join(' ') : '';
    return [...new Set([original, focused || normalized].filter(Boolean))].slice(0, 2);
  }
  // Origin is a forbidden header for GM requests; cookies are sent (anonymous:false) so Digikala's CDN accepts the call; page fetch is the fallback.
  const DK_OPTS = { referer: DK_REF, headers: { 'x-web-client': 'desktop', 'x-web-client-id': 'web' }, anonymous: false, pageFetchFallback: true };
  // Torob can attach an unrelated marketplace page to an otherwise relevant base product.
  // Exclude the exact unwanted Basalam page; keep Torob redirect links usable as product references.
  const EXCLUDED_TOROB_SELLER_PAGES = new Set(['basalam.com/pakhshshop/product/25406964']);
  function isExcludedTorobSellerPage(raw, depth = 0) {
    if (depth > 4) return false;
    try {
      const u = new URL(raw, 'https://api.torob.com/'), host = u.hostname.toLowerCase().replace(/^www\./, '');
      const path = u.pathname.replace(/\/+$/, '').toLowerCase();
      if (EXCLUDED_TOROB_SELLER_PAGES.has(host + path)) return true;
      for (const key of ['to', 'url', 'redirect_url']) {
        const nested = u.searchParams.get(key);
        if (nested && nested !== raw && isExcludedTorobSellerPage(nested, depth + 1)) return true;
      }
      if (host === 'relay.basalam.com' && path === '/r') return false;
      return false;
    } catch { return false; }
  }

  function tefalMinutEasyCapacity(title) {
    const name = U.normalize(title);
    if (!/(?:^| )(?:تفال|tefal)(?: |$)/.test(name)
      || !/(?:زودپز|pressure cooker)/.test(name)
      || !/\bminut easy\b/.test(name)
      || /دوقلو|برقی|\b(?:electric|twin|set|bundle)\b/.test(name)) return null;
    const capacities = Match.specs(title).l;
    return capacities?.size === 1 ? [...capacities][0] : null;
  }

  function sameTefalMinutEasy(a, b) {
    const capacity = tefalMinutEasyCapacity(a);
    if (capacity === null || capacity !== tefalMinutEasyCapacity(b)) return false;
    const left = Match.modelCodes(a), right = Match.modelCodes(b);
    return !left.length || !right.length || left.some(code => right.includes(code));
  }

  // ---------- Torob: seller prices (engine 8.7 flow, unchanged endpoints) ----------
  const torob = {
    id: 'torob', label: 'ترب', icon: 'torob', kind: 'offers', implemented: true, hosts: ['api.torob.com'],
    note: 'جست‌وجوی چندمرحله‌ای ← انتخاب محصول مطابق (قابل‌تغییر دستی) ← فهرست فروشندگان',
    titles: prod => [...new Set([Extract.coreTitle(prod.title), prod.title, ...(prod.altTitles || [])].filter(Boolean))],
    // Search high-signal terms first. Long page headings commonly append dimensions,
    // package contents and marketing copy, which makes exact marketplace search worse.
    queries(prod, override) {
      if (override) return manualTerms(override);
      const t = torob.titles(prod), codes = [...new Set(t.flatMap(Match.modelCodes))];
      const en = (prod.altTitles || []).find(x => /^[\x00-\x7F\s]+$/.test(x));
      const core = Extract.coreTitle(prod.title) || prod.title || '';
      const codeQuery = codes.slice().sort((a, b) => b.length - a.length)[0] || '';
      const searchTokens = text => U.tokens(text).filter(token => !/^\d+ch$/i.test(token));
      const prefix = searchTokens(core).filter(x => !codes.some(code => x.length >= 2 && code.includes(x)) && !SEARCH_QUERY_NOISE.has(x)).slice(0, 5).join(' ');
      const focused = [prefix, codes.join(' ')].filter(Boolean).join(' ');
      const shortEnglish = en ? Extract.coreTitle(en) : '';
      const aliases = Array.isArray(prod.brandAliases) ? prod.brandAliases : [prod.brandAliases];
      const knownBrands = Match.brandFamilies(core);
      const metadata = [prod.brandEn, ...aliases, prod.brand].filter(Match.usableBrand);
      const shortCode = codeQuery && codeQuery.length <= 3;
      const family = knownBrands.length === 1 ? knownBrands[0] : '';
      const searchableBrand = metadata.find(x => /[a-z]/i.test(x)) || (shortCode && family ? Match.brandLabel(family) : '');
      if (shortCode && codes.length === 1) {
        const words = Match.searchTokens(core).filter(word =>
          word !== codeQuery && word !== family && !SEARCH_QUERY_NOISE.has(word));
        const context = words.slice(0, 3).join(' ');
        const code = codeQuery.toUpperCase();
        const local = [prefix.replace(/(?:^| )شماره(?= |$)/g, '').trim(), code].filter(Boolean).join(' ');
        const alternate = [context, searchableBrand, code].filter(Boolean).join(' ');
        return [...new Set([local, alternate, core, shortEnglish].filter(q => q && U.normalize(q) !== codeQuery))].slice(0, 4);
      }
      const brandCodeQuery = searchableBrand && codeQuery ? `${String(searchableBrand).trim()} ${codeQuery}` : '';
      const liters = Match.specs(prod.title).l;
      const capacityQuery = liters?.size === 1 && prefix ? `${prefix} ${[...liters][0]} لیتر` : '';
      const compactTitle = U.normalize(core).replace(/ (?:مناسب انواع پوست|ظرفیت|حجم|وزن|مخصوص|اصل) /g, ' ')
        .replace(/\s+/g, ' ').trim();
      const candidates = codes.length
        ? [brandCodeQuery, focused, ...(brandCodeQuery ? [] : [codeQuery]), core, shortEnglish]
        : [compactTitle, core, capacityQuery, searchTokens(core).slice(0, 5).join(' '), shortEnglish];
      const distinct = new Map();
      for (const candidate of candidates) {
        const key = U.normalize(candidate);
        if (key && !distinct.has(key)) distinct.set(key, candidate.trim());
      }
      return [...distinct.values()].slice(0, 4);
    },
    candidateTitle,
    productUrl(row, query = '') {
      // Torob's random_key is the product-page UUID. Do not treat arbitrary
      // merchant URLs as a Torob product page.
      for (const raw of [row?.web_client_absolute_url, row?.product_url]) {
        if (typeof raw !== 'string' || !raw) continue;
        try {
          const url = new URL(raw, 'https://torob.com/');
          if (url.protocol === 'https:' && ['torob.com', 'www.torob.com'].includes(url.hostname) &&
            /^\/p\/[^/]+(?:\/|$)/.test(url.pathname)) return url.href;
        } catch {}
      }
      const key = String(row?.random_key || '');
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key))
        return 'https://torob.com/p/' + key + '/';
      return 'https://torob.com/search/?query=' + encodeURIComponent(query || candidateTitle(row));
    },
    candidateProfile(r) {
      const title = torob.candidateTitle(r);
      const normalized = U.normalize(title), codes = Match.modelCodes(title);
      const tokens = [...new Set(normalized.split(' ').filter(token => token && !U.STOP.has(token)))];
      const codeParts = new Set(tokens.filter(token => {
        const part = token.replace(/[^a-z0-9]/g, '');
        return part && codes.some(code => code.includes(part));
      }));
      const suffixes = ['pro', 'plus', 'lite', 'max', 'ultra', 'mini', 'neo', 'air', 'se', 'fe', 'پرو', 'پلاس', 'لایت', 'مکس', 'اولترا', 'مینی', 'نیو', 'ایر'];
      const hasPhrase = phrase => (' ' + normalized + ' ').includes(' ' + U.normalize(phrase) + ' ');
      const packageInfo = (() => {
        const text = U.normalize(U.digits(title));
        const packageWords = '(?:^|\\s)(?:بسته|پک|ست|مجموعه|pack|set|bundle)(?=\\s|$)';
        const number = '(\\d+|یک|یکی|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده)';
        const countPatterns = [
          new RegExp(packageWords + '\\s*(?:از\\s*)?' + number + '\\s*(?:عدد(?:ی)?|تایی|pcs?|pieces?)', 'i'),
          new RegExp('(?<![a-z0-9])' + number + '\\s*(?:عدد(?:ی)?|تایی|pcs?|pieces?)(?=\\s|$)', 'i'),
          new RegExp('(?:pack|set)\\s*(?:of\\s*)?' + number + '(?=\\s|$)', 'i')
        ];
        for (const pattern of countPatterns) {
          const match = text.match(pattern);
          if (match) {
            const wordCounts = { یک: 1, یکی: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10 };
            return 'count:' + (wordCounts[match[1]] || Number(match[1]));
          }
        }
        return new RegExp(packageWords, 'i').test(text) ? 'package:unspecified' : '';
      })();
      return {
        title, codes,
        packageInfo,
        tokens: new Set([...tokens.filter(token => !codeParts.has(token)), ...codes]),
        plainTokens: new Set(tokens.filter(token => !codeParts.has(token))),
        colors: new Set(Match.colors(title)),
        suffixes: new Set(suffixes.filter(hasPhrase)),
        brands: new Set(Match.brandFamilies(title)),
        types: new Set(Match.productTypes(title)),
        specs: Match.specs(title)
      };
    },
    candidateIdentity(r) {
      // Torob may return the same base product under different random_keys and
      // title word order across the search ladder. Compare normalized token sets
      // so punctuation, duplicate words, and filler such as «مدل» do not create
      // duplicate choices; meaningful color/model/spec tokens remain distinct.
      return [...torob.candidateProfile(r).tokens].sort().join(' ');
    },
    searchIdentity(r) {
      // Search results must retain package counts and other one-digit variants;
      // the strict-comparison identity intentionally ignores some of those.
      const tokens = U.normalize(torob.candidateTitle(r)).split(' ').filter(token => token && !U.STOP.has(token) && !SEARCH_QUERY_NOISE.has(token));
      return [...new Set(tokens)].sort().join(' ');
    },
    sameCandidateProduct(a, b) {
      const x = torob.candidateProfile(a), y = torob.candidateProfile(b);
      const overlaps = (left, right) => [...left].filter(value => right.has(value));
      // A stated bundle/count is part of the product identity. Do not merge a
      // single item with a multi-pack, or an unknown pack with an explicit one.
      if ((x.packageInfo || y.packageInfo) && x.packageInfo !== y.packageInfo) return false;
      if (torob.candidateIdentity(a) === torob.candidateIdentity(b)) return true;
      const compatibleCodes = (left, right) => left === right || (Math.min(left.length, right.length) >= 4 && (left.endsWith(right) || right.endsWith(left)));
      const codeOverlap = x.codes.some(aCode => y.codes.some(bCode => compatibleCodes(aCode, bCode)));
      const exactCodeOverlap = x.codes.some(aCode => y.codes.includes(aCode));
      const brandOverlap = overlaps(x.brands, y.brands).length > 0;
      if (x.codes.length && y.codes.length && !codeOverlap) return false;
      if (x.brands.size && y.brands.size && !brandOverlap) return false;
      if (x.types.size && y.types.size && !overlaps(x.types, y.types).length) return false;
      if ((x.colors.size || y.colors.size) && !overlaps(x.colors, y.colors).length) return false;
      if ((x.suffixes.size || y.suffixes.size) && !overlaps(x.suffixes, y.suffixes).length) return false;
      for (const unit of new Set([...Object.keys(x.specs), ...Object.keys(y.specs)])) {
        const aValues = x.specs[unit], bValues = y.specs[unit];
        if (aValues && bValues && ![...aValues].some(value => bValues.has(value))) return false;
      }
      if (sameTefalMinutEasy(x.title, y.title)) return true;

      const shared = overlaps(x.plainTokens, y.plainTokens).length;
      const smaller = Math.min(x.plainTokens.size, y.plainTokens.size);
      const union = new Set([...x.plainTokens, ...y.plainTokens]).size;
      const containment = smaller ? shared / smaller : 0;
      const jaccard = union ? shared / union : 0;
      const sameType = overlaps(x.types, y.types).length > 0;
      const sharedIdentityTerms = overlaps(x.plainTokens, y.plainTokens).filter(token =>
        !Match.brandFamilies(token).length && !SEARCH_QUERY_NOISE.has(token) && !['کد', 'code', 'original', 'genuine'].includes(token));
      // A compatible model code plus matching product type is stronger than
      // small title wording changes between Torob's search queries.
      if (codeOverlap && sameType && shared >= 2) return true;
      // Some categories (for example stationery) are not in the type taxonomy.
      // An exact model code, matching known brand, and one shared product word
      // can merge alternate catalog titles without masking known spec conflicts.
      if (exactCodeOverlap && x.brands.size && y.brands.size && brandOverlap && sharedIdentityTerms.length >= 1) return true;
      // Without that anchor, require near two-way title similarity so unrelated
      // products and vague short titles are not collapsed together.
      return shared >= 3 && containment >= 0.9 && jaccard >= 0.78;
    },
    async search(q) {
      const e = encodeURIComponent(q);
      const r = await Net.json(`https://api.torob.com/v4/base-product/search/?page=0&sort=popularity&size=24&query=${e}&q=${e}&source=next_desktop`, { referer: TOROB_REF, timeout: 15000, anonymous: true });
      return { results: Array.isArray(r.results) ? r.results : [], searchId: r.search_id || r.searchId || '' };
    },
    // Evaluate against every known title of the product (page title + Digikala official titles) and keep the best verdict.
    evalCand(prod, r) {
      const ct = torob.candidateTitle(r);
      // Check model/spec contradictions before token coverage: long page headings may have low overlap.
      const titles = torob.titles(prod);
      const aliases = Array.isArray(prod.brandAliases) ? prod.brandAliases : [prod.brandAliases];
      const brandAliases = [...new Set([...aliases, prod.brand, prod.brandEn, ...titles.flatMap(Match.brandFamilies)].filter(Boolean))];
      const primaryTitle = prod.title || titles[0] || '';
      const variantTitle = prod.variantTitle || '';
      const primary = Match.evaluate(primaryTitle, ct, { strict: true, brandAliases, variantTitle });
      const hardConflicts = ['model-mismatch', 'spec-mismatch', 'spec-unverified', 'brand-mismatch', 'category-mismatch', 'category-unverified', 'package-mismatch', 'package-unverified', 'low-context', 'variant-mismatch'];
      if (primary.flags.some(flag => hardConflicts.includes(flag))) return primary;
      if (primary.flags.includes('no-model-code') && !primary.ok && sameTefalMinutEasy(primaryTitle, ct)) {
        const variant = Match.variantCompatibility(variantTitle, ct);
        const flags = variant.status === 'unknown' ? ['no-model-code', 'variant-unverified'] : ['no-model-code'];
        return { ok: true, score: 0.74, level: 'medium', flags, reasons: ['برند، سری Minut Easy و ظرفیت یکسان‌اند'] };
      }
      const alternatives = titles.filter(title => title !== primaryTitle).map(title => Match.evaluate(title, ct, { strict: true, brandAliases, variantTitle }));
      return [primary, ...alternatives].filter(ev => ev.ok).sort((a, b) => b.score - a.score)[0] || primary;
    },
    async sellers(prod, base, ev, searchId, { freeSearch = false } = {}) {
      const baseTitle = torob.candidateTitle(base);
      const params = new URLSearchParams({ source: 'next_mobile', discover_method: 'direct', prk: base.random_key, list_type: 'products_info' });
      if (searchId) params.set('search_id', searchId);
      const res = await Net.json('https://api.torob.com/v4/base-product/sellers/?' + params, { referer: TOROB_REF, timeout: 15000, anonymous: true });
      const list = res?.results || res?.products_info?.result || [], ts = Date.now();
      const excludedOffer = s => [s.page_url, s.redirect_url, s.product_url, s.url].filter(Boolean).some(isExcludedTorobSellerPage);
      const sellerTitle = s => [s.name1 || s.product_name || s.title || '', s.name2 || ''].filter(Boolean).join(' ').trim();
      const conflictingTitle = s => {
        const title = sellerTitle(s);
        if (!title) return false;
        const references = freeSearch ? [baseTitle] : [prod.title, baseTitle];
        return references.some(reference => {
          const model = Match.modelCodeMatch(reference, title);
          const expectedBrands = Match.brandFamilies(reference), actualBrands = Match.brandFamilies(title);
          return Match.specCompatibility(reference, title).conflicts.length > 0
            || (expectedBrands.length > 0 && actualBrands.length > 0 && !actualBrands.some(b => expectedBrands.includes(b)))
            || (!freeSearch && Match.variantCompatibility(prod.variantTitle || prod.color || '', title).status === 'mismatch')
            || (Match.modelCodes(title).length > 0 && model.codes.length > 0 && model.found.length === 0)
            || !!Match.identityConflict(reference, title, { strict: false });
        });
      };
      const eligible = list.filter(s => !excludedOffer(s) && s.availability !== false && s.is_price_unreliable !== true && !conflictingTitle(s)), excluded = list.length - eligible.length;
      const mapped = eligible.map(s => {
        const shop = String(s.shop_name || s.domain || s.shop_text || '').replace(/^www\./, '');
        const key = Extract.matchKnownSite(s.domain || shop) || Extract.matchKnownSite(shop);
        const more = s.more_info || {}, badges = Array.isArray(s.badges) ? s.badges.filter(value => typeof value === 'string').map(value => value.trim()).filter(Boolean) : [];
        const shippingInfo = [...new Set([
          ...(Array.isArray(more.shipping_types) ? more.shipping_types.filter(value => typeof value === 'string') : []),
          ...(more.free_shipping === true ? ['ارسال رایگان'] : []),
          ...(more.same_day_delivery === true ? ['تحویل در همان روز'] : []),
          ...(more.payment_on_delivery === true ? ['پرداخت در محل'] : []),
          ...badges.filter(value => /ارسال|تحویل|پیک|پست|تیپاکس/.test(value))
        ].map(value => value.trim()).filter(Boolean))];
        const warrantyInfo = [...new Set([
          ...[s.warranty, s.warranty_info, s.guarantee_info?.title, s.guarantee_info?.text].filter(value => typeof value === 'string'),
          ...(s.guarantee_info?.status === 'enabled' ? ['وضعیت گارانتی: فعال'] : []),
          ...badges.filter(value => /گارانتی|ضمانت/.test(value))
        ].map(value => value.trim()).filter(Boolean))];
        const details = marketOfferDetails({ ...s, ...more }, { shippingInfo, warrantyInfo });
        const variantUnverified = !freeSearch && ev.flags.includes('variant-unverified');
        return Model.offer({ sourceId: 'torob', candidateId: String(base.random_key || ''), productId: prod.id, seller: key ? (Extract.KNOWN[key][0] || key) : shop, sellerKey: key || '', sellerUrl: String(s.page_url || s.redirect_url || s.product_url || s.url || ''), price: Number(s.price ?? s.price_value),
          ts, dataSource: 'torob:base-product/sellers', matchConfidence: freeSearch || variantUnverified ? null : ev.score, matchLevel: freeSearch ? '' : variantUnverified ? 'medium' : ev.level, matchTitle: baseTitle, flags: freeSearch ? [] : ev.flags, ...details });
      });
      if (excluded) Log.info('torob', `${excluded} صفحهٔ فروش نامرتبط حذف شد`);
      const raw = mapped.filter(o => o.seller && o.price > 0);
      const byS = new Map(), dup = {};
      for (const o of raw) { const k = o.sellerKey || o.seller; dup[k] = (dup[k] || 0) + 1; const cur = byS.get(k); if (!cur || o.price < cur.price) byS.set(k, o); }
      const offers = [...byS.values()].map(o => { const k = o.sellerKey || o.seller; if (dup[k] > 1) o.flags = [...o.flags, 'dedup:' + dup[k]]; return o; });
      Log.info('torob', `${raw.length} فروشنده → ${offers.length} پس از حذف تکراری`);
      return offers.sort((a, b) => a.price - b.price).slice(0, TOROB_OFFER_LIMIT);
    },
    async fetch(prod, { query, pickKey, freeSearch = false, onProgress, isCurrent } = {}) {
      const tried = [], nearMiss = new Map(), rejected = new Set(), byKey = new Map();
      const qs = torob.queries(prod, query);
      const cooldownUntil = await getTorobCooldown();
      if (cooldownUntil > Date.now()) {
        const minutes = Math.ceil((cooldownUntil - Date.now()) / 60000);
        const error = new Error(`ترب موقتاً درخواست‌ها را محدود کرده؛ جست‌وجو تا ${U.toFa(minutes)} دقیقهٔ دیگر متوقف است.`);
        error.torobCooldown = true;
        throw error;
      }
      const responses = [];
      const savedVerdict = row => {
        if (freeSearch || !prod.key || typeof Store === 'undefined' || !Store.matchFeedbackFor) return '';
        const productKey = String(prod.key) + '|variant|' + String(prod.variantId || '');
        return Store.matchFeedbackFor(productKey, { sourceId: 'torob', candidateId: row.random_key, matchTitle: torob.candidateTitle(row) })?.verdict || '';
      };
      const pace = async () => {
        if (onProgress) await U.sleep(2200);
        if (isCurrent && !isCurrent()) throw new Error('جست‌وجو تغییر کرد');
      };
      for (let index = 0; index < qs.length; index++) {
        if (index) await pace();
        onProgress?.('جست‌وجوی ترب · عبارت ' + U.toFa(index + 1) + ' از ' + U.toFa(qs.length));
        const q = qs[index];
        try {
          const res = await torob.search(q);
          responses.push({ q, index, res });
          if (freeSearch && res.results.some(row => row?.random_key && Number(row.price) > 0 && !row.is_adv && freeSearchMatch(query, torob.candidateTitle(row)).ok)) break;
          // A verified, high-scoring match is enough for the normal comparison.
          // Search remaining phrases only if no such match exists, or if the
          // selected record later has no usable sellers.
          if (!freeSearch && !pickKey && res.results.some(row => {
            if (!row?.random_key || !row.name1 || row.is_adv || !(Number(row.price) > 0) || savedVerdict(row) === 'wrong') return false;
            const ev = torob.evalCand(prod, row);
            return ev.ok && ev.level === 'high' && !ev.flags.includes('variant-unverified');
          })) break;
        }
        catch (error) {
          responses.push({ q, index, error });
          if (error.status === 490 || error.torobCooldown) {
            const until = Math.max(Date.now() + TOROB_HTTP_490_COOLDOWN_MS, Date.now() + Number(error.retryAfterMs || 0));
            await saveTorobCooldown(until);
            Log.warn('torob', 'ادامهٔ جست‌وجو برای ۳۰ دقیقه متوقف شد تا محدودیت موقت ترب تشدید نشود');
            break;
          }
        }
      }
      const blockedSearch = responses.find(item => item.error?.status === 490 || item.error?.torobCooldown);
      if (blockedSearch) throw blockedSearch.error;
      const rank = { high: 0, medium: 1, low: 2 };
      const variantRank = candidate => candidate.ev.flags.includes('variant-unverified') ? 1 : 0;
      const feedbackRank = candidate => candidate.feedback === 'correct' ? 0 : candidate.feedback === 'wrong' ? 2 : 1;
      const compareCandidates = (a, b) => feedbackRank(a) - feedbackRank(b) || variantRank(a) - variantRank(b) || rank[a.ev.level] - rank[b.ev.level] || b.ev.score - a.ev.score || a.queryIndex - b.queryIndex || Number(a.r.price) - Number(b.r.price);
      let firstError = null, successfulSearches = 0;
      for (const item of responses) {
        tried.push(item.q);
        if (item.error) {
          if (item.error.status === 490 || item.error.torobCooldown) firstError = item.error;
          else firstError ||= item.error;
          Log.warn('torob', 'جست‌وجوی مرحلهٔ ' + (item.index + 1) + ' ناموفق: ' + item.error.message);
          continue;
        }
        successfulSearches++;
        const res = item.res;
        Log.info('torob', `«${item.q}» → ${res.results.length} نتیجه`);
        const valid = res.results.filter(r => r && r.name1 && !r.is_adv && Number(r.price) > 0 && r.random_key);
        for (const r of valid) {
          const title = torob.candidateTitle(r);
          const candidate = { r, ev: freeSearch ? freeSearchMatch(query, title) : torob.evalCand(prod, r), searchId: res.searchId, q: item.q, queryIndex: item.index, feedback: savedVerdict(r) };
          if (!candidate.ev.ok || candidate.ev.level === 'low') {
            rejected.add(r.random_key);
            if (!freeSearch && candidate.ev.flags.some(flag => ['model-mismatch', 'spec-mismatch', 'spec-unverified', 'brand-mismatch', 'category-mismatch', 'category-unverified', 'low-context', 'low-coverage'].includes(flag)) && nearMiss.size < 8 && !nearMiss.has(r.random_key)) nearMiss.set(r.random_key, { title, reason: candidate.ev.reasons[0] });
            continue;
          }
          const current = byKey.get(r.random_key);
          if (!current || compareCandidates(candidate, current) < 0) byKey.set(r.random_key, candidate);
        }
      }
      if (!successfulSearches && firstError) throw firstError;
      const ok = [], searchIdentities = new Set(), productGroups = [];
      for (const candidate of [...byKey.values()].sort(compareCandidates)) {
        if (freeSearch) {
          const identity = torob.searchIdentity(candidate.r) || String(candidate.r.random_key || '');
          if (searchIdentities.has(identity)) continue;
          searchIdentities.add(identity);
          ok.push(candidate);
        } else {
          const group = productGroups.find(current => torob.sameCandidateProduct(current[0].r, candidate.r));
          if (group) group.push(candidate);
          else { productGroups.push([candidate]); ok.push(candidate); }
        }
      }
      const misses = [...nearMiss.values()].slice(0, 3);
      if (!ok.length) return { status: 'no-match', offers: [], note: freeSearch ? `در ترب نتیجه‌ای برای «${query}» پیدا نشد` : 'محصول مطابقی در ترب با اطمینان کافی پیدا نشد (' + tried.length + ' جست‌وجو)', nearMiss: freeSearch ? [] : misses, rejected: rejected.size, tried, candidates: [], query: tried[0] || '' };
      if (freeSearch) {
        // Look up one product's sellers. Try a second relevant product only
        // when the first has no usable sellers or its lookup fails.
        const selected = ok.slice(0, TOROB_FREE_SEARCH_PRODUCT_LIMIT);
        let lastError = null, lookedUp = 0;
        for (const candidate of selected) {
          if (lookedUp) await pace();
          lookedUp++;
          onProgress?.('بررسی فروشندگان ترب · ' + U.toFa(lookedUp) + ' از ' + U.toFa(selected.length));
          try {
            const offers = (await torob.sellers(prod, candidate.r, candidate.ev, candidate.searchId, { freeSearch: true }))
              .sort((a, b) => a.price - b.price).slice(0, TOROB_OFFER_LIMIT);
            if (offers.length) {
              onProgress?.('فروشندگان ترب', offers);
              return { status: 'ok', offers, note: torob.candidateTitle(candidate.r), nearMiss: [], rejected: rejected.size,
                tried, candidates: [], chosenKey: candidate.r.random_key, query: candidate.q, productUrl: torob.productUrl(candidate.r, query) };
            }
          } catch (reason) {
            lastError = reason;
            if (reason.status === 490 || reason.torobCooldown) {
              await saveTorobCooldown(Date.now() + Math.max(TOROB_HTTP_490_COOLDOWN_MS, reason.retryAfterMs || 0));
              break;
            }
            Log.warn('torob', 'دریافت فهرست فروشندگان ناموفق بود: ' + reason.message);
          }
        }
        if (lastError) throw lastError;
        return { status: 'empty', offers: [], note: 'فروشنده‌ای برای نتیجهٔ منتخب پیدا نشد', nearMiss: [], rejected: rejected.size,
          tried, candidates: [], chosenKey: '', query, productUrl: torob.productUrl(selected[0].r, query) };
      }
      let pick = (pickKey && ok.find(x => x.r.random_key === pickKey)) || ok[0];
      const selectedGroup = productGroups.find(group => group.some(candidate => candidate.r.random_key === pick.r.random_key)) || [pick];
      const alternates = pickKey ? [] : selectedGroup.filter(candidate => candidate !== pick && candidate.feedback !== 'wrong');
      const strong = candidate => candidate.ev.level === 'high' && !candidate.ev.flags.includes('variant-unverified');
      let offers = [], sellerError = null, attempts = 0, current = pick;
      while (current && attempts < TOROB_PRODUCT_RECORD_LIMIT) {
        if (attempts) await pace();
        const label = 'بررسی فروشندگان ترب · ' + U.toFa(attempts + 1) + ' از ' + U.toFa(TOROB_PRODUCT_RECORD_LIMIT);
        onProgress?.(label);
        attempts++;
        try {
          const value = await torob.sellers(prod, current.r, current.ev, current.searchId);
          if (value.length) {
            if (!offers.length || strong(current)) { offers = [...value].sort((a, b) => a.price - b.price).slice(0, TOROB_OFFER_LIMIT); pick = current; }
            onProgress?.(label, offers);
            if (strong(current) || !alternates.some(strong)) break;
          }
        } catch (reason) {
          sellerError = reason;
          if (reason.status === 490 || reason.torobCooldown) {
            await saveTorobCooldown(Date.now() + Math.max(TOROB_HTTP_490_COOLDOWN_MS, reason.retryAfterMs || 0));
            break;
          }
        }
        if (attempts >= TOROB_PRODUCT_RECORD_LIMIT) break;
        // A second record is useful only for an empty/failed result or when
        // it has stronger identity evidence. Never combine different variants.
        current = offers.length ? alternates.find(strong) : alternates[0];
        if (!current && !offers.length && !pickKey) {
          // The first strong search may have stopped the search ladder early.
          // Try remaining phrases only to find the same product's fallback.
          for (let index = responses.length; index < qs.length && !current; index++) {
            await pace();
            const q = qs[index];
            onProgress?.('جست‌وجوی ترب · عبارت ' + U.toFa(index + 1) + ' از ' + U.toFa(qs.length));
            tried.push(q);
            try {
              const res = await torob.search(q);
              current = res.results.filter(row => row?.random_key && row.random_key !== pick.r.random_key && row.name1 &&
                !row.is_adv && Number(row.price) > 0 && torob.sameCandidateProduct(pick.r, row) && savedVerdict(row) !== 'wrong')
                .map(row => ({ r: row, ev: torob.evalCand(prod, row), searchId: res.searchId, q, feedback: savedVerdict(row) }))
                .filter(candidate => candidate.ev.ok && candidate.ev.level !== 'low')
                .sort(compareCandidates)[0];
              if (current) { ok.push(current); alternates.push(current); }
            } catch (reason) {
              if (reason.status === 490 || reason.torobCooldown) {
                sellerError = reason;
                await saveTorobCooldown(Date.now() + Math.max(TOROB_HTTP_490_COOLDOWN_MS, reason.retryAfterMs || 0));
                break;
              }
            }
          }
        }
      }
      if (!offers.length && sellerError) throw sellerError;
      const base = pick.r, baseTitle = torob.candidateTitle(base);
      Log.info('torob', `محصول انتخاب‌شده: ${baseTitle} [${pick.ev.level} ${pick.ev.score}]`);
      const candidates = ok.slice(0, 6).map(x => ({ key: x.r.random_key, title: torob.candidateTitle(x.r), price: Number(x.r.price), level: x.ev.level }));
      return { status: offers.length ? 'ok' : 'empty', offers, note: baseTitle, nearMiss: misses, rejected: rejected.size, tried, candidates, chosenKey: base.random_key, query: pick.q, productUrl: torob.productUrl(base, pick.q) };
    }
  };

  // Search the same product at each marketplace, but only accept explicit model/brand matches.
  // These public search endpoints are not contractual APIs and can change without notice.
  const EMALLS_REF = 'https://emalls.ir/';
  const BASALAM_API = 'https://services.basalam.com/web/v1/search/product/search';
  const SNAPP_API = 'https://apix.snappshop.ir/';
  const DIGIKALA_SHOP_API = 'https://api.digikala.com/discovery/api/v2/search';
  const TAPSI_SEARCH_API = 'https://qcommercegw.tapsi.shop/View/v3/SearchView';
  const SNAPP_CITIES = {
    tehran: { label: 'تهران', lat: 35.6892, lng: 51.3890 },
    mashhad: { label: 'مشهد', lat: 36.2972, lng: 59.6067 },
    isfahan: { label: 'اصفهان', lat: 32.6546, lng: 51.6680 },
    shiraz: { label: 'شیراز', lat: 29.5918, lng: 52.5837 },
    tabriz: { label: 'تبریز', lat: 38.0800, lng: 46.2919 },
    karaj: { label: 'کرج', lat: 35.8400, lng: 50.9391 },
    qom: { label: 'قم', lat: 34.6416, lng: 50.8746 },
    ahvaz: { label: 'اهواز', lat: 31.3183, lng: 48.6706 },
    kermanshah: { label: 'کرمانشاه', lat: 34.3142, lng: 47.0650 },
    urmia: { label: 'ارومیه', lat: 37.5527, lng: 45.0759 },
    rasht: { label: 'رشت', lat: 37.2808, lng: 49.5832 },
    yazd: { label: 'یزد', lat: 31.8974, lng: 54.3569 },
    kerman: { label: 'کرمان', lat: 30.2839, lng: 57.0834 },
    sari: { label: 'ساری', lat: 36.5633, lng: 53.0601 },
    arak: { label: 'اراک', lat: 34.0917, lng: 49.6892 },
    zahedan: { label: 'زاهدان', lat: 29.4963, lng: 60.8629 },
    bandarAbbas: { label: 'بندرعباس', lat: 27.1865, lng: 56.2808 },
    sanandaj: { label: 'سنندج', lat: 35.3114, lng: 46.9960 },
    zanjan: { label: 'زنجان', lat: 36.6736, lng: 48.4787 }
  };
  const searchTerms = (prod, override) => {
    if (override) return manualTerms(override);
    const codes = [...new Set(torob.titles(prod).flatMap(Match.modelCodes))];
    // A model-only query such as "B60" pollutes marketplace results. Prefer the focused
    // brand/type + model query, then the complete product title as a second pass.
    return torob.queries(prod).filter(q => U.tokens(q).some(token => !codes.includes(token))).slice(0, 2);
  };
  const parsePrice = value => {
    const price = Number(U.digits(String(value ?? '')).replace(/\D/g, ''));
    return Number.isFinite(price) && price > 0 ? price : 0;
  };
  function marketAvailabilityStatus(row) {
    const status = [row?.status?.title, row?.status, row?.availability, row?.availability_status, row?.stock_status]
      .filter(value => typeof value === 'string').join(' ').trim();
    const signals = [row?.isSaleable, row?.IsSaleable, row?.canAddToCart, row?.isAvailable, row?.IsAvailable,
      row?.availability, row?.in_stock, row?.inStock, row?.available];
    const inventory = [row?.inventory, row?.inventoryCount, row?.stock_count]
      .map(value => value == null || value === '' ? null : Number(value)).find(Number.isFinite);
    const unavailableText = /ناموجود|اتمام موجودی|out[\s_-]*of[\s_-]*stock|sold[\s_-]*out|unavailable|not\s+available|not\s+in\s+stock/i;
    if (signals.some(value => value === false || value === 0 || /^(?:false|no|0)$/i.test(String(value ?? '').trim())) ||
        (inventory !== undefined && inventory <= 0) || unavailableText.test(status)) return 'unavailable';
    if (signals.some(value => value === true || value === 1 || /^(?:true|yes|1)$/i.test(String(value ?? '').trim())) ||
        /موجود|در\s*دسترس|in[\s_-]*stock|available/i.test(status)) return 'available';
    return 'unknown';
  }
  const parseKnownToman = value => {
    if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
    if (typeof value !== 'string' || !/^[\d۰-۹٠-٩][\d۰-۹٠-٩٬,،. ]*$/.test(value.trim())) return null;
    const amount = Number(U.digits(value).replace(/\D/g, ''));
    return Number.isFinite(amount) ? amount : null;
  };
  const detailStrings = (...values) => [...new Set(values.filter(value => typeof value === 'string').map(value => value.trim()).filter(Boolean))];
  function marketOfferDetails(row, overrides = {}) {
    const shipping = row?.shipping || row?.delivery || {}, warranty = row?.warranty || row?.guarantee || {};
    let shippingCost = [row?.shipping_cost_toman, row?.delivery_cost_toman, row?.shippingCostToman, row?.deliveryCostToman,
      shipping.cost_toman, shipping.shipping_cost_toman, deliveryCostToman(row?.delivery)].map(parseKnownToman).find(value => value !== null) ?? null;
    const freeShipping = row?.free_shipping === true || shipping.is_free === true || row?.delivery?.is_free === true;
    if (shippingCost === null && freeShipping) shippingCost = 0;
    return {
      shippingCost: overrides.shippingCost ?? shippingCost,
      shippingInfo: detailStrings(row?.shipping_info, row?.delivery_info, shipping.description, shipping.method, row?.delivery?.description, ...(overrides.shippingInfo || []), ...(freeShipping ? ['ارسال رایگان'] : [])),
      warrantyInfo: detailStrings(row?.warranty_info, row?.warranty_title, warranty.title, warranty.title_fa, warranty.description, ...(overrides.warrantyInfo || [])),
      stockInfo: detailStrings(...(row?.availability === true || row?.is_available === true || row?.in_stock === true ? ['موجود'] : []), ...(overrides.stockInfo || [])),
      availabilityStatus: overrides.availabilityStatus || marketAvailabilityStatus(row),
      cityInfo: detailStrings(row?.city_name, row?.cityName, row?.city?.name, row?.city?.label, ...(overrides.cityInfo || []))
    };
  }
  function deliveryCostToman(delivery) {
    if (!delivery || typeof delivery !== 'object') return null;
    return delivery.cost_toman ?? delivery.delivery_cost_toman ?? null;
  }
  function safeMarketplaceUrl(raw, allowedHosts = []) {
    try {
      const url = new URL(String(raw || ''));
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      return url.protocol === 'https:' && allowedHosts.includes(host) ? url.href : '';
    } catch { return ''; }
  }
  function strictMatch(prod, title, variantEvidence = '') {
    const titles = [...new Set([prod.title, ...(prod.altTitles || [])].filter(Boolean))];
    const aliases = [...new Set([
      ...(Array.isArray(prod.brandAliases) ? prod.brandAliases : [prod.brandAliases]),
      prod.brand, prod.brandEn, ...titles.flatMap(Match.brandFamilies)
    ].filter(Boolean))];
    const variantTitle = prod.variantTitle || prod.color || '';
    const variantCheck = Match.variantCompatibility(variantTitle, [title, variantEvidence].filter(Boolean).join(' '));
    if (variantCheck.status === 'mismatch') return { ok: false, score: 0, level: 'low', reasons: ['رنگ نتیجه با رنگ انتخاب‌شدهٔ صفحه متفاوت است'], flags: ['variant-mismatch'] };
    const options = { strict: true, brandAliases: aliases, variantTitle };
    const matches = titles.map(source => Match.evaluate(source, title, options));
    const hardConflicts = ['model-mismatch', 'spec-mismatch', 'spec-unverified', 'brand-mismatch', 'category-mismatch', 'category-unverified', 'package-mismatch', 'package-unverified', 'variant-mismatch'];
    if (matches[0]?.flags.some(flag => hardConflicts.includes(flag))) return matches[0];
    return matches.sort((a, b) => Number(b.ok) - Number(a.ok) || b.score - a.score)[0] || Match.evaluate(prod.title || '', title, options);
  }
  function freeSearchMatch(query, title) {
    const queryTokens = Match.searchTokens(query), titleTokens = Match.searchTokens(title);
    if (!queryTokens.length || !titleTokens.length) return { ok: false, score: 0, level: 'low', flags: [], reasons: [] };
    const identity = Match.identityConflict(query, title, { strict: false });
    if (identity) return identity;
    const queryCodes = Match.modelCodes(query), titleCodes = Match.modelCodes(title);
    const codeCompatible = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.endsWith(b) || b.endsWith(a)));
    if (queryCodes.length && !queryCodes.every(a => titleCodes.some(b => codeCompatible(a, b)))) {
      return { ok: false, score: 0, level: 'low', flags: ['model-mismatch'], reasons: ['کد مدل با عبارت جست‌وجو متفاوت است'] };
    }
    const queryBrands = Match.brandFamilies(query), titleBrands = Match.brandFamilies(title);
    if (queryBrands.length && !queryBrands.some(brand => titleBrands.includes(brand))) {
      return { ok: false, score: 0, level: 'low', flags: ['brand-mismatch'], reasons: ['برند با عبارت جست‌وجو متفاوت است'] };
    }
    const queryTypes = Match.productTypes(query), titleTypes = Match.productTypes(title);
    if (queryTypes.length && titleTypes.length && !queryTypes.some(type => titleTypes.includes(type))) {
      return { ok: false, score: 0, level: 'low', flags: ['category-mismatch'], reasons: ['نوع کالا با عبارت جست‌وجو متفاوت است'] };
    }
    const querySpecs = Match.specs(query), titleSpecs = Match.specs(title);
    if (['storage', 'ram', 'network'].some(unit => querySpecs[unit] && !titleSpecs[unit]))
      return { ok: false, score: 0, level: 'low', flags: ['spec-unverified'], reasons: ['مشخصهٔ درخواستی در عنوان نتیجه مشخص نیست'] };
    for (const unit of Object.keys(querySpecs)) if (titleSpecs[unit] && ![...querySpecs[unit]].some(value => titleSpecs[unit].has(value))) {
      return { ok: false, score: 0, level: 'low', flags: ['spec-mismatch'], reasons: ['مشخصه با عبارت جست‌وجو متفاوت است'] };
    }
    const hasToken = queryToken => titleTokens.some(titleToken => titleToken === queryToken ||
      (Math.min(queryToken.length, titleToken.length) >= 4 && (queryToken.startsWith(titleToken) || titleToken.startsWith(queryToken))));
    const matched = queryTokens.filter(hasToken).length;
    const required = queryTokens.length <= 2 ? queryTokens.length : Math.max(2, Math.ceil(queryTokens.length * 0.7));
    const score = matched / queryTokens.length;
    return { ok: matched >= required, score, level: matched >= required ? 'high' : 'low', flags: [], reasons: [] };
  }
  function marketMatchReason(prod, title, variantEvidence = '') {
    const ev = strictMatch(prod, title, variantEvidence);
    return ev.reasons[0] || (ev.ok ? 'شباهت عنوان برای نمایش قیمت کافی نیست' : 'تطبیق دقیق مدل یا برند تأیید نشد');
  }
  function mapMarketOffer(prod, row, { sourceId, candidateId, title, price, seller, sellerUrl, allowedHosts, priceFactor = 1, dataSource, exclude, freeSearch = false, query = '', dedupeSellerKey = '', detailRow = row, offerDetails = {}, variantEvidence = '' } = {}) {
    const name = String(title || '').trim(), url = safeMarketplaceUrl(sellerUrl, allowedHosts);
    if (!name || !url || (exclude && exclude(row, url))) return null;
    if (marketAvailabilityStatus(detailRow) === 'unavailable' || offerDetails.availabilityStatus === 'unavailable') return null;
    const amount = parsePrice(price) * priceFactor;
    const ev = freeSearch ? freeSearchMatch(query, name) : strictMatch(prod, name, variantEvidence);
    if (!(amount > 0) || !ev.ok || (!freeSearch && ev.score < 0.65)) return null;
    const storeName = String(seller || '').trim();
    const sellerKey = dedupeSellerKey || Extract.matchKnownSite(url) || Extract.matchKnownSite(storeName);
    const stableCandidateId = String(candidateId || row?.candidateId || row?.product_id || row?.productId || row?.id || row?.hsin || row?.sku || '').trim();
    return Model.offer({ sourceId, candidateId: stableCandidateId, productId: prod.id, seller: storeName || sourceId, sellerKey: sellerKey || '', sellerUrl: url, price: amount,
      ts: Date.now(), dataSource, matchConfidence: freeSearch ? null : ev.score, matchLevel: freeSearch ? '' : ev.level, matchTitle: name, flags: freeSearch ? [] : ev.flags,
      ...marketOfferDetails(detailRow, offerDetails) });
  }
  function marketResult(offers, tried, rejected, nearMiss = [], note = '', error = '') {
    const unique = new Map();
    for (const offer of offers) {
      const key = `${offer.sellerKey || offer.seller}|${offer.price}|${offer.sellerUrl}`;
      if (!unique.has(key)) unique.set(key, offer);
    }
    const list = [...unique.values()];
    return { status: list.length ? 'ok' : (error ? 'error' : 'no-match'), offers: list, note: note || (list.length ? `${list.length} نتیجهٔ همسان` : 'نتیجهٔ همسان با برند و کد مدل پیدا نشد'), error, tried, rejected, nearMiss: nearMiss.slice(0, 3) };
  }
  function emallsText(element) {
    return String(element?.innerText || element?.textContent || '')
      .replace(/[\u200c\u200e\u200f]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function emallsPrices(text) {
    const normalized = U.digits(String(text || ''));
    return [...normalized.matchAll(/(?:\d{1,3}(?:[,\u066c\u060c. ]\d{3})+|\d{5,})/g)]
      .map(match => ({ value: parsePrice(match[0]), index: match.index, text: match[0] }))
      .filter(match => match.value > 0);
  }
  function parseEmallsSearchPage(html) {
    if (typeof readEmallsCards === 'function') return readNativeEmallsPage(html);
    if (typeof DOMParser !== 'function') throw new Error('DOMParser برای خواندن نتایج ایمالز در دسترس نیست');
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const root = doc.getElementById('mainlist');
    if (!root) throw new Error('ساختار صفحهٔ جست‌وجوی عمومی ایمالز شناخته نشد');
    const rows = [], seen = new Set();
    const cards = root.querySelectorAll('.item.product-block');
    for (const card of cards) {
      const name = emallsText(card.querySelector('.prd-name, h2')) || emallsText(card.querySelector('img[alt]'));
      const priceText = emallsText(card.querySelector('.prd-price, .price-box'));
      const prices = emallsPrices(priceText);
      const shop = card.querySelector('.btn-buyshop');
      const seller = emallsText(shop).replace(/^خرید\s*از\s*/u, '').trim();
      if (!name || prices.length !== 1 || !seller) continue;

      // Emalls stores its signed click-through URL reversed in a data attribute on the offer card.
      // Read the URL it supplied verbatim; never manufacture its nonce/signature.
      const encodedLink = shop.getAttribute('data-esrever') || card.querySelector('[data-esrever]')?.getAttribute('data-esrever');
      const buyLink = reverseEmallsLink(encodedLink);
      if (!buyLink) continue;
      const identity = U.normalize(name) + '|' + U.normalize(seller) + '|' + prices[0].value;
      if (seen.has(identity)) continue;
      seen.add(identity);
      rows.push({ title: name, price: prices[0].value, buyTitle: seller, buyLink });
    }
    return { rows, productCount: cards.length };
  }
  function readNativeEmallsPage(html) {
    const cards = JSON.parse(readEmallsCards(String(html || '')));
    if (!cards) throw new Error('ساختار صفحهٔ جست‌وجوی عمومی ایمالز شناخته نشد');
    const seen = new Set(), rows = [];
    for (const card of cards) {
      const title = emallsText({ textContent: card.name });
      const prices = emallsPrices(card.price);
      const buyTitle = emallsText({ textContent: card.seller }).replace(/^خرید\s*از\s*/u, '').trim();
      const buyLink = reverseEmallsLink(card.link);
      if (!title || prices.length !== 1 || !buyTitle || !buyLink) continue;
      const key = U.normalize(title) + '|' + U.normalize(buyTitle) + '|' + prices[0].value;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ title, price: prices[0].value, buyTitle, buyLink });
    }
    return { rows, productCount: cards.length };
  }
  function reverseEmallsLink(value) {
    try {
      const url = new URL(String(value || '').split('').reverse().join(''));
      return url.protocol === 'https:' && url.hostname === 'click.emalls.ir' ? url.href : '';
    } catch { return ''; }
  }
  function emallsErrorText(error) {
    const message = String(error?.message || error || '');
    return /timeout|aborted|aborterror|signal is aborted/i.test(message)
      ? 'مهلت پاسخ ایمالز به پایان رسید' : message;
  }
  function excludedBasalamProduct(row, url) {
    const id = String(row?.id || '');
    return id === '25406964' || isExcludedTorobSellerPage(url);
  }
  function parseBasalamProductPage(html) {
    const script = String(html || '').match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!script) return null;
    let payload;
    try { payload = JSON.parse(script[1]); } catch { return null; }
    const product = payload?.props?.pageProps?.product;
    if (!product || product.id == null) return null;
    const rawVariants = Array.isArray(product.variants) ? product.variants
      : product.variants && typeof product.variants === 'object' ? [product.variants] : [];
    const variants = rawVariants.map(variant => {
      const properties = (Array.isArray(variant?.properties) ? variant.properties : []).map(item => {
        const key = String(item?.property?.title || item?.key || item?.title || '').trim();
        const value = String(item?.value?.title || item?.value?.value || item?.value?.label || item?.value || '').trim();
        return { key, value };
      }).filter(item => item.value);
      const colors = properties.filter(item => /^(?:رنگ|color|colour)$/i.test(U.normalize(item.key))).map(item => item.value);
      const stock = variant?.stock == null || variant.stock === '' ? null : Number(variant.stock);
      return {
        id: String(variant?.id || ''),
        title: properties.map(item => [item.key, item.value].filter(Boolean).join(' ')).join(' '),
        color: colors.join(' '),
        price: parsePrice(variant?.price),
        stock: Number.isFinite(stock) ? stock : null
      };
    });
    const attributes = (Array.isArray(product.attributeGroups) ? product.attributeGroups : [])
      .flatMap(group => Array.isArray(group?.attributes) ? group.attributes : [])
      .map(item => [item?.title, item?.value, item?.unit].filter(Boolean).join(' '));
    for (const item of Array.isArray(product.attributes) ? product.attributes : [])
      attributes.push([item?.key, item?.value].filter(Boolean).join(' '));
    const availabilityStatus = marketAvailabilityStatus(product);
    const saleable = availabilityStatus === 'available' ? true : availabilityStatus === 'unavailable' ? false : null;
    return {
      id: String(product.id), title: String(product.title || ''), description: String(product.description || ''),
      detailText: [product.title, product.description, product.summary, ...attributes].filter(Boolean).join(' '),
      saleable, availabilityStatus, pagePrice: parsePrice(product.price || product.primaryPrice),
      variants, hasVariants: product.hasSelectableVariation === true || variants.length > 1
    };
  }
  function basalamDescriptionModelConflict(product, description) {
    const sourceCodes = Match.modelCodes(product?.title || '');
    if (!sourceCodes.length) return false;
    const intro = String(description || '').split(/[\r\n.!؟]/u, 1)[0];
    const model = /(?:مدل|model)\s*[:#-]?\s*([a-z0-9][a-z0-9./_-]{1,})/i.exec(intro);
    const detailCodes = model ? Match.modelCodes(model[1]) : [];
    return detailCodes.length > 0 && Match.modelCodeMatch(sourceCodes.join(' '), detailCodes.join(' ')).missing.length > 0;
  }
  const emalls = {
    id: 'emalls', label: 'ایمالز', icon: 'emalls', kind: 'offers', implemented: true, hosts: ['emalls.ir'],
    note: 'جست‌وجوی زندهٔ ایمالز؛ تطبیق برند و مدل پیش از نمایش قیمت',
    async search(q) {
      const body = new URLSearchParams({ findstr: q, entekhab: 'listitemv2', pagenum: '1' });
      let apiError = '';
      try {
        const result = await Net.json('https://emalls.ir/swservice/site_search', { method: 'POST', body: body.toString(), referer: EMALLS_REF, timeout: 10000, anonymous: true,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' } });
        const legacyRows = Array.isArray(result?.lstsearchresualt) ? result.lstsearchresualt : [];
        const rows = legacyRows.map(row => ({ ...row, buyTitle: String(row?.buyTitle || '').replace(/^خرید[\s\u200c]*از\s*/u, '').trim(), buyLink: reverseEmallsLink(row?.buyLink), dataSource: 'emalls:site_search/listitemv2' }))
          .filter(row => row.title && parsePrice(row.price) && row.buyTitle && row.buyLink);
        if (rows.length) return { rows, productCount: legacyRows.length };
        Log.info('emalls', 'جست‌وجوی مستقیم نتیجهٔ قابل‌استفاده نداشت؛ بررسی صفحهٔ عمومی');
      } catch (error) {
        apiError = emallsErrorText(error);
        Log.warn('emalls', `جست‌وجوی مستقیم ناموفق بود: ${apiError}؛ بررسی صفحهٔ عمومی`);
      }
      if (typeof DOMParser !== 'function' && typeof readEmallsCards !== 'function') {
        if (apiError) throw new Error(apiError);
        return { rows: [], productCount: 0 };
      }
      try {
        const url = 'https://emalls.ir/' + encodeURIComponent('لیست-قیمت~skey~') + encodeURIComponent(q);
        const html = await Net.request(url, { accept: 'text/html,application/xhtml+xml', referer: EMALLS_REF, timeout: 12000, anonymous: true });
        const result = parseEmallsSearchPage(html);
        if (result.productCount > 0 || !apiError) return result;
        throw new Error('صفحهٔ عمومی هم پیشنهاد قابل‌استفاده نداشت');
      } catch (error) {
        const pageError = emallsErrorText(error);
        throw new Error(apiError ? `جست‌وجوی API: ${apiError}؛ صفحهٔ عمومی: ${pageError}` : pageError);
      }
    },
    async fetch(prod, { query, freeSearch = false } = {}) {
      const tried = [], offers = [], nearMiss = [], failures = []; let rejected = 0;
      for (const q of searchTerms(prod, query)) {
        tried.push(q);
        let result;
        try { result = await emalls.search(q); }
        catch (e) {
          const error = emallsErrorText(e);
          failures.push(error);
          Log.warn('emalls', `عبارت «${q}» ناموفق بود: ${error}`);
          if (/مهلت پاسخ ایمالز|timeout|aborted/i.test(error)) break;
          continue;
        }
        const rows = Array.isArray(result?.rows) ? result.rows : [];
        Log.info('emalls', U.toFa(result?.productCount || rows.length) + ' کارت قیمت در صفحهٔ عمومی؛ ' + U.toFa(rows.length) + ' پیشنهاد دارای فروشگاه و قیمت');
        for (const row of rows) {
          const name = row?.title || '', link = row?.buyLink;
          const seller = String(row?.buyTitle || '').trim();
          const offer = mapMarketOffer(prod, row, { sourceId: 'emalls', title: name, price: row?.price, seller, sellerUrl: link, allowedHosts: ['emalls.ir', 'click.emalls.ir'], dataSource: row?.dataSource || 'emalls:public-search-page', dedupeSellerKey: Extract.matchKnownSite(seller) || 'emalls:' + U.normalize(seller), exclude: item => item?.agahi || item?.used === true, freeSearch, query });
          if (offer) offers.push(offer); else { rejected++; if (!freeSearch && name && nearMiss.length < 3) nearMiss.push({ title: name, reason: marketMatchReason(prod, name) }); }
        }
        if (offers.length) break;
      }
      const error = tried.length && failures.length === tried.length ? failures.join('؛ ') : '';
      const note = failures.length
        ? (error ? `تمام جست‌وجوهای ایمالز ناموفق بود: ${error}` : `یک یا چند عبارت ایمالز پاسخ نداد؛ ${offers.length ? `${offers.length} نتیجه از پاسخ‌های موفق` : 'در پاسخ‌های موفق نتیجهٔ همسانی پیدا نشد'}`)
        : '';
      return marketResult(offers, tried, rejected, freeSearch ? [] : nearMiss, note, error);
    }
  };
  const basalam = {
    id: 'basalam', label: 'باسلام', icon: 'basalam', kind: 'offers', implemented: true, hosts: ['services.basalam.com'],
    note: 'جست‌وجوی زندهٔ باسلام؛ مبلغ ریالی به تومان تبدیل می‌شود',
    async search(q) {
      const url = new URL(BASALAM_API); url.search = new URLSearchParams({ q, sort: 'rank', from: '0', size: '30' }).toString();
      return Net.json(url.href, { referer: 'https://basalam.com/', timeout: 18000, anonymous: true });
    },
    parseProductPage: parseBasalamProductPage,
    async productDetails(row) {
      const slug = String(row?.vendor?.identifier || '').trim(), id = String(row?.id || '').trim();
      if (!slug || !id) throw new Error('شناسهٔ کالا یا غرفهٔ باسلام در نتیجه نیست');
      const url = 'https://basalam.com/' + encodeURIComponent(slug) + '/product/' + encodeURIComponent(id);
      const html = await Net.request(url, { accept: 'text/html,application/xhtml+xml', referer: 'https://basalam.com/', timeout: 12000, anonymous: true });
      const details = parseBasalamProductPage(html);
      if (!details || details.id !== id) throw new Error('مشخصات عمومی محصول باسلام خوانده نشد');
      return details;
    },
    async fetch(prod, { query, freeSearch = false } = {}) {
      const tried = [], offers = [], nearMiss = [], detailQueue = [], queuedIds = new Set(); let rejected = 0;
      const rejectCandidate = (title, reason) => {
        rejected++;
        if (!freeSearch && title && nearMiss.length < 3) nearMiss.push({ title, reason });
      };
      for (const q of searchTerms(prod, query)) {
        tried.push(q);
        const result = await basalam.search(q), rows = Array.isArray(result?.products) ? result.products : [];
        for (const row of rows) {
          const slug = String(row?.vendor?.identifier || '').trim(), id = String(row?.id || '').trim();
          const url = slug && id ? `https://basalam.com/${encodeURIComponent(slug)}/product/${encodeURIComponent(id)}` : '';
          const availabilityStatus = marketAvailabilityStatus(row);
          if (availabilityStatus === 'unavailable') { rejectCandidate(row?.name, 'محصول در باسلام ناموجود است'); continue; }
          const offer = mapMarketOffer(prod, row, { sourceId: 'basalam', title: row?.name, price: row?.price, priceFactor: 0.1,
            seller: row?.vendor?.name, sellerUrl: url, allowedHosts: ['basalam.com'], dataSource: 'basalam:guest-product-search', exclude: excludedBasalamProduct, freeSearch, query,
            offerDetails: { availabilityStatus, stockInfo: availabilityStatus === 'available' ? ['موجود'] : [] } });
          if (!offer) { rejectCandidate(row?.name, marketMatchReason(prod, row?.name || '')); continue; }
          const sourceSpecs = Match.specs(prod.title || ''), titleSpecs = Match.specs(row?.name || '');
          const selectedVariant = prod.variantTitle || prod.color || '';
          const selectedColors = Match.colors(selectedVariant);
          const titleVariantStatus = Match.variantCompatibility(selectedVariant, row?.name || '').status;
          const needsDetails = availabilityStatus !== 'available' || Object.keys(sourceSpecs).some(unit => !titleSpecs[unit]) ||
            (selectedColors.length > 0 && titleVariantStatus === 'unknown');
          if (!freeSearch && needsDetails) {
            const key = id || url || String(row?.name || '');
            if (!queuedIds.has(key)) { queuedIds.add(key); detailQueue.push({ row, offer }); }
            continue;
          }
          offers.push(offer);
        }
      }
      const maxDetailChecks = 3;
      for (const candidate of detailQueue.slice(maxDetailChecks)) rejectCandidate(candidate.offer.matchTitle, 'برای جلوگیری از درخواست زیاد، جزئیات این مورد بررسی نشد');
      const verified = await Promise.all(detailQueue.slice(0, maxDetailChecks).map(async candidate => {
        const title = candidate.offer.matchTitle;
        let details;
        try { details = await basalam.productDetails(candidate.row); }
        catch (error) { return { candidate, reason: 'جزئیات محصول دریافت نشد: ' + String(error?.message || error) }; }
        if (details.saleable !== true) return { candidate, reason: 'محصول در صفحهٔ باسلام ناموجود است یا وضعیت فروش روشن نیست' };
        const sourceVariant = prod.variantTitle || prod.color || '';
        const sourceColors = Match.colors(sourceVariant);
        let selectedVariant = null;
        if (sourceColors.length) {
          let colorVariants = details.variants.filter(variant => variant.color && Match.colors(variant.color).length);
          if (!colorVariants.length && Match.colors(details.title).length) {
            colorVariants = [{ id: '', title: '', color: details.title, price: details.pagePrice, stock: null }];
          }
          if (!colorVariants.length) return { candidate, reason: 'رنگ واریانت فروشنده در جزئیات باسلام مشخص نیست' };
          const matchingVariants = colorVariants.filter(variant => Match.variantCompatibility(sourceVariant, variant.color).status === 'matched');
          if (!matchingVariants.length) {
            const found = [...new Set(colorVariants.flatMap(variant => Match.colors(variant.color)))].join('، ');
            return { candidate, reason: `رنگ واریانت باسلام (${found || 'نامشخص'}) با رنگ انتخاب‌شدهٔ صفحه متفاوت است` };
          }
          const availableVariants = matchingVariants.filter(variant => variant.stock == null || variant.stock > 0);
          if (!availableVariants.length) return { candidate, reason: 'واریانت هم‌رنگ در باسلام ناموجود است' };
          selectedVariant = availableVariants.find(variant => variant.price > 0);
          if (!selectedVariant && availableVariants.length === 1 && details.variants.length === 1) {
            selectedVariant = { ...availableVariants[0], price: details.pagePrice };
          }
          if (!selectedVariant?.price) return { candidate, reason: 'قیمت واریانت هم‌رنگ در باسلام تأیید نشد' };
        } else if (details.hasVariants) return { candidate, reason: 'گونهٔ انتخاب‌شدهٔ محصول باسلام مشخص نیست' };
        const matchTitle = [details.title, selectedVariant?.title].filter(Boolean).join(' ');
        const detailTitleMatch = strictMatch(prod, matchTitle);
        if (!detailTitleMatch.ok) return { candidate, reason: detailTitleMatch.reasons[0] || 'عنوان صفحهٔ جزئیات باسلام با محصول تطبیق ندارد' };
        if (basalamDescriptionModelConflict(prod, details.description)) return { candidate, reason: 'کد مدل در توضیحات باسلام با محصول صفحه متفاوت است' };
        const specCheck = Match.specCompatibility(prod.title || '', [details.detailText, selectedVariant?.title].filter(Boolean).join(' '));
        if (specCheck.missing.length) return { candidate, reason: 'مشخصهٔ صریح محصول در جزئیات باسلام پیدا نشد' };
        if (!specCheck.ok) return { candidate, reason: 'مشخصهٔ محصول در جزئیات باسلام متفاوت است' };
        return { candidate, offer: Model.offer({ ...candidate.offer, price: selectedVariant ? selectedVariant.price * 0.1 : candidate.offer.price,
          matchTitle, matchConfidence: detailTitleMatch.score, matchLevel: detailTitleMatch.level,
          flags: detailTitleMatch.flags, dataSource: 'basalam:guest-product-search+product-page', availabilityStatus: 'available', stockInfo: ['موجود'] }) };
      }));
      for (const result of verified) {
        if (result.offer) offers.push(result.offer);
        else rejectCandidate(result.candidate.offer.matchTitle, result.reason);
      }
      return marketResult(offers, tried, rejected, freeSearch ? [] : nearMiss, freeSearch && !offers.length ? `در باسلام نتیجه‌ای برای «${query}» پیدا نشد` : '');
    }
  };
  const snappshop = {
    id: 'snappshop', label: 'اسنپ‌شاپ', icon: 'snappshop', kind: 'offers', implemented: true, hosts: ['apix.snappshop.ir'], cities: SNAPP_CITIES,
    note: 'جست‌وجوی زندهٔ قیمت در اسنپ‌شاپ',
    async fetch(prod, { query, cityId, freeSearch = false } = {}) {
      const savedCity = typeof Store !== 'undefined' ? Store.get()?.settings?.snappCity : '';
      const city = SNAPP_CITIES[cityId || savedCity] || SNAPP_CITIES.tehran;
      const coordinates = `lat=${encodeURIComponent(city.lat)}&lng=${encodeURIComponent(city.lng)}`;
      const tokenData = await Net.json(`${SNAPP_API}guest/v2/token?${coordinates}`, { timeout: 15000, anonymous: true });
      const token = tokenData?.data?.token || tokenData?.token;
      if (!token) throw new Error('توکن مهمان اسنپ‌شاپ در پاسخ پیدا نشد');
      const tried = [], offers = [], nearMiss = []; let rejected = 0, loggedOffers = 0;
      for (const q of searchTerms(prod, query)) {
        tried.push(q);
        const result = await Net.json(`${SNAPP_API}search/v1?${coordinates}`, { method: 'POST', timeout: 18000, anonymous: true,
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ render: 4, query: q }) });
        const rows = (result?.data?.structure || []).flatMap(section => Array.isArray(section?.items) ? section.items : []);
        for (const row of rows) {
          const url = row?.href ? new URL(row.href, 'https://snappshop.ir/').href : '';
          const rawPrice = row?.price?.discounted_price || row?.price?.price;
          const offer = mapMarketOffer(prod, row, { sourceId: 'snappshop', title: row?.title, price: rawPrice,
            seller: 'اسنپ‌شاپ', sellerUrl: url, allowedHosts: ['snappshop.ir'], dataSource: 'snappshop:search/v1',
            exclude: item => item?.is_ads || item?.is_fake, freeSearch, query,
            offerDetails: { cityInfo: [city.label], stockInfo: row?.availability === true || row?.is_available === true ? ['موجود'] : [] } });
          if (offer) {
            offers.push(offer);
            if (loggedOffers < 5) {
              loggedOffers++;
              const score = offer.matchConfidence == null ? '' : ' · تطبیق ' + U.toFa(Math.round(offer.matchConfidence * 100)) + '٪';
              Log.info('snappshop', 'پیشنهاد پذیرفته شد: «' + offer.matchTitle + '»' + score);
            }
          }
          else { rejected++; if (!freeSearch && row?.title && nearMiss.length < 3) nearMiss.push({ title: row.title, reason: marketMatchReason(prod, row.title) }); }
        }
        if (freeSearch && offers.length) break;
      }
      if (rejected && nearMiss.length) Log.info('snappshop', U.toFa(rejected) + ' نتیجه رد شد؛ نمونه: «' + nearMiss[0].title + '» · ' + nearMiss[0].reason);
      return marketResult(offers, tried, rejected, freeSearch ? [] : nearMiss,
        freeSearch ? `قیمت‌های اسنپ‌شاپ · ${city.label}` : offers.length ? `قیمت اسنپ‌شاپ · ${city.label}` : `برای این شهر (${city.label}) نتیجهٔ همسان با برند و کد مدل پیدا نشد`);
    }
  };

  const digikalaShop = {
    id: 'digikala_shop', label: 'دیجی‌کالا‌شاپ', icon: 'digikalaShop', kind: 'offers', implemented: true, hosts: ['api.digikala.com', 'www.digikala.com'],
    note: 'جست‌وجوی مستقیم دیجی‌کالا و بررسی عنوان، مدل و قیمت هر پیشنهاد',
    parseSearch(json) {
      const widgets = json?.data?.widgets;
      if (!Array.isArray(widgets)) throw new Error('ساختار پاسخ جست‌وجوی دیجی‌کالا شناخته نشد');
      const listing = widgets.find(widget => widget?.type === 'vertical_product_listing');
      const items = listing?.data?.widgets;
      if (!Array.isArray(items)) throw new Error('فهرست کالا در پاسخ جست‌وجوی دیجی‌کالا پیدا نشد');
      return items.filter(widget => widget?.type === 'product').map(widget => widget.data).filter(Boolean);
    },
    async search(query) {
      const encoded = encodeURIComponent(query);
      return digikalaShop.parseSearch(await Net.json(`${DIGIKALA_SHOP_API}?q=${encoded}&page=1`, {
        referer: `https://www.digikala.com/search/?q=${encoded}`, timeout: 18000, anonymous: true,
        headers: { 'x-web-client': 'desktop', 'x-web-client-id': 'web' }
      }));
    },
    async fetch(prod, { query, freeSearch = false } = {}) {
      const tried = [], offers = [], nearMiss = []; let rejected = 0;
      const queries = searchTerms(prod, query).slice(0, 2);
      for (const q of queries) {
        tried.push(q);
        const rows = await digikalaShop.search(q);
        for (const product of rows) {
          const variant = product.default_variant || {};
          if (product.status !== 'marketable' || product.properties?.is_ad === true) continue;
          const title = String(product.title_fa || '').trim(), id = String(product.id || '').trim();
          const rawUri = String(product.url?.uri || '').trim();
          const link = rawUri.startsWith('/') ? `https://www.digikala.com${rawUri}` : rawUri;
          const price = variant.price?.selling_price;
          const detailsRow = { ...product, ...variant, warranty: variant.warranty };
          const offer = mapMarketOffer(prod, product, {
            sourceId: 'digikala_shop', title, price, priceFactor: 0.1,
            seller: variant.seller?.title || 'دیجی‌کالا', sellerUrl: link || (id ? `https://www.digikala.com/product/dkp-${encodeURIComponent(id)}/` : ''),
            allowedHosts: ['digikala.com'], dataSource: 'digikala:discovery/search', freeSearch, query: query || q, detailRow: detailsRow,
            offerDetails: { stockInfo: ['موجود'] }
          });
          if (offer) offers.push(offer);
          else { rejected++; if (!freeSearch && title && nearMiss.length < 3) nearMiss.push({ title, reason: marketMatchReason(prod, title) }); }
        }
        if (freeSearch && offers.length) break;
      }
      return marketResult(offers, tried, rejected, freeSearch ? [] : nearMiss,
        freeSearch && !offers.length ? `در دیجی‌کالا نتیجه‌ای برای «${query}» پیدا نشد` : 'قیمت مستقیم دیجی‌کالا');
    }
  };

  const tapsiShop = {
    id: 'tapsi_shop', label: 'تپسی‌شاپ', icon: 'tapsiShop', kind: 'offers', implemented: true, hosts: ['qcommercegw.tapsi.shop'],
    note: 'جست‌وجوی عمومی تپسی‌شاپ؛ هزینه و موجودی فقط در صورت اعلام منبع',
    async search(query) {
      const headers = { 'client-name': 'qcommerce.tapsi.shop', 'client-version': '1.17.2', 'Content-Type': 'application/json-patch+json' };
      const body = { pageSize: 72, pageNumber: 1, searchOption: 3, term: query, finalExpressDeterminations: [], acceptableConditionTypes: [], collectionId: null,
        storeId: null, attributeFilters: [], canDeliverInPerson: false, isPurchaseCouponOnly: false };
      const response = await Net.json(TAPSI_SEARCH_API, { method: 'POST', body: JSON.stringify(body), timeout: 18000, headers, anonymous: true });
      const items = response?.data?.searchResult?.items;
      if (!Array.isArray(items)) throw new Error('ساختار پاسخ جست‌وجوی تپسی‌شاپ شناخته نشد');
      return items;
    },
    async fetch(prod, { query, freeSearch = false } = {}) {
      const tried = [], offers = [], nearMiss = []; let rejected = 0;
      const queries = searchTerms(prod, query).slice(0, 2);
      for (const q of queries) {
        tried.push(q);
        const rows = await tapsiShop.search(q);
        for (const item of rows) {
          const product = item?.product || {}, store = item?.store || {};
          if (product.availability === false || product.isAvailable === false) continue;
          const title = String(product.name || '').trim(), hsin = String(product.hsin || '').trim(), slug = String(product.slug || '').trim();
          const link = hsin && slug ? `https://tapsi.shop/product/${encodeURIComponent(hsin)}/${encodeURIComponent(slug)}` : '';
          const deliveryBadges = [...new Set([product.deliveryBadge?.expressText, product.deliveryBadge?.shippingText,
            product.shippingByVendorBadge?.title, item?.shippingByVendorBadge?.title].map(value => String(value || '').trim()).filter(Boolean))];
          const offer = mapMarketOffer(prod, product, {
            sourceId: 'tapsi_shop', title, price: product.finalPrice, seller: store.name || 'تپسی‌شاپ', sellerUrl: link,
            allowedHosts: ['tapsi.shop'], dataSource: 'tapsi:SearchView', freeSearch, query: query || q,
            variantEvidence: [product.slug, product.color, product.colorName, product.variantTitle].filter(value => typeof value === 'string').join(' '),
            detailRow: { ...item, ...product }, offerDetails: {
              shippingInfo: deliveryBadges.map(value => `روش اعلام‌شدهٔ تپسی‌شاپ: ${value}`),
              stockInfo: product.availability === true || product.isAvailable === true ? ['موجود'] : []
            }
          });
          if (offer) offers.push(offer);
          else { rejected++; if (!freeSearch && title && nearMiss.length < 3) nearMiss.push({ title, reason: marketMatchReason(prod, title, [product.slug, product.color, product.colorName, product.variantTitle].filter(value => typeof value === 'string').join(' ')) }); }
        }
        if (freeSearch && offers.length) break;
      }
      return marketResult(offers, tried, rejected, freeSearch ? [] : nearMiss,
        freeSearch && !offers.length ? `در تپسی‌شاپ نتیجه‌ای برای «${query}» پیدا نشد` : 'قیمت‌های جست‌وجوی تپسی‌شاپ');
    }
  };

  // ---------- Digikala official data ----------
  const dk = {
    // Live product record: exact variant price / pre-discount price / seller / warranty / Digikala's own 30-day low
    parseProduct(json, variantId) {
      const p = json?.data?.product; if (!p) return null;
      const vs = Array.isArray(p.variants) ? p.variants : [];
      const toT = r => (r == null ? null : Math.round(Number(r) / 10));
      const mk = v => { const pr = v.price || {}; return { variantId: String(v.id), title: (v.themes || []).map(t => t.value && t.value.title).filter(Boolean).join(' / '), price: toT(pr.selling_price), rrp: pr.discount_percent ? toT(pr.rrp_price) : null, discountPct: pr.discount_percent || 0, seller: v.seller?.title || '', warranty: v.warranty?.title_fa || '' }; };
      const all = vs.map(mk).filter(x => x.price > 0).sort((a, b) => a.price - b.price);
      const chosen = (variantId && all.find(x => x.variantId === String(variantId))) || null;
      return { title: p.title_fa || '', titleEn: p.title_en || '', brand: p.brand?.title_fa || '', brandEn: p.brand?.title_en || '', variants: all, chosen, exact: !!chosen, marketable: p.status === 'marketable', lowest30dOfficial: toT(p.properties?.min_price_in_last_month) };
    },
    async product(pid, variantId) {
      const json = await Net.json(`https://api.digikala.com/product/v1/products/${pid}/`, DK_OPTS);
      return dk.parseProduct(json, variantId);
    },
    // Price chart: rial -> toman, Jalali day -> UTC time. Missing days stay missing (no interpolation).
    parseChart(json) {
      const d = json?.data; if (!d || !Array.isArray(d.price_chart)) return null;
      const variants = d.price_chart.map((c, i) => {
        const pts = (c.history || []).map(h => {
          const t = U.jalaliToTime(h.day); if (t == null) return null;
          const sp = Number(h.selling_price);
          return Model.point({ t, day: h.day, price: sp > 0 ? Math.round(sp / 10) : null, rrp: Number(h.rrp_price) > 0 ? Math.round(Number(h.rrp_price) / 10) : null,
            seller: h.seller || '', warranty: h.product_warranty || '', marketable: !!h.is_marketable && sp > 0, source: 'digikala:price-chart' });
        }).filter(Boolean).sort((a, b) => a.t - b.t);
        return { id: String(c.id ?? i), title: c.title || '', points: pts };
      });
      const all = variants.flatMap(v => v.points), ts = all.map(p => p.t);
      return { today: d.today || '', selectionTitle: d.chart_selection_title || '', variants, range: ts.length ? { from: Math.min(...ts), to: Math.max(...ts), days: Math.round((Math.max(...ts) - Math.min(...ts)) / U.DAY) + 1 } : null };
    },
    async chart(pid) {
      const json = await Net.json(`https://api.digikala.com/v1/product/${pid}/price-chart/`, DK_OPTS);
      const c = dk.parseChart(json); if (!c) throw new Error('ساختار پاسخ نمودار قیمت شناخته نشد');
      return c;
    },
    // pick the chart variant that matches the colour selected on the page
    pickVariant(chart, color) {
      if (!chart || !chart.variants.length) return null;
      const colors = (Array.isArray(color) ? color : [color]).map(U.compact).filter(Boolean);
      for (const c of colors) {
        const m = chart.variants.find(v => U.compact(v.title) === c);
        if (m) return { variant: m, exact: true };
      }
      for (const c of colors) {
        const m = chart.variants.find(v => {
          const title = U.compact(v.title);
          return title.length >= 2 && (c.includes(title) || title.includes(c));
        });
        if (m) return { variant: m, exact: false };
      }
      const live = chart.variants.filter(v => v.points.some(p => p.marketable));
      const best = (live.length ? live : chart.variants).slice().sort((a, b) => b.points.length - a.points.length)[0];
      return { variant: best, exact: chart.variants.length === 1 };
    }
  };

  const registry = { torob, emalls, basalam, snappshop, digikala_shop: digikalaShop, tapsi_shop: tapsiShop };
  return { registry, torob, emalls, basalam, snappshop, digikalaShop, tapsiShop, dk };
})();
