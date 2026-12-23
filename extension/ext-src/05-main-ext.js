/* ===== Main (content-script build): single instance, top frame only, SPA-aware, awaits Store before first mount ===== */
const Main = (() => {
  async function init() {
    if (window.top !== window.self) return;
    if (window.__GHAFEL_PRO_EXT__) return; window.__GHAFEL_PRO_EXT__ = true;
    await Store.ready; await CreditGuard.verify();
    let suppressAutoPanel = false;
    const lifecycle = PanelLifecycle.create();
    try { suppressAutoPanel = (await Ext.runtime.sendMessage({ type: 'ghafel:get-panel-suppression' }))?.suppressed === true; } catch {}
    const togglePanel = () => {
      lifecycle.pin(location.href);
      if (!document.getElementById(UI.HOST_ID)) { UI.mount(); UI.setOpen(true); }
      else UI.toggle();
    };
    document.addEventListener('keydown', e => { if (e.altKey && e.shiftKey && e.code === 'KeyG') { e.preventDefault(); togglePanel(); } });
    Ext.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg && msg.type === 'ghafel:toggle-panel') { togglePanel(); return; }
      if (msg && msg.type === 'ghafel:read-product-snapshot') {
        try {
          if (!Extract.looksLikeProductPage()) { sendResponse({ product: null }); return; }
          const product = Extract.product(document);
          sendResponse(product?.title ? { product: { ...product, host: location.hostname.replace(/^www\./, '').toLowerCase(), url: location.href } } : { product: null });
        } catch (error) { sendResponse({ error: error.message || 'خواندن محصول ناموفق بود.' }); }
      }
    });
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
    Extract.watchVariantSelection(({ sameProduct }) => {
      if (document.getElementById(UI.HOST_ID)) scheduleRefresh(location.href, sameProduct ? 450 : 1200);
    });
    const check = () => {
      const should = !Store.get().settings.productPageOnly || lifecycle.observe(location.href, Extract.looksLikeProductPage());
      const mounted = !!document.getElementById(UI.HOST_ID);
      const justMounted = should && !mounted && !suppressAutoPanel;
      if (justMounted) UI.mount();
      if (!should && mounted) { UI.unmount(); cancelRefresh(); }
      const href = location.href, changed = href !== lastHref;
      const previousHref = lastHref;
      if (changed) lastHref = href;
      if (should && (changed || justMounted)) {
        if (Ext.runtime.id && location.protocol === 'https:') {
          setTimeout(() => {
            if (document.hidden || location.href !== href || !Extract.looksLikeProductPage()) return;
            const { title, price, unavailable, color, id, variantId } = Extract.product(document);
            const imageCandidates = [document.querySelector('meta[property="og:image"]')?.content];
            const titleKey = U.compact(title);
            for (const img of document.querySelectorAll('main img[alt]')) {
              if (titleKey && U.compact(img.alt).includes(titleKey)) imageCandidates.push(img.currentSrc, img.src);
            }
            const image = imageCandidates.find(raw => {
              try {
                const url = new URL(raw, location.href);
                return !!raw && url.protocol === 'https:' && /\.(?:digikala\.com|dkstatics\.com|torob\.com)$/i.test(url.hostname);
              } catch { return false; }
            }) || '';
            if (title) Ext.runtime.sendMessage({ type: 'desktop:product', product: { title, price, unavailable, color, id, variantId, image } }).catch(() => {});
          }, 2200);
        }
        const sameProductRoute = !!productId(previousHref) && productId(previousHref) === productId(href);
        scheduleRefresh(href, sameProductRoute ? 450 : 1200);
      } else if (!should && changed) cancelRefresh();
    };
    const run = () => { try { check(); } catch (e) { Log.error('main', e.message); } };
    setTimeout(run, 600); setInterval(run, 1500);
    Log.info('main', 'GHAFEL PRO 15.2.79 (Extension) آماده شد' + (CreditGuard.isOk() ? '' : ' — هشدار: اعتبار سازنده تغییر کرده است'));
  };
  return { init };
})();
