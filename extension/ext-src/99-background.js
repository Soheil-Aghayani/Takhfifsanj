/* ===== Background entry: relays content-script network requests, runs alarm-based price checks. ===== */
const PRODUCT_PAGE_HOSTS = ['digikala.com', 'torob.com', 'basalam.com', 'snappshop.ir', 'emalls.ir'];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function normalizedProductLink(raw) {
  try {
    const url = new URL(String(raw || '').trim()), host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (url.protocol !== 'https:' || !PRODUCT_PAGE_HOSTS.includes(host)) return null;
    const path = decodeURIComponent(url.pathname).toLowerCase();
    const routeAllowed = host === 'digikala.com' ? !!Extract.digikalaRouteId(path, url.search)
      : host === 'torob.com' ? /^\/p\//i.test(path)
      : host === 'basalam.com' ? /^\/[^/]+\/product\/\d+/i.test(path)
      : host === 'snappshop.ir' ? /^\/product\//i.test(path)
      : /(?:^|\/)(?:product|products)(?:\/|[-_\d])/i.test(path);
    if (!routeAllowed) return null;
    for (const key of [...url.searchParams.keys()]) if (!/^(?:product_id|dkPid|variant_id|attribute_pa_[a-z0-9_-]+|color|size|sku)$/i.test(key)) url.searchParams.delete(key);
    url.hash = '';
    return url;
  } catch { return null; }
}
async function readProductFromTab(tabId) {
  try {
    const response = await Ext.tabs.sendMessage(tabId, { type: 'ghafel:read-product-snapshot' });
    return response?.product || null;
  } catch { return null; }
}
async function listOpenProducts() {
  const tabs = await Ext.tabs.query({});
  const eligible = tabs.filter(tab => {
    try { return PRODUCT_PAGE_HOSTS.includes(new URL(tab.url || '').hostname.toLowerCase().replace(/^www\./, '')); }
    catch { return false; }
  });
  const products = (await Promise.all(eligible.map(async tab => {
    const product = await readProductFromTab(tab.id);
    return product ? { ...product, active: !!tab.active, tabId: tab.id } : null;
  }))).filter(Boolean);
  return { products };
}
async function readLinkedProduct(rawUrl) {
  const url = normalizedProductLink(rawUrl);
  if (!url) throw new Error('فقط لینک صفحهٔ محصول از ترب، دیجی‌کالا، باسلام، اسنپ‌شاپ یا ایمالز پذیرفته می‌شود.');
  const tab = await Ext.tabs.create({ url: url.href, active: false });
  try {
    for (let attempt = 0; attempt < 24; attempt++) {
      await wait(500);
      const product = await readProductFromTab(tab.id);
      if (product?.title) return { product };
    }
    throw new Error('عنوان محصول از لینک خوانده نشد؛ صفحه ممکن است هنوز بارگیری نشده یا ساختارش پشتیبانی نشود.');
  } finally { try { await Ext.tabs.remove(tab.id); } catch {} }
}
Ext.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;
  if (msg.type === 'desktop:product' && sender.tab?.active && sender.frameId === 0) {
    const url = normalizedProductLink(sender.url);
    if (!url || !msg.product?.title) return;
    const { title, price, unavailable, color, id, variantId, image } = msg.product;
    Ext.storage.get('ghafel:torob-cooldown').then(store => fetch('http://127.0.0.1:39176/product', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, price, unavailable, color, id, variantId, image, cooldown: store['ghafel:torob-cooldown'], url: url.href, host: url.hostname }),
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(2000)
    })).then(r => sendResponse({status:r.status})).catch(() => sendResponse({status:0}));
    return true;
  }
  if (msg.type === 'ghafel:open-offer-link') { ExtensionTabRoutingBG.openOfferLink(msg.url).then(sendResponse).catch(error => sendResponse({ error: error.message })); return true; }
  if (msg.type === 'ghafel:get-panel-suppression') { ExtensionTabRoutingBG.isSuppressed(sender?.tab?.id).then(suppressed => sendResponse({ suppressed })).catch(error => sendResponse({ suppressed: false, error: error.message })); return true; }
  if (msg.type === 'ghafel:list-open-products') { listOpenProducts().then(sendResponse).catch(error => sendResponse({ error: error.message })); return true; }
  if (msg.type === 'ghafel:read-product-link') { readLinkedProduct(msg.url).then(sendResponse).catch(error => sendResponse({ error: error.message })); return true; }
  if (msg.type === 'ghafel:net') {
    Net.request(msg.url, msg.opts || {}).then(text => sendResponse({ text, status: 200 })).catch(e => sendResponse({ error: e.message, status: e.status, retryAfterMs: e.retryAfterMs, cooldown: !!e.torobCooldown }));
    return true; // keep the message channel open for the async response (Chrome requirement)
  }
  if (msg.type === 'ghafel:check-now') { AlertsBG.checkAll(!!msg.force).then(sendResponse); return true; }
});
AlertsBG.start();
Log.info('background', 'GHAFEL PRO background آماده شد');
