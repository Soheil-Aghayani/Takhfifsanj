/* ===== Alerts (background): runs via chrome.alarms — independent of any open tab (fixes the Tampermonkey limitation). ===== */
const AlertsBG = (() => {
  const ALARM = 'ghafel-price-check';
  const DEFAULT_INTERVAL_MIN = 60, MIN_INTERVAL_MIN = 15, MAX_INTERVAL_MIN = 999, FRESH_OFFER_MS = 10 * 60e3;
  async function currentPriceFor(p, settings = {}) {
    if (!p.title) return null;
    const candidates = [];
    if (/(^|\.)digikala\.com$/.test(p.host) && p.pid) {
      try {
        const d = await Sources.dk.product(p.pid, p.variantId);
        if (d?.marketable === true && d?.chosen?.price > 0) candidates.push({ price: d.chosen.price, src: 'digikala-api:variant' });
      } catch (e) { Log.warn('alerts-bg', `${p.key}: دیجی‌کالا: ${e.message}`); }
    }
    const product = Model.product({ id: p.pid, key: p.key, host: p.host, title: p.title, url: p.url, price: null,
      variantId: p.variantId, variantTitle: p.variantTitle });
    for (const [id, source] of Object.entries(Sources.registry)) {
      if (!source.implemented || settings.sources?.[id] === false) continue;
      try {
        const result = await source.fetch(product, { query: p.title, cityId: settings.snappCity });
        for (const offer of result?.offers || []) {
          const age = Date.now() - Number(offer?.ts || 0), score = Number(offer?.matchConfidence);
          if (offer?.price > 0 && offer.availabilityStatus === 'available' && !offer.flags?.includes('variant-unverified') &&
              ['high', 'medium'].includes(offer.matchLevel) && Number.isFinite(score) && score >= 0.65 && age >= 0 && age <= FRESH_OFFER_MS) {
            candidates.push({ price: offer.price, src: id, seller: offer.seller });
          }
        }
      } catch (e) { Log.warn('alerts-bg', `${p.key}: ${source.label}: ${e.message}`); }
    }
    return candidates.sort((a, b) => a.price - b.price)[0] || null;
  }
  function notify(p, price, source) {
    const id = 'ghafel:' + p.key;
    const sourceName = Sources.registry[source]?.label || (source === 'digikala-api:variant' ? 'دیجی‌کالا' : 'فروشگاه پشتیبانی‌شده');
    Ext.notifications.create(id, { type: 'basic', iconUrl: Ext.runtime.getURL('icons/icon128.png'), title: 'تخفیف‌سنج — هشدار قیمت', message: `${(p.title || p.key).slice(0, 80)}\nقیمت زنده در ${sourceName}: ${price.toLocaleString('fa-IR')} تومان (هدف ${Number(p.target).toLocaleString('fa-IR')})`, priority: 2 }).catch(e => Log.error('alerts-bg', e.message));
    notifyUrls[id] = p.url;
  }
  const notifyUrls = {};
  if (Ext.notifications && Ext.notifications.onClicked) Ext.notifications.onClicked.addListener(id => { if (notifyUrls[id]) Ext.tabs.create({ url: notifyUrls[id] }); });
  function evaluate(p, price, source) {
    if (!p.watch || !(p.target > 0) || !(price > 0) || price > p.target) return false;
    const day = 24 * 3600e3;
    if (!p.notifiedAt || price < (p.notifiedPrice || Infinity) || Date.now() - p.notifiedAt > day) { p.notifiedAt = Date.now(); p.notifiedPrice = price; notify(p, price, source); return true; }
    return false;
  }
  async function checkAll(force = false) {
    const db = await StoreBG.get(); const a = db.settings.alerts || { enabled: true, intervalMin: DEFAULT_INTERVAL_MIN };
    if (!a.enabled && !force) return { checked: 0, fired: 0 };
    let checked = 0, fired = 0;
    for (const p of Object.values(db.products).filter(x => x.watch)) {
      try { const r = await currentPriceFor(p, db.settings || {}); if (r) { checked++; recordLocal(p, r.price, r.src, Date.now(), p.variantId); if (evaluate(p, r.price, r.src)) fired++; } }
      catch (e) { Log.warn('alerts-bg', `${p.key}: ${e.message}`); }
      await new Promise(r => setTimeout(r, 1200 + Math.random() * 800));
    }
    await StoreBG.set(db); Log.info('alerts-bg', `بررسی ${checked} محصول، ${fired} هشدار`); return { checked, fired };
  }
  function recordLocal(p, price, src, ts = Date.now(), variantId = '') {
    const last = p.local[p.local.length - 1]; p.lastPrice = price; p.lastTs = ts; p.lastSource = src;
    if (last && last.p === price && String(last.variantId || '') === String(variantId || '') && ts - last.t < 6 * 3600e3) return; p.local.push({ t: ts, p: price, src, variantId: String(variantId || '') }); if (p.local.length > 1500) p.local.splice(0, p.local.length - 1500);
  }
  async function syncAlarm() {
    const db = await StoreBG.get(), alerts = db.settings.alerts || { enabled: true, intervalMin: DEFAULT_INTERVAL_MIN };
    if (alerts.enabled === false) { await Ext.alarms.clear(ALARM); return; }
    const configured = Number(alerts.intervalMin) || DEFAULT_INTERVAL_MIN;
    const intervalMin = Math.min(MAX_INTERVAL_MIN, Math.max(MIN_INTERVAL_MIN, Math.round(configured)));
    const current = await Ext.alarms.get(ALARM);
    if (current?.periodInMinutes === intervalMin) return;
    Ext.alarms.create(ALARM, { periodInMinutes: intervalMin, delayInMinutes: 1 });
  }
  function start() {
    Ext.alarms.onAlarm.addListener(al => { if (al.name === ALARM) checkAll(false).catch(e => Log.error('alerts-bg', e.message)); });
    if (Ext.storage.onChanged) Ext.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes['ghafel:db']) syncAlarm().catch(e => Log.error('alerts-bg', e.message));
    });
    return syncAlarm();
  }
  return { start, syncAlarm, checkAll, ALARM };
})();
