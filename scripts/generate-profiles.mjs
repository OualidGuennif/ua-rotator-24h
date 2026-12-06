#!/usr/bin/env node
/**
 * Génère les scripts statiques `profiles/<id>.js` à partir de `data/catalog.js`.
 *
 * Pourquoi des fichiers statiques ?
 * En Manifest V3 sur Firefox, `browser.scripting.registerContentScripts` avec
 * `world: "MAIN"` et `runAt: "document_start"` injecte un fichier statique de
 * façon 100 % synchrone AVANT tout script de la page, sans aucune variable
 * globale détectable et en conformité totale avec la politique CSP / AMO.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const profilesDir = path.join(rootDir, "profiles");

const catalog = require(path.join(rootDir, "data", "catalog.js"));

fs.mkdirSync(profilesDir, { recursive: true });

// Supprimer les anciens fichiers de profils obsolètes
for (const entry of fs.readdirSync(profilesDir)) {
  if (entry.endsWith(".js")) {
    fs.unlinkSync(path.join(profilesDir, entry));
  }
}

function buildProfileScript(profile) {
  const uaDataBlock = profile.uaData
    ? `
  const uaDataSpec = ${JSON.stringify(profile.uaData, null, 2)};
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
  defineProp("userAgentData", () => uaDataObj);`
    : "";

  return `// Généré automatiquement par scripts/generate-profiles.mjs — NE PAS MODIFIER À LA MAIN
// Profil : ${profile.browserLabel} ${profile.version} (${profile.osLabel})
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

  defineProp("userAgent", () => ${JSON.stringify(profile.ua)});
  defineProp("appVersion", () => ${JSON.stringify(profile.appVersion)});
  defineProp("platform", () => ${JSON.stringify(profile.platform)});
  defineProp("vendor", () => ${JSON.stringify(profile.vendor)});
  defineProp("oscpu", () => ${profile.oscpu === null ? "undefined" : JSON.stringify(profile.oscpu)});${uaDataBlock}
})();
`;
}

for (const profile of catalog.PROFILES) {
  const filePath = path.join(profilesDir, `${profile.id}.js`);
  fs.writeFileSync(filePath, buildProfileScript(profile), "utf8");
}

console.log(
  `✓ ${catalog.PROFILES.length} fichiers de profils générés dans profiles/ (${catalog.SLOTS.length} choix navigateur×version).`
);
