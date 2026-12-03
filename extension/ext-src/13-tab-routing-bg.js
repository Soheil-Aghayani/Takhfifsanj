/* ===== Offer navigation: keep an offer tab quiet until the shopper opens the panel manually. ===== */
const ExtensionTabRoutingBG = (() => {
  const KEY = 'ghafel:panel-suppressed-tabs', MAX_AGE_MS = 24 * 3600e3;
  let writeQueue = Promise.resolve();
  function withMap(mutator) {
    const operation = writeQueue.then(async () => {
      const saved = await Ext.storage.get(KEY), map = saved?.[KEY] && typeof saved[KEY] === 'object' ? saved[KEY] : {};
      const result = await mutator(map);
      await Ext.storage.set({ [KEY]: map });
      return result;
    });
    writeQueue = operation.catch(() => {});
    return operation;
  }
  async function isSuppressed(tabId) {
    if (tabId == null) return false;
    return withMap(map => {
      const id = String(tabId), entry = map[id];
      if (!entry) return false;
      if (!Number.isFinite(Number(entry.createdAt)) || Date.now() - Number(entry.createdAt) > MAX_AGE_MS) {
        delete map[id];
        return false;
      }
      return true;
    });
  }
  async function openOfferLink(rawUrl) {
    let url;
    try { url = new URL(String(rawUrl || '')); } catch { throw new Error('پیوند فروشنده معتبر نیست.'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('فقط پیوند HTTP یا HTTPS باز می‌شود.');
    const tab = await Ext.tabs.create({ url: 'about:blank', active: false });
    try {
      await withMap(map => { map[String(tab.id)] = { createdAt: Date.now() }; });
      await Ext.tabs.update(tab.id, { url: url.href, active: true });
      return { opened: true };
    } catch (error) {
      try { await Ext.tabs.remove(tab.id); } catch {}
      try { await withMap(map => { delete map[String(tab.id)]; }); } catch {}
      throw error;
    }
  }
  if (Ext.tabs?.onRemoved) Ext.tabs.onRemoved.addListener(tabId => {
    withMap(map => { delete map[String(tabId)]; }).catch(error => Log.warn('tabs-bg', error.message));
  });
  return { isSuppressed, openOfferLink };
})();
