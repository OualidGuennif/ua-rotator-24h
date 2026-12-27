#!/usr/bin/env node
/**
 * Runs background.js in an isolated VM with a fake Firefox and checks what leaves the browser:
 *  - an identity of 24 hours or more is replaced before the request leaves, after a cold start too (REQ-002)
 *  - three Mozilla sites and the sites the user excludes see the real browser (REQ-005)
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = createRequire(import.meta.url)(path.join(rootDir, "data", "catalog.js"));
const source = fs.readFileSync(path.join(rootDir, "background.js"), "utf8");
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2027, 0, 1);
const REAL = "Mozilla/5.0 (the real Firefox)";

/** Starts the background script on a stored state, as Firefox does after it was put to sleep. */
function start(stored) {
  const clock = { now: NOW };
  const listeners = {};
  const storage = stored ? { uaRotatorState: structuredClone(stored) } : {};
  let registered = [];
  const event = (name) => ({ addListener: (listener) => (listeners[name] = listener) });
  const browser = {
    storage: {
      local: {
        get: async (key) => ({ [key]: storage[key] }),
        set: async (values) => void Object.assign(storage, structuredClone(values)),
      },
    },
    alarms: { clear: async () => true, create() {}, onAlarm: event("alarm") },
    action: {
      async setBadgeText() {},
      async setBadgeBackgroundColor() {},
      async setBadgeTextColor() {},
      async setTitle() {},
    },
    scripting: {
      unregisterContentScripts: async () => void (registered = []),
      registerContentScripts: async (scripts) => void (registered = structuredClone(scripts)),
    },
    webRequest: { onBeforeSendHeaders: event("request") },
    runtime: { onInstalled: event("installed"), onStartup: event("startup"), onMessage: event("message") },
    permissions: { contains: async () => true },
    tabs: { query: async () => [] },
  };
  class FakeDate extends Date {
    static now() {
      return clock.now;
    }
  }
  const timers = { setTimeout, clearTimeout };
  vm.runInNewContext(source, { browser, UACatalog: catalog, URL, console, Date: FakeDate, ...timers });
  return {
    clock,
    storage,
    listeners,
    scripts: () => registered,
    /** The User-Agent that leaves for this address. */
    async sent(url, from = {}) {
      const requestHeaders = [{ name: "Accept", value: "*/*" }, { name: "User-Agent", value: REAL }];
      const answer = await listeners.request({ url, ...from, requestHeaders });
      return (answer.requestHeaders ?? requestHeaders).find((header) => header.name === "User-Agent").value;
    },
  };
}

const profile = catalog.PROFILES[0];
const stateAged = (age, more = {}) => ({
  enabled: true,
  currentProfileId: profile.id,
  startedAt: NOW - age,
  expiresAt: NOW - age + DAY,
  enabledOSes: ["macos", "linux-arm"],
  excludedHosts: [],
  history: [],
  ...more,
});

// An identity younger than 24 hours is kept.
assert.equal(await start(stateAged(DAY - 1)).sent("https://example.com/"), profile.ua);

// Cold start: the very first request already carries a new identity, at 24 hours exactly and later.
for (const age of [DAY, DAY + 1, 40 * DAY]) {
  const firefox = start(stateAged(age));
  const ua = await firefox.sent("https://example.com/");
  assert.notEqual(ua, profile.ua, "the expired identity left the browser");
  assert.notEqual(ua, REAL, "no identity was chosen");
  assert.ok(catalog.PROFILES.some((one) => one.ua === ua));
  assert.equal(firefox.storage.uaRotatorState.startedAt, NOW, "the new identity is kept");
  assert.equal(await firefox.sent("https://example.com/next"), ua, "and used again");
}

// A stored expiry that lies further away does not lengthen the 24 hours.
const stretched = start(stateAged(DAY, { expiresAt: NOW + 5 * DAY }));
assert.notEqual(await stretched.sent("https://example.com/"), profile.ua);

// Already awake: 24 hours later, the request waits for the new identity.
const awake = start(stateAged(0));
assert.equal(await awake.sent("https://example.com/"), profile.ua);
awake.clock.now = NOW + DAY;
assert.notEqual(await awake.sent("https://example.com/"), profile.ua);

// Requests that leave together at that moment share one new identity.
const crowd = start(stateAged(DAY));
const together = await Promise.all(["a", "b", "c"].map((name) => crowd.sent(`https://${name}.example/`)));
assert.equal(new Set(together).size, 1);

// Three Mozilla sites, the user's own list, and the subdomains of both keep the real header.
const excluding = start(stateAged(0, { excludedHosts: ["bank.example"] }));
const kept = ["addons.mozilla.org", "accounts.firefox.com", "addons.cdn.mozilla.net", "bank.example"];
for (const host of kept) {
  for (const name of [host, `www.${host}`]) {
    assert.equal(await excluding.sent(`https://${name}/page`), REAL, name);
    assert.equal(await excluding.sent("https://cdn.example/x.js", { documentUrl: `https://${name}/` }), REAL, `a file of ${name}`);
  }
}
for (const name of ["mozilla.org", "notbank.example", "bank.example.evil.example"]) {
  assert.equal(await excluding.sent(`https://${name}/`), profile.ua, name);
}

// The page script skips the same sites, on every page it is registered for.
await excluding.listeners.startup();
const [script] = excluding.scripts();
assert.equal(excluding.scripts().length, 1);
assert.deepEqual(script.js, [profile.scriptFile]);
for (const host of kept) {
  assert.ok(script.excludeMatches.includes(`*://${host}/*`), host);
  assert.ok(script.excludeMatches.includes(`*://*.${host}/*`), `subdomains of ${host}`);
}
assert.equal(script.excludeMatches.length, 2 * kept.length);

// Switched off, the extension leaves everything as Firefox wrote it.
assert.equal(await start(stateAged(0, { enabled: false })).sent("https://example.com/"), REAL);

console.log("Background tests passed (24 hours, cold start, excluded sites).");
