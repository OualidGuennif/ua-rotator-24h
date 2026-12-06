/**
 * UA Rotator 24h — User-Agent catalog (single source of truth).
 *
 * 4 browsers x latest 3 stable versions = 12 browser/version slots.
 * Supported platforms: macOS and Linux ARM (aarch64).
 * Safari is strictly paired with macOS so no impossible UA string is ever sent.
 *
 * Versions are updated via: node scripts/update-versions.mjs
 */
(function (root) {
  "use strict";

  const ROTATION_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours

  // Latest 3 stable versions per browser (maintained by scripts/update-versions.mjs)
  // BEGIN_VERSIONS
  const BROWSER_VERSIONS = {
    "chrome": ["159", "158", "157"],
    "edge": ["158", "157", "156"],
    "firefox": ["161", "160", "159"],
    "safari": ["27.2", "27.1", "27.0"]
  };
  // END_VERSIONS

  const BROWSER_META = {
    chrome: { label: "Chrome", short: "CR", color: "#4285F4", supportsLinuxArm: true },
    edge: { label: "Edge", short: "ED", color: "#0078D7", supportsLinuxArm: true },
    firefox: { label: "Firefox", short: "FF", color: "#FF7139", supportsLinuxArm: true },
    safari: { label: "Safari", short: "SF", color: "#0FB5EE", supportsLinuxArm: false },
  };

  const OS_META = {
    macos: {
      id: "macos",
      label: "macOS",
      short: "mac",
      platform: "MacIntel",
      chPlatform: "macOS",
      chPlatformVersion: "15.5.0",
      chArchitecture: "arm",
      firefoxOscpu: "Intel Mac OS X 10.15",
      firefoxAppVersion: "5.0 (Macintosh)",
    },
    "linux-arm": {
      id: "linux-arm",
      label: "Linux ARM",
      short: "arm",
      platform: "Linux aarch64",
      chPlatform: "Linux",
      chPlatformVersion: "6.12.0",
      chArchitecture: "arm",
      firefoxOscpu: "Linux aarch64",
      firefoxAppVersion: "5.0 (X11)",
    },
  };

  function buildUserAgent(browserKey, version, osKey) {
    const isMac = osKey === "macos";

    if (browserKey === "chrome") {
      const osToken = isMac ? "Macintosh; Intel Mac OS X 10_15_7" : "X11; Linux aarch64";
      return `Mozilla/5.0 (${osToken}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`;
    }

    if (browserKey === "edge") {
      const osToken = isMac ? "Macintosh; Intel Mac OS X 10_15_7" : "X11; Linux aarch64";
      return `Mozilla/5.0 (${osToken}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36 Edg/${version}.0.0.0`;
    }

    if (browserKey === "firefox") {
      const osToken = isMac ? "Macintosh; Intel Mac OS X 10.15" : "X11; Linux aarch64";
      return `Mozilla/5.0 (${osToken}; rv:${version}.0) Gecko/20100101 Firefox/${version}.0`;
    }

    if (browserKey === "safari") {
      return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Safari/605.1.15`;
    }

    throw new Error(`Unknown browser: ${browserKey}`);
  }

  function buildProfile(browserKey, version, osKey) {
    const browser = BROWSER_META[browserKey];
    const os = OS_META[osKey];
    const ua = buildUserAgent(browserKey, version, osKey);
    const safeVersion = version.replace(/\./g, "_");
    const id = `${browserKey}-${safeVersion}-${osKey}`;

    let vendor = "";
    if (browserKey === "chrome" || browserKey === "edge") {
      vendor = "Google Inc.";
    } else if (browserKey === "safari") {
      vendor = "Apple Computer, Inc.";
    }

    const appVersion =
      browserKey === "firefox"
        ? os.firefoxAppVersion
        : ua.replace(/^Mozilla\//, "");

    const oscpu = browserKey === "firefox" ? os.firefoxOscpu : null;

    let uaData = null;
    if (browserKey === "chrome" || browserKey === "edge") {
      const brandName = browserKey === "chrome" ? "Google Chrome" : "Microsoft Edge";
      const fullVersion = `${version}.0.0.0`;
      uaData = {
        brands: [
          { brand: "Chromium", version },
          { brand: brandName, version },
          { brand: "Not_A Brand", version: "24" },
        ],
        fullVersionList: [
          { brand: "Chromium", version: fullVersion },
          { brand: brandName, version: fullVersion },
          { brand: "Not_A Brand", version: "24.0.0.0" },
        ],
        mobile: false,
        platform: os.chPlatform,
        platformVersion: os.chPlatformVersion,
        architecture: os.chArchitecture,
        bitness: "64",
        model: "",
        uaFullVersion: fullVersion,
        wow64: false,
      };
    }

    return {
      id,
      slotId: `${browserKey}-${version}`,
      browserKey,
      browserLabel: browser.label,
      browserShort: browser.short,
      color: browser.color,
      version,
      osKey,
      osLabel: os.label,
      osShort: os.short,
      ua,
      appVersion,
      platform: os.platform,
      vendor,
      oscpu,
      uaData,
      scriptFile: `profiles/${id}.js`,
    };
  }

  // Build the 12 browser/version slots and all valid OS profiles
  const SLOTS = [];
  const PROFILES = [];
  const PROFILES_BY_ID = Object.create(null);

  for (const browserKey of Object.keys(BROWSER_VERSIONS)) {
    const meta = BROWSER_META[browserKey];
    const osKeys = meta.supportsLinuxArm ? ["macos", "linux-arm"] : ["macos"];

    for (const version of BROWSER_VERSIONS[browserKey]) {
      const slotProfiles = [];
      for (const osKey of osKeys) {
        const profile = buildProfile(browserKey, version, osKey);
        PROFILES.push(profile);
        PROFILES_BY_ID[profile.id] = profile;
        slotProfiles.push(profile);
      }
      SLOTS.push({
        slotId: `${browserKey}-${version}`,
        browserKey,
        browserLabel: meta.label,
        version,
        profiles: slotProfiles,
      });
    }
  }

  function secureRandomInt(max) {
    if (max <= 1) return 0;
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const arr = new Uint32Array(1);
      const limit = Math.floor(0x100000000 / max) * max;
      let val;
      do {
        crypto.getRandomValues(arr);
        val = arr[0];
      } while (val >= limit);
      return val % max;
    }
    return Math.floor(Math.random() * max);
  }

  /**
   * Picks uniformly across eligible browser/version slots, then picks a compatible
   * enabled OS, guaranteeing a strictly different User-Agent than the active one.
   */
  function pickRandomProfile(currentProfileId, enabledOSes) {
    const allowedOS = new Set(
      Array.isArray(enabledOSes) && enabledOSes.length > 0
        ? enabledOSes
        : ["macos", "linux-arm"]
    );
    const currentProfile = currentProfileId ? PROFILES_BY_ID[currentProfileId] : null;
    const currentUa = currentProfile ? currentProfile.ua : null;

    const eligibleSlots = [];
    for (const slot of SLOTS) {
      const candidates = slot.profiles.filter(
        (p) => allowedOS.has(p.osKey) && p.id !== currentProfileId && p.ua !== currentUa
      );
      if (candidates.length > 0) {
        eligibleSlots.push({ slot, candidates });
      }
    }

    if (eligibleSlots.length > 0) {
      const differentSlots = currentProfile
        ? eligibleSlots.filter((entry) => entry.slot.slotId !== currentProfile.slotId)
        : eligibleSlots;
      const pool = differentSlots.length > 0 ? differentSlots : eligibleSlots;
      const chosenSlot = pool[secureRandomInt(pool.length)];
      return chosenSlot.candidates[secureRandomInt(chosenSlot.candidates.length)];
    }

    const fallback = PROFILES.filter((p) => allowedOS.has(p.osKey));
    return fallback[0] || PROFILES[0];
  }

  function getProfileById(id) {
    return PROFILES_BY_ID[id] || null;
  }

  const api = {
    ROTATION_INTERVAL_MS,
    BROWSER_VERSIONS,
    BROWSER_META,
    OS_META,
    SLOTS,
    PROFILES,
    PROFILES_BY_ID,
    pickRandomProfile,
    getProfileById,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.UACatalog = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self);
