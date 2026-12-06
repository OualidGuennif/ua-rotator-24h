#!/usr/bin/env node
/**
 * Suite de tests rapide (0 dépendance externe) pour vérifier :
 *  - la validité de manifest.json
 *  - les 12 choix navigateur × version et les 21 profils statiques
 *  - l'absence de doublon consécutif et l'équilibre sur 5 000 rotations
 *  - l'exécution en bac à sable VM de chaque script profiles/*.js
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const catalog = require(path.join(rootDir, "data", "catalog.js"));
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, "manifest.json"), "utf8"));

// 1. Manifest & structure du catalogue
assert.equal(manifest.manifest_version, 3, "manifest_version doit être 3");
assert.equal(catalog.SLOTS.length, 12, "Doit contenir 12 choix navigateur × version");
assert.equal(catalog.PROFILES.length, 21, "Doit contenir 21 profils réalistes");
assert.equal(catalog.ROTATION_INTERVAL_MS, 24 * 60 * 60 * 1000, "Intervalle doit être 24h");

for (const profile of catalog.PROFILES) {
  const fullPath = path.join(rootDir, profile.scriptFile);
  assert.ok(fs.existsSync(fullPath), `Fichier manquant : ${profile.scriptFile}`);
  if (profile.browserKey === "safari") {
    assert.equal(profile.osKey, "macos", "Safari ne doit exister que sur macOS");
  }
}

// 2. Simulation de 5 000 rotations consécutives
let current = null;
const browserCounts = { chrome: 0, edge: 0, firefox: 0, safari: 0 };
for (let i = 0; i < 5000; i++) {
  const next = catalog.pickRandomProfile(current ? current.id : null, ["macos", "linux-arm"]);
  if (current) {
    assert.notEqual(next.id, current.id, "Profil répété deux fois de suite");
    assert.notEqual(next.ua, current.ua, "User-Agent répété deux fois de suite");
    assert.notEqual(next.slotId, current.slotId, "Créneau navigateur/version répété");
  }
  browserCounts[next.browserKey]++;
  current = next;
}

for (const [browser, count] of Object.entries(browserCounts)) {
  const pct = (count / 5000) * 100;
  assert.ok(pct > 21 && pct < 29, `Répartition déséquilibrée pour ${browser} : ${pct.toFixed(1)}%`);
}

// 3. Mode Linux ARM seul : Safari jamais sélectionné
let armCurrent = null;
for (let i = 0; i < 500; i++) {
  const next = catalog.pickRandomProfile(armCurrent ? armCurrent.id : null, ["linux-arm"]);
  assert.equal(next.osKey, "linux-arm");
  assert.notEqual(next.browserKey, "safari");
  if (armCurrent) assert.notEqual(next.ua, armCurrent.ua);
  armCurrent = next;
}

// 4. Exécution de chaque script de profil dans un contexte VM isolé
for (const profile of catalog.PROFILES) {
  const code = fs.readFileSync(path.join(rootDir, profile.scriptFile), "utf8");
  const NavProto = {};
  const nav = Object.create(NavProto);
  const sandbox = { navigator: nav, Object, Promise, Array };

  vm.runInNewContext(code, sandbox);

  assert.equal(nav.userAgent, profile.ua);
  assert.equal(nav.appVersion, profile.appVersion);
  assert.equal(nav.platform, profile.platform);
  assert.equal(nav.vendor, profile.vendor);
  assert.equal(nav.oscpu, profile.oscpu === null ? undefined : profile.oscpu);

  // Aucune variable globale ne doit fuiter dans la page
  const leaked = Object.keys(sandbox).filter(
    (k) => !["navigator", "Object", "Promise", "Array"].includes(k)
  );
  assert.deepEqual(leaked, [], `Variables globales détectées dans ${profile.id}`);

  if (profile.browserKey === "chrome" || profile.browserKey === "edge") {
    assert.ok(nav.userAgentData, `userAgentData manquant pour ${profile.id}`);
    const high = await nav.userAgentData.getHighEntropyValues([
      "architecture",
      "platformVersion",
      "uaFullVersion",
    ]);
    assert.equal(high.architecture, "arm");
    assert.equal(high.uaFullVersion, `${profile.version}.0.0.0`);
  } else {
    assert.equal(nav.userAgentData, undefined);
  }
}

console.log("✓ Tous les tests ont réussi (12 choix, 21 profils, 5 500 rotations vérifiées).");
