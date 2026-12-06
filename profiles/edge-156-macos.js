// Généré automatiquement par scripts/generate-profiles.mjs — NE PAS MODIFIER À LA MAIN
// Profil : Edge 156 (macOS)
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

  defineProp("userAgent", () => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36 Edg/156.0.0.0");
  defineProp("appVersion", () => "5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36 Edg/156.0.0.0");
  defineProp("platform", () => "MacIntel");
  defineProp("vendor", () => "Google Inc.");
  defineProp("oscpu", () => undefined);
  const uaDataSpec = {
  "brands": [
    {
      "brand": "Chromium",
      "version": "156"
    },
    {
      "brand": "Microsoft Edge",
      "version": "156"
    },
    {
      "brand": "Not_A Brand",
      "version": "24"
    }
  ],
  "fullVersionList": [
    {
      "brand": "Chromium",
      "version": "156.0.0.0"
    },
    {
      "brand": "Microsoft Edge",
      "version": "156.0.0.0"
    },
    {
      "brand": "Not_A Brand",
      "version": "24.0.0.0"
    }
  ],
  "mobile": false,
  "platform": "macOS",
  "platformVersion": "15.5.0",
  "architecture": "arm",
  "bitness": "64",
  "model": "",
  "uaFullVersion": "156.0.0.0",
  "wow64": false
};
  const uaDataObj = Object.freeze({
    get brands() {
      return uaDataSpec.brands.map((b) => Object.freeze({ brand: b.brand, version: b.version }));
    },
    get mobile() {
      return uaDataSpec.mobile;
    },
    get platform() {
      return uaDataSpec.platform;
    },
    toJSON() {
      return {
        brands: this.brands,
        mobile: this.mobile,
        platform: this.platform,
      };
    },
    getHighEntropyValues(hints) {
      const requested = Array.isArray(hints) ? hints : [];
      const result = {
        brands: this.brands,
        mobile: this.mobile,
        platform: this.platform,
      };
      const map = {
        architecture: uaDataSpec.architecture,
        bitness: uaDataSpec.bitness,
        fullVersionList: uaDataSpec.fullVersionList.map((b) => ({ brand: b.brand, version: b.version })),
        model: uaDataSpec.model,
        platformVersion: uaDataSpec.platformVersion,
        uaFullVersion: uaDataSpec.uaFullVersion,
        wow64: uaDataSpec.wow64,
      };
      for (const hint of requested) {
        if (Object.prototype.hasOwnProperty.call(map, hint)) {
          result[hint] = map[hint];
        }
      }
      return Promise.resolve(result);
    },
  });
  defineProp("userAgentData", () => uaDataObj);
})();
