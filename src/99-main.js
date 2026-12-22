/* ===== Main: bootstrap (single instance, top frame only, SPA-aware) ===== */
const Main = (() => {
  function init() {
    if (window.top !== window.self) return;
    if (window.__GHAFEL_PRO13__) return; window.__GHAFEL_PRO13__ = true;
    Store.load();
    const lifecycle = PanelLifecycle.create();
    document.addEventListener('keydown', e => {
      if (e.altKey && e.shiftKey && e.code === 'KeyG') {
        e.preventDefault(); lifecycle.pin(location.href);
        if (!document.getElementById(UI.HOST_ID)) { UI.mount(); UI.setOpen(true); } else UI.toggle();
      }
    });
    const isDk = /(^|\.)digikala\.com$/.test(location.hostname);
    if (isDk) Alerts.start();
    let lastHref = '', refreshTimer = null, refreshDelay = Infinity, refreshHref = '';
    const cancelRefresh = () => { if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; } };
    const scheduleRefresh = (href, delay = 1200) => {
      if (refreshTimer !== null && refreshHref === href && refreshDelay <= delay) return;
      cancelRefresh();
      refreshHref = href; refreshDelay = delay;
      refreshTimer = setTimeout(() => {
        refreshTimer = null; refreshDelay = Infinity; refreshHref = '';
        const should = !Store.get().settings.productPageOnly || lifecycle.allows(href);
        if (location.href === href && should && document.getElementById(UI.HOST_ID)) App.refreshProduct();
      }, delay);
    };
    const productId = href => String(href || '').match(/dkp-(\d+)/i)?.[1] || '';
    if (isDk) Extract.watchVariantSelection(({ sameProduct }) => {
      if (document.getElementById(UI.HOST_ID)) scheduleRefresh(location.href, sameProduct ? 450 : 1200);
    });
    const check = () => {
      const should = !Store.get().settings.productPageOnly || lifecycle.observe(location.href, Extract.looksLikeProductPage());
      const mounted = !!document.getElementById(UI.HOST_ID);
      const justMounted = should && !mounted;
      if (justMounted) UI.mount();
      if (!should && mounted) { UI.unmount(); cancelRefresh(); }
      const href = location.href, changed = href !== lastHref;
      const previousHref = lastHref;
      if (changed) lastHref = href;
      if (should && (changed || justMounted)) {
        const sameProductRoute = isDk && !!productId(previousHref) && productId(previousHref) === productId(href);
        scheduleRefresh(href, sameProductRoute ? 450 : 1200);
      } else if (!should && changed) cancelRefresh();
    };
    const run = () => { try { check(); } catch (e) { Log.error('main', e.message); } };
    setTimeout(run, 600); setInterval(run, 1500);
    Log.info('main', 'تخفیف‌سنج 15.2.74 آماده شد');
  }
  return { init };
})();
