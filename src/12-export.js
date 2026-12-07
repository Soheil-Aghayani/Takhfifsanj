/* ===== Export / import (CSV + JSON) ===== */
const Exporter = (() => {
  const q = v => {
    let s = String(v ?? '');
    // Keep spreadsheet programs from evaluating page-supplied text as a formula.
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  function csvFor(key, chartPoints) {
    const p = Store.get().products[key]; const rows = [['product_key', 'title', 'date_iso', 'price_toman', 'kind', 'source']];
    for (const x of (chartPoints || [])) rows.push([key, p?.title || '', U.isoDay(x.t), x.price ?? '', 'store', x.source]);
    for (const x of (p?.local || [])) rows.push([key, p?.title || '', new Date(x.t).toISOString(), x.p, 'local', x.src || 'local']);
    return rows.map(r => r.map(q).join(',')).join('\n');
  }
  const jsonAll = extra => JSON.stringify({ app: 'تخفیف‌سنج 15.2.67', exportedAt: new Date().toISOString(), db: Store.get(), ...extra }, null, 2);
  function matchFeedbackJson() {
    const seen = new Set(), samples = (Array.isArray(Store.get().matchFeedback) ? Store.get().matchFeedback : [])
      .filter(item => item && (item.verdict === 'correct' || item.verdict === 'wrong'))
      .map(item => ({ sourceId: String(item.sourceId || '').slice(0, 40), sourceTitle: String(item.productTitle || '').slice(0, 300), candidateTitle: String(item.candidateTitle || '').slice(0, 300), verdict: item.verdict, reason: item.verdict === 'wrong' ? Model.matchFeedbackReason(item.reason) : '', evidence: (Array.isArray(item.evidence) ? item.evidence : []).slice(0, 20).map(row => ({ label: String(row?.label || '').slice(0, 60), value: String(row?.value || '').slice(0, 240) })).filter(row => row.label && row.value) }))
      .filter(item => item.sourceId && item.sourceTitle && item.candidateTitle)
      .filter(item => { const key = JSON.stringify(item); if (seen.has(key)) return false; seen.add(key); return true; });
    return JSON.stringify({ schemaVersion: 2, samples }, null, 2);
  }
  function financeOfferJson(product, offer) {
    if (!offer) throw new Error('پیشنهاد انتخاب‌شده در دسترس نیست.');
    const priceToman = Number(offer.price);
    if (!Number.isSafeInteger(priceToman) || priceToman <= 0) throw new Error('قیمت معتبر برای کپی وجود ندارد.');
    const trackingParams = new Set(['gclid', 'fbclid', 'yclid', 'torob_clid', 'clickid', 'referrer', 'session_id', 'device_id', 'search_id', 'suid', 'bvid', 'algorithm', 'nonce', 'sig', 'exid', 'sid', 'ts']);
    const canonicalUrl = raw => {
      try {
        const url = new URL(String(raw || '').trim());
        if (!['http:', 'https:'].includes(url.protocol)) return '';
        const host = url.hostname.toLowerCase().replace(/^www\./, '');
        const redirect = host === 'click.emalls.ir' && /^\/click\/?$/i.test(url.pathname)
          || host === 'api.torob.com' && /\/redirect\/?$/i.test(url.pathname);
        if (redirect) return '';
        url.hash = '';
        for (const key of [...url.searchParams.keys()]) if (/^utm_/i.test(key) || trackingParams.has(key.toLowerCase())) url.searchParams.delete(key);
        return url.href;
      } catch { return ''; }
    };
    const url = canonicalUrl(offer.sellerUrl) || canonicalUrl(product?.url);
    if (!url) throw new Error('پیوند معتبری برای این پیشنهاد در دسترس نیست.');
    const checkedAt = Number(offer.ts);
    return JSON.stringify({
      schema: 'ir.soheilaghayani.finance.offer/v1',
      title: String(product?.title || offer.matchTitle || '').trim().slice(0, 300),
      variant: String(product?.variantTitle || product?.color || '').trim().slice(0, 160),
      seller: String(offer.seller || '').trim().slice(0, 120),
      priceToman,
      shippingToman: Number.isSafeInteger(offer.shippingCost) && offer.shippingCost >= 0 ? offer.shippingCost : null,
      stockStatus: ['available', 'unavailable', 'unknown'].includes(offer.availabilityStatus) ? offer.availabilityStatus : 'unknown',
      url,
      source: 'Takhfifsanj',
      checkedAt: new Date(Number.isFinite(checkedAt) && checkedAt > 0 ? checkedAt : Date.now()).toISOString()
    });
  }
  function parseCsv(text) {
    const out = []; const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean); if (!lines.length) return out;
    const head = lines[0].toLowerCase().split(',').map(s => s.trim().replace(/"/g, ''));
    const ci = n => head.indexOf(n), di = ci('date_iso') >= 0 ? ci('date_iso') : ci('date'), pi = ci('price_toman'), si = ci('source'), ki = ci('kind');
    if (di < 0 || pi < 0) throw new Error('ستون‌های date/date_iso و price_toman لازم است');
    for (const ln of lines.slice(1)) {
      const c = ln.split(','); const t = Date.parse(c[di]); const price = Number(U.digits(c[pi]).replace(/\D/g, ''));
      if (!isFinite(t) || !(price > 0)) continue; if (ki >= 0 && c[ki] === 'store') continue; // store data is re-fetched, never imported as local
      out.push({ t, p: price, src: 'imported:' + (c[si] || 'csv') });
    }
    return out;
  }
  function importLocal(key, rows) {
    const p = Store.touchProduct(key); const have = new Set(p.local.map(x => x.t + ':' + x.p)); let n = 0;
    for (const r of rows) if (!have.has(r.t + ':' + r.p)) { p.local.push(r); n++; }
    p.local.sort((a, b) => a.t - b.t); Store.save(); return n;
  }
  function download(name, text, mime) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: (mime || 'text/csv') + ';charset=utf-8' }));
    a.download = name; document.documentElement.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  return { csvFor, jsonAll, matchFeedbackJson, financeOfferJson, parseCsv, importLocal, download };
})();
