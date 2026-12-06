// Généré automatiquement par scripts/generate-profiles.mjs — NE PAS MODIFIER À LA MAIN
// Profil : Firefox 160 (Linux ARM)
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

  defineProp("userAgent", () => "Mozilla/5.0 (X11; Linux aarch64; rv:160.0) Gecko/20100101 Firefox/160.0");
  defineProp("appVersion", () => "5.0 (X11)");
  defineProp("platform", () => "Linux aarch64");
  defineProp("vendor", () => "");
  defineProp("oscpu", () => "Linux aarch64");
})();
