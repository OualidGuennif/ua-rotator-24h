/**
 * UA Rotator 24h — Background engine (Firefox Manifest V3).
 *
 * Guarantees:
 *  - No User-Agent is kept longer than 24h (enforced via exact alarm, 15m watchdog,
 *    browser startup, popup open, and synchronously before every outgoing HTTP request).
 *  - No User-Agent is selected twice in a row.
 *  - Outgoing HTTP User-Agent headers and JS navigator.* properties stay synchronized
 *    via static MAIN-world scripts registered at document_start.
 *  - Per-site exclusion list keeps sensitive sites on the real Firefox User-Agent.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "uaRotatorState";
  const CONTENT_SCRIPT_ID = "ua-rotator-main-world";
  const ALARM_EXACT = "ua-rotator-exact-expiry";
  const ALARM_WATCHDOG = "ua-rotator-watchdog";

  // Protected Mozilla domains are always excluded
  const PROTECTED_HOSTS = [
    "addons.mozilla.org",
    "accounts.firefox.com",
    "addons.cdn.mozilla.net",
  ];

  const DEFAULT_OSES = ["macos", "linux-arm"];

  let cachedState = null;
  let initOrRotatePromise = null;
  let scriptSyncChain = Promise.resolve();

  function normalizeHost(rawHost) {
    if (!rawHost || typeof rawHost !== "string") return null;
    const cleaned = rawHost.trim().toLowerCase().replace(/^\.+|\.+$/g, "");
    if (!cleaned || cleaned.includes("/") || cleaned.includes(" ")) return null;
    return cleaned;
  }

  function extractHostname(url) {
    if (!url || typeof url !== "string") return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return parsed.hostname.toLowerCase();
    } catch (_) {
      return null;
    }
  }

  function hostMatchesList(hostname, list) {
    if (!hostname) return false;
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      if (hostname === entry || hostname.endsWith("." + entry)) {
        return true;
      }
    }
    return false;
  }

  function isRequestExcluded(details, excludedHosts) {
    const allExcluded =
      excludedHosts && excludedHosts.length > 0
        ? PROTECTED_HOSTS.concat(excludedHosts)
        : PROTECTED_HOSTS;

    const urlsToCheck = [details.url, details.documentUrl, details.originUrl];
    for (let i = 0; i < urlsToCheck.length; i++) {
      const hostname = extractHostname(urlsToCheck[i]);
      if (hostname && hostMatchesList(hostname, allExcluded)) {
        return true;
      }
    }
    return false;
  }

  function buildExcludeMatches(excludedHosts) {
    const allExcluded = Array.from(
      new Set(PROTECTED_HOSTS.concat(excludedHosts || []))
    );
    const patterns = [];
    for (const host of allExcluded) {
      patterns.push(`*://${host}/*`);
      patterns.push(`*://*.${host}/*`);
    }
    return patterns;
  }

  function isStateExpired(state, now = Date.now()) {
    if (!state || !state.currentProfileId) return true;
    const profile = UACatalog.getProfileById(state.currentProfileId);
    if (!profile) return true;
    if (!Array.isArray(state.enabledOSes) || !state.enabledOSes.includes(profile.osKey)) {
      return true;
    }
    if (typeof state.expiresAt !== "number" || now >= state.expiresAt) {
      return true;
    }
    if (
      typeof state.startedAt === "number" &&
      now - state.startedAt >= UACatalog.ROTATION_INTERVAL_MS
    ) {
      return true;
    }
    return false;
  }

  async function saveState(state) {
    cachedState = state;
    await browser.storage.local.set({ [STORAGE_KEY]: state });
  }

  async function scheduleAlarms(state) {
    try {
      await browser.alarms.clear(ALARM_EXACT);
      const when = Math.max(Date.now() + 1000, state.expiresAt);
      browser.alarms.create(ALARM_EXACT, { when });
      browser.alarms.create(ALARM_WATCHDOG, { periodInMinutes: 15 });
    } catch (err) {
      console.error("[UA Rotator] Failed to schedule alarm:", err);
    }
  }

  async function updateBadge(state) {
    try {
      const profile = UACatalog.getProfileById(state.currentProfileId);
      if (!state.enabled || !profile) {
        await browser.action.setBadgeText({ text: "OFF" });
        await browser.action.setBadgeBackgroundColor({ color: "#64748b" });
        await browser.action.setTitle({ title: "UA Rotator 24h — Paused" });
        return;
      }

      await browser.action.setBadgeText({ text: profile.browserShort });
      await browser.action.setBadgeBackgroundColor({ color: profile.color });
      await browser.action.setBadgeTextColor({ color: "#ffffff" });
      await browser.action.setTitle({
        title: `UA Rotator 24h — ${profile.browserLabel} ${profile.version} (${profile.osLabel})`,
      });
    } catch (err) {
      console.error("[UA Rotator] Failed to update badge:", err);
    }
  }

  function syncContentScript(state) {
    scriptSyncChain = scriptSyncChain
      .then(async () => {
        try {
          await browser.scripting.unregisterContentScripts({
            ids: [CONTENT_SCRIPT_ID],
          });
        } catch (_) {
          // Not registered yet
        }

        if (!state.enabled) return;

        const profile = UACatalog.getProfileById(state.currentProfileId);
        if (!profile) return;

        await browser.scripting.registerContentScripts([
          {
            id: CONTENT_SCRIPT_ID,
            matches: ["http://*/*", "https://*/*"],
            excludeMatches: buildExcludeMatches(state.excludedHosts),
            js: [profile.scriptFile],
            runAt: "document_start",
            allFrames: true,
            world: "MAIN",
            persistAcrossSessions: true,
          },
        ]);
      })
      .catch((err) => {
        console.error("[UA Rotator] Failed to sync MAIN-world script:", err);
      });

    return scriptSyncChain;
  }

  async function applyAllSideEffects(state) {
    await Promise.all([
      syncContentScript(state),
      scheduleAlarms(state),
      updateBadge(state),
    ]);
  }

  function createRotatedState(prevState, now = Date.now()) {
    const enabledOSes =
      prevState && Array.isArray(prevState.enabledOSes) && prevState.enabledOSes.length > 0
        ? prevState.enabledOSes.filter((os) => os === "macos" || os === "linux-arm")
        : DEFAULT_OSES.slice();

    const safeOSes = enabledOSes.length > 0 ? enabledOSes : DEFAULT_OSES.slice();
    const prevId = prevState ? prevState.currentProfileId : null;
    const nextProfile = UACatalog.pickRandomProfile(prevId, safeOSes);

    const prevHistory = prevState && Array.isArray(prevState.history) ? prevState.history : [];
    const nextHistory = [{ profileId: nextProfile.id, at: now }, ...prevHistory].slice(0, 8);

    return {
      enabled: prevState && typeof prevState.enabled === "boolean" ? prevState.enabled : true,
      currentProfileId: nextProfile.id,
      startedAt: now,
      expiresAt: now + UACatalog.ROTATION_INTERVAL_MS,
      enabledOSes: safeOSes,
      excludedHosts:
        prevState && Array.isArray(prevState.excludedHosts)
          ? prevState.excludedHosts
          : [],
      history: nextHistory,
    };
  }

  /**
   * Loads persisted state and rotates immediately if expired (> 24h).
   * Concurrent callers share a single promise to prevent double rotations.
   */
  async function ensureFreshState(forceRotate = false) {
    if (initOrRotatePromise) {
      await initOrRotatePromise;
      if (!forceRotate && cachedState && !isStateExpired(cachedState)) {
        return cachedState;
      }
    }

    initOrRotatePromise = (async () => {
      let state = cachedState;
      if (!state) {
        const stored = await browser.storage.local.get(STORAGE_KEY);
        state = stored[STORAGE_KEY] || null;
      }

      const now = Date.now();
      if (forceRotate || isStateExpired(state, now)) {
        state = createRotatedState(state, now);
        await saveState(state);
        await applyAllSideEffects(state);
      } else {
        cachedState = state;
      }

      return state;
    })();

    try {
      return await initOrRotatePromise;
    } finally {
      initOrRotatePromise = null;
    }
  }

  function rewriteHeadersSync(details, state) {
    if (!state || !state.enabled) return {};
    if (isRequestExcluded(details, state.excludedHosts)) return {};

    const profile = UACatalog.getProfileById(state.currentProfileId);
    if (!profile) return {};

    const headers = details.requestHeaders || [];
    let replaced = false;

    for (let i = 0; i < headers.length; i++) {
      if (headers[i].name.toLowerCase() === "user-agent") {
        headers[i].value = profile.ua;
        replaced = true;
        break;
      }
    }

    if (!replaced) {
      headers.push({ name: "User-Agent", value: profile.ua });
    }

    return { requestHeaders: headers };
  }

  // HTTP interception: synchronous fast path when hydrated & unexpired,
  // async fallback on cold wake-up or 24h expiry before sending any request.
  browser.webRequest.onBeforeSendHeaders.addListener(
    (details) => {
      if (cachedState && !isStateExpired(cachedState)) {
        return rewriteHeadersSync(details, cachedState);
      }

      return ensureFreshState(false).then((freshState) =>
        rewriteHeadersSync(details, freshState)
      );
    },
    { urls: ["http://*/*", "https://*/*"] },
    ["blocking", "requestHeaders"]
  );

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_EXACT || alarm.name === ALARM_WATCHDOG) {
      ensureFreshState(false);
    }
  });

  browser.runtime.onInstalled.addListener(async () => {
    const state = await ensureFreshState(false);
    await applyAllSideEffects(state);
  });

  browser.runtime.onStartup.addListener(async () => {
    const state = await ensureFreshState(false);
    await applyAllSideEffects(state);
  });

  ensureFreshState(false).then((state) => {
    updateBadge(state);
    scheduleAlarms(state);
  });

  // Message API for popup UI
  browser.runtime.onMessage.addListener(async (message) => {
    if (!message || !message.type) return;

    if (message.type === "GET_STATE") {
      const state = await ensureFreshState(false);
      const profile = UACatalog.getProfileById(state.currentProfileId);
      const hasHostPermission = await browser.permissions.contains({
        origins: ["http://*/*", "https://*/*"],
      });

      let activeTabHost = null;
      let activeTabId = null;
      try {
        const tabs = await browser.tabs.query({ active: true, currentWindow: true });
        if (tabs[0] && tabs[0].url) {
          activeTabHost = extractHostname(tabs[0].url);
          activeTabId = tabs[0].id;
        }
      } catch (_) {}

      const isProtected = activeTabHost
        ? hostMatchesList(activeTabHost, PROTECTED_HOSTS)
        : false;
      const isExcluded = activeTabHost
        ? hostMatchesList(activeTabHost, state.excludedHosts)
        : false;

      return {
        state,
        profile,
        hasHostPermission,
        activeTabHost,
        activeTabId,
        activeTabProtected: isProtected,
        activeTabExcluded: isExcluded,
        slotsCount: UACatalog.SLOTS.length,
        slots: UACatalog.SLOTS.map((s) => ({
          slotId: s.slotId,
          browserKey: s.browserKey,
          browserLabel: s.browserLabel,
          version: s.version,
          oses: s.profiles.map((p) => p.osKey),
        })),
      };
    }

    if (message.type === "ROTATE_NOW") {
      const state = await ensureFreshState(true);
      return {
        state,
        profile: UACatalog.getProfileById(state.currentProfileId),
      };
    }

    if (message.type === "SET_ENABLED") {
      const state = await ensureFreshState(false);
      const updated = { ...state, enabled: Boolean(message.enabled) };
      await saveState(updated);
      await applyAllSideEffects(updated);
      return {
        state: updated,
        profile: UACatalog.getProfileById(updated.currentProfileId),
      };
    }

    if (message.type === "SET_ENABLED_OSES") {
      const incoming = Array.isArray(message.enabledOSes)
        ? message.enabledOSes.filter((os) => os === "macos" || os === "linux-arm")
        : [];
      if (incoming.length === 0) {
        return { error: "At least one platform (macOS or Linux ARM) must remain enabled." };
      }

      let state = await ensureFreshState(false);
      state = { ...state, enabledOSes: Array.from(new Set(incoming)) };

      const currentProfile = UACatalog.getProfileById(state.currentProfileId);
      if (!currentProfile || !state.enabledOSes.includes(currentProfile.osKey)) {
        state = createRotatedState(state, Date.now());
      }

      await saveState(state);
      await applyAllSideEffects(state);
      return {
        state,
        profile: UACatalog.getProfileById(state.currentProfileId),
      };
    }

    if (message.type === "TOGGLE_EXCLUDE_HOST") {
      const host = normalizeHost(message.host);
      if (!host) return { error: "Invalid hostname." };

      const state = await ensureFreshState(false);
      const exists = state.excludedHosts.includes(host);
      const nextExcluded = exists
        ? state.excludedHosts.filter((h) => h !== host)
        : state.excludedHosts.concat(host).sort();

      const updated = { ...state, excludedHosts: nextExcluded };
      await saveState(updated);
      await syncContentScript(updated);

      if (message.reloadTabId) {
        try {
          await browser.tabs.reload(message.reloadTabId);
        } catch (_) {}
      }

      return {
        state: updated,
        excluded: !exists,
      };
    }

    if (message.type === "REMOVE_EXCLUDED_HOST") {
      const host = normalizeHost(message.host);
      const state = await ensureFreshState(false);
      const updated = {
        ...state,
        excludedHosts: state.excludedHosts.filter((h) => h !== host),
      };
      await saveState(updated);
      await syncContentScript(updated);
      return { state: updated };
    }
  });
})();
