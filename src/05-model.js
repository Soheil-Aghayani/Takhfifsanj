/* ===== Model: the standard data records shared by every module ===== */
const Model = (() => {
  const now = () => Date.now();
  const MATCH_FEEDBACK_REASONS = Object.freeze([
    { id: 'brand', label: 'برند اشتباه' }, { id: 'type', label: 'نوع کالا اشتباه' },
    { id: 'model', label: 'مدل یا کد اشتباه' }, { id: 'variant', label: 'رنگ یا واریانت اشتباه' },
    { id: 'spec', label: 'مشخصات، اندازه یا ظرفیت اشتباه' }, { id: 'seller', label: 'فروشنده یا لینک نامرتبط' },
    { id: 'stock', label: 'ناموجود' }, { id: 'other', label: 'دلیل دیگر' }
  ]);
  const matchFeedbackReason = value => MATCH_FEEDBACK_REASONS.some(reason => reason.id === value) ? value : '';
  const safeHttpUrl = value => {
    try {
      const raw = String(value || '').trim();
      if (!raw) return '';
      const url = new URL(raw, 'https://torob.com/');
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch { return ''; }
  };
  // A product as seen on the current page.
  function product(o) {
    return {
      id: o.id || '',                 // Product ID (store-specific, e.g. Digikala dkp number)
      key: o.key || '',               // host:id
      host: o.host || '',
      title: o.title || '',           // Product title
      url: o.url || '',               // Source URL
      price: o.price ?? null,         // Current price (toman)
      currency: 'IRT',                // Currency: always toman internally
      priceSource: o.priceSource || '',
      unavailable: o.unavailable === true,
      priceTs: o.priceTs || now(),
      oldPrice: o.oldPrice ?? null,   // struck-through / pre-discount price shown by the store
      variantId: o.variantId || '', variantTitle: o.variantTitle || o.color || '',
      seller: o.seller || '', warranty: o.warranty || '',
      nameCandidates: o.nameCandidates || []
    };
  }
  const infoList = value => [...new Set((Array.isArray(value) ? value : [value])
    .filter(item => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean))];
  function matchFeedbackUrlKey(raw) {
    const safe = safeHttpUrl(raw);
    if (!safe) return '';
    try {
      const url = new URL(safe), params = [];
      const stableParams = /^(?:itemid|exid|product_id|productid|sku|uid|variant_id|color|size)$/i;
      for (const [key, value] of url.searchParams) if (stableParams.test(key)) params.push([key.toLowerCase(), value.trim().toLowerCase()]);
      params.sort(([ak, av], [bk, bv]) => ak.localeCompare(bk) || av.localeCompare(bv));
      return url.hostname.toLowerCase().replace(/^www\./, '') + url.pathname.replace(/\/+$/, '').toLowerCase() +
        (params.length ? '?' + params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&') : '');
    } catch { return ''; }
  }
  function matchFeedbackVariantKey(offer) {
    const raw = [offer?.variantTitle, offer?.matchTitle].filter(Boolean).join(' ');
    try {
      if (typeof Match !== 'undefined') {
        const colors = Match.colors(raw).sort();
        const specs = Match.specs(raw);
        const hasNormalizedLength = specs.length?.size;
        const dimensions = Object.keys(specs).filter(unit => !hasNormalizedLength || !['cm', 'mm'].includes(unit)).sort()
          .map(unit => `${unit}:${[...specs[unit]].sort((a, b) => a - b).join(',')}`);
        const signature = [...colors.map(color => `color:${color}`), ...dimensions].join('|');
        if (signature) return signature;
      }
    } catch {}
    return U.compact(offer?.variantTitle || '');
  }
  function matchFeedbackLegacyKey(offer) {
    const sourceId = String(offer?.sourceId || '').trim().toLowerCase();
    const title = U.compact(offer?.matchTitle || '');
    if (title) return sourceId + '|title|' + title;
    return sourceId + '|product|' + String(offer?.productId || '').trim() + '|seller|' + U.compact(offer?.seller || '');
  }
  function matchFeedbackKey(offer) {
    const sourceId = String(offer?.sourceId || '').trim().toLowerCase();
    const candidateId = String(offer?.candidateId || '').trim();
    const urlKey = matchFeedbackUrlKey(offer?.sellerUrl);
    const identity = candidateId ? `id:${candidateId}` : urlKey ? `url:${urlKey}` : '';
    if (!identity) return matchFeedbackLegacyKey(offer);
    const variant = matchFeedbackVariantKey(offer);
    return `${sourceId}|candidate|${identity}${variant ? '|variant|' + variant : ''}`;
  }
  function matchFeedbackKeys(offer) {
    const current = matchFeedbackKey(offer), legacy = matchFeedbackLegacyKey(offer);
    const keys = current === legacy ? [current] : [current, legacy];
    const seller = U.compact(offer?.seller || '');
    return seller ? [...keys.map(key => key + '|seller|' + seller), ...keys] : keys;
  }
  function matchFeedbackRecord(productKey, productTitle, offer, verdict, details = {}) {
    const reason = verdict === 'wrong' ? matchFeedbackReason(details.reason) : '';
    if (!productKey || !offer || !['correct', 'wrong'].includes(verdict) || (verdict === 'wrong' && !reason)) return null;
    const evidence = (Array.isArray(details.evidence) ? details.evidence : []).slice(0, 20)
      .map(row => ({ label: String(row?.label || '').slice(0, 60), value: String(row?.value || '').slice(0, 240) }))
      .filter(row => row.label && row.value);
    return {
      productKey: String(productKey).slice(0, 600), productTitle: String(productTitle || '').slice(0, 300),
      sourceId: String(offer.sourceId || '').slice(0, 40),
      candidateKey: (matchFeedbackKey(offer) + (verdict === 'wrong' && ['seller', 'stock'].includes(reason) && U.compact(offer.seller || '') ? '|seller|' + U.compact(offer.seller) : '')).slice(0, 600),
      candidateTitle: String(offer.matchTitle || offer.seller || '').slice(0, 300),
      seller: String(offer.seller || '').slice(0, 120), verdict, reason, evidence, updatedAt: now()
    };
  }
  // One seller price from any source.
  function offer(o) {
    return {
      sourceId: o.sourceId,               // data source module
      candidateId: String(o.candidateId || '').slice(0, 200), // Stable identity from the marketplace result, not the current page.
      productId: o.productId || '',
      seller: o.seller || '',             // Seller name
      sellerKey: o.sellerKey || '',       // known-store host key when recognised
      sellerUrl: safeHttpUrl(o.sellerUrl), // External seller links must be ordinary HTTP(S) URLs.
      price: o.price,                     // Seller price (toman)
      currency: 'IRT',
      availabilityStatus: ['available', 'unavailable', 'unknown'].includes(o.availabilityStatus) ? o.availabilityStatus : 'unknown',
      shippingCost: typeof o.shippingCost === 'number' && Number.isFinite(o.shippingCost) && o.shippingCost >= 0 ? Math.round(o.shippingCost) : null, // null = unknown (never guessed)
      shippingInfo: infoList(o.shippingInfo),
      warrantyInfo: infoList(o.warrantyInfo),
      stockInfo: infoList(o.stockInfo),
      cityInfo: infoList(o.cityInfo),
      ts: o.ts || now(),                  // Timestamp
      dataSource: o.dataSource || o.sourceId, // Data source (endpoint family)
      matchConfidence: o.matchConfidence ?? null, // Match confidence 0..1
      matchLevel: o.matchLevel || '',     // high | medium | low
      matchTitle: o.matchTitle || '',
      flags: o.flags || []
    };
  }
  // One historical price point supplied by a store.
  function point(o) {
    return { t: o.t, day: o.day || '', price: o.price, rrp: o.rrp ?? null, seller: o.seller || '', warranty: o.warranty || '',
      marketable: o.marketable !== false, source: o.source, kind: o.kind || 'selling_price', currency: 'IRT' };
  }
  return { product, offer, point, matchFeedbackKey, matchFeedbackKeys, matchFeedbackRecord, MATCH_FEEDBACK_REASONS, matchFeedbackReason };
})();
