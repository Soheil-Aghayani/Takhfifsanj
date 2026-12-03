/* ===== Net (background): direct fetch, exempt from any page's CSP; still enforces the same host allow-list. ===== */
const Net = (() => {
  const ALLOWED = NETWORK_ALLOWED_HOSTS;
  const allowed = url => { try { return ALLOWED.includes(new URL(url).hostname); } catch { return false; } };
  const TOROB_COOLDOWN_KEY = 'ghafel:torob-cooldown';
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  let torobQueue = Promise.resolve(), torobLastStartedAt = 0;
  async function performRequest(url, { accept = 'application/json', referer, timeout = 15000, method = 'GET', body, headers = {}, anonymous = false } = {}) {
    if (!allowed(url)) { const e = new Error('دامنهٔ مجاز نیست'); throw e; }
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(url, { method: String(method || 'GET').toUpperCase(), ...(body == null ? {} : { body }), credentials: anonymous ? 'omit' : 'include', referrer: referer, referrerPolicy: referer ? 'unsafe-url' : 'strict-origin-when-cross-origin', headers: { Accept: accept, 'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8', ...headers, ...(referer ? { Referer: referer } : {}) }, signal: ctl.signal });
      if (!r.ok) {
        const e = new Error('HTTP ' + r.status); e.status = r.status;
        const ra = r.headers.get('Retry-After'); if (ra) { const n = Number(ra); e.retryAfterMs = Number.isFinite(n) ? Math.min(600000, Math.max(1000, n * 1000)) : (Date.parse(ra) ? Math.max(1000, Date.parse(ra) - Date.now()) : undefined); }
        throw e;
      }
      return await r.text();
    } catch (error) {
      if (ctl.signal.aborted) {
        const timeoutError = new Error(`timeout after ${timeout}ms`);
        timeoutError.name = 'TimeoutError';
        throw timeoutError;
      }
      throw error;
    } finally { clearTimeout(tm); }
  }
  async function torobCooldownError() {
    const stored = await Ext.storage.get(TOROB_COOLDOWN_KEY).catch(() => ({}));
    const until = Number(stored?.[TOROB_COOLDOWN_KEY]) || 0;
    if (until <= Date.now()) return null;
    const minutes = Math.ceil((until - Date.now()) / 60000);
    const error = new Error(`ترب موقتاً درخواست‌ها را محدود کرده؛ افزونه تا ${minutes.toLocaleString('fa-IR')} دقیقهٔ دیگر درخواست تازه نمی‌فرستد.`);
    error.torobCooldown = true;
    error.retryAfterMs = until - Date.now();
    return error;
  }
  async function setTorobCooldown(retryAfterMs = 0) {
    const until = Date.now() + Math.max(TOROB_HTTP_490_COOLDOWN_MS, Number(retryAfterMs) || 0);
    await Ext.storage.set({ [TOROB_COOLDOWN_KEY]: until }).catch(e => Log.warn('net', 'Torob cooldown save failed: ' + e.message));
  }
  async function performTorobRequest(url, opts) {
    const cooldown = await torobCooldownError();
    if (cooldown) throw cooldown;
    const wait = TOROB_REQUEST_MIN_GAP_MS - (Date.now() - torobLastStartedAt);
    if (wait > 0) await pause(wait);
    torobLastStartedAt = Date.now();
    try { return await performRequest(url, opts); }
    catch (error) {
      if (error.status === 490) {
        await setTorobCooldown(error.retryAfterMs);
        error.message = 'HTTP 490؛ ترب درخواست‌ها را موقتاً محدود کرده است. تا پایان مهلت خنک‌شدن درخواست تازه‌ای ارسال نمی‌شود.';
      }
      throw error;
    }
  }
  function request(url, opts = {}) {
    if (!allowed(url)) { const e = new Error('دامنهٔ مجاز نیست'); return Promise.reject(e); }
    if (new URL(url).hostname !== 'api.torob.com') return performRequest(url, opts);
    const task = torobQueue.then(() => performTorobRequest(url, opts));
    torobQueue = task.catch(() => {});
    return task;
  }
  async function json(url, opts) {
    const t = await request(url, opts);
    try { return JSON.parse(t); } catch {
      const raw = String(t || '').replace(/^\uFEFF/, '').trimStart();
      const host = new URL(url).hostname;
      const reason = !raw ? 'پاسخ خالی بود' : /^</.test(raw) ? 'پاسخ HTML به‌جای JSON بود؛ احتمالاً صفحهٔ ضدربات یا خطای سرویس' : 'پاسخ ساختار JSON نداشت';
      throw new Error(`${host}: ${reason}`);
    }
  }
  return { request, json, allowed, ALLOWED };
})();
