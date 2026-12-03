/* Shared allow-list for every network path in the userscript and extension builds. */
const NETWORK_ALLOWED_HOSTS = Object.freeze([
  'api.torob.com', 'torob.com', 'api.digikala.com', 'www.digikala.com', 'digikala.com',
  'emalls.ir', 'services.basalam.com', 'basalam.com', 'apix.snappshop.ir',
  'qcommercegw.tapsi.shop'
]);
const TOROB_REQUEST_MIN_GAP_MS = 1000;
const TOROB_HTTP_490_COOLDOWN_MS = 30 * 60 * 1000;
