// Généré automatiquement par scripts/generate-profiles.mjs — NE PAS MODIFIER À LA MAIN
// Profil : Safari 27.2 (macOS)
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

  defineProp("userAgent", () => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15");
  defineProp("appVersion", () => "5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15");
  defineProp("platform", () => "MacIntel");
  defineProp("vendor", () => "Apple Computer, Inc.");
  defineProp("oscpu", () => undefined);
})();
