#!/usr/bin/env node
/**
 * Zero-dependency verification suite:
 *  - manifest.json schema and catalog integrity
 *  - 12 browser/version slots and 21 generated static profiles
 *  - 5,000 consecutive rotations with zero repeats and balanced browser distribution
 *  - isolated VM execution of every profiles/*.js script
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

assert.equal(manifest.manifest_version, 3, "manifest_version must be 3");
assert.equal(catalog.SLOTS.length, 12, "Expected 12 browser/version slots");
assert.equal(catalog.PROFILES.length, 21, "Expected 21 realistic OS profiles");
assert.equal(catalog.ROTATION_INTERVAL_MS, 24 * 60 * 60 * 1000, "Interval must be 24h");

for (const profile of catalog.PROFILES) {
  const fullPath = path.join(rootDir, profile.scriptFile);
  assert.ok(fs.existsSync(fullPath), `Missing file: ${profile.scriptFile}`);
  if (profile.browserKey === "safari") {
    assert.equal(profile.osKey, "macos", "Safari must only target macOS");
  }
}

let current = null;
const browserCounts = { chrome: 0, edge: 0, firefox: 0, safari: 0 };
for (let i = 0; i < 5000; i++) {
  const next = catalog.pickRandomProfile(current ? current.id : null, ["macos", "linux-arm"]);
  if (current) {
    assert.notEqual(next.id, current.id, "Repeated profile ID");
    assert.notEqual(next.ua, current.ua, "Repeated User-Agent string");
    assert.notEqual(next.slotId, current.slotId, "Repeated browser/version slot");
  }
  browserCounts[next.browserKey]++;
  current = next;
}

for (const [browser, count] of Object.entries(browserCounts)) {
  const pct = (count / 5000) * 100;
  assert.ok(pct > 21 && pct < 29, `Unbalanced distribution for ${browser}: ${pct.toFixed(1)}%`);
}

let armCurrent = null;
for (let i = 0; i < 500; i++) {
  const next = catalog.pickRandomProfile(armCurrent ? armCurrent.id : null, ["linux-arm"]);
  assert.equal(next.osKey, "linux-arm");
  assert.notEqual(next.browserKey, "safari");
  if (armCurrent) assert.notEqual(next.ua, armCurrent.ua);
  armCurrent = next;
}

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

  const leaked = Object.keys(sandbox).filter(
    (k) => !["navigator", "Object", "Promise", "Array"].includes(k)
  );
  assert.deepEqual(leaked, [], `Leaked globals in ${profile.id}`);

  if (profile.browserKey === "chrome" || profile.browserKey === "edge") {
    assert.ok(nav.userAgentData, `Missing userAgentData for ${profile.id}`);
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

console.log("All tests passed (12 slots, 21 profiles, 5,500 rotations verified).");
