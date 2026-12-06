// Généré automatiquement par scripts/generate-profiles.mjs — NE PAS MODIFIER À LA MAIN
// Profil : Firefox 161 (macOS)
(function () {
  "use strict";

  const proto = Object.getPrototypeOf(navigator);
  if (!proto) return;

  function defineProp(name, getter) {
    try {
      Object.defineProperty(proto, name, {
        get: getter,
        configurable: true,
        enumerable: true,
      });
    } catch (_) {
      // Ignore les contextes sandboxés restreints
    }
  }

  defineProp("userAgent", () => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:161.0) Gecko/20100101 Firefox/161.0");
  defineProp("appVersion", () => "5.0 (Macintosh)");
  defineProp("platform", () => "MacIntel");
  defineProp("vendor", () => "");
  defineProp("oscpu", () => "Intel Mac OS X 10.15");
})();
