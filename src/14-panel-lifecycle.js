/* Keep a detected product page stable while its content is being re-rendered. */
const PanelLifecycle = (() => {
  function create() {
    let href = '', detectedHref = '', eligible = false, misses = 0, manualHref = '';
    function pin(url) { manualHref = String(url); eligible = true; misses = 0; }
    function observe(url, detected) {
      url = String(url);
      if (url !== href) {
        href = url; misses = 0;
        if (manualHref !== url) manualHref = '';
      }
      if (detected) detectedHref = url;
      if (manualHref === url || detected || detectedHref === url) { eligible = true; misses = 0; }
      else if (eligible) {
        // A route change can precede the new page's markup by a polling cycle.
        // A missing marker on the same route can be a temporary SPA re-render.
        if (misses > 0 && ++misses >= 2) { eligible = false; detectedHref = ''; misses = 0; }
        else misses = 1;
      }
      return eligible;
    }
    const allows = url => manualHref === String(url) || detectedHref === String(url);
    return { pin, observe, allows };
  }
  return { create };
})();
