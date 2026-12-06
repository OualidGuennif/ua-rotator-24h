# UA Rotator 24h

[![Update Browser Versions](https://github.com/OualidGuennif/ua-rotator-24h/actions/workflows/auto-update.yml/badge.svg?branch=main)](https://github.com/OualidGuennif/ua-rotator-24h/actions/workflows/auto-update.yml)
![Firefox](https://img.shields.io/badge/firefox-140%2B-ff7139)
![Manifest V3](https://img.shields.io/badge/manifest-v3-4f46e5)
![Offline](https://img.shields.io/badge/runtime-100%25%20offline-0abf53)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A small, zero-dependency Firefox extension that rotates your User-Agent at least once every 24 hours without breaking web browsing.

Every rotation picks uniformly from the latest 3 stable versions of Chrome, Edge, Firefox, and Safari across macOS and Linux ARM (`aarch64`), never repeats the previous identity, and keeps HTTP `User-Agent` headers synchronized with JavaScript `navigator.*` properties from `document_start`. The extension runs completely offline with no telemetry and declares `data_collection_permissions: ["none"]`.

[Install](#install) · [Browser pool](#browser-pool) · [How it works](#how-it-works) · [Development](#development)

## Install

Install from [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/ua-rotator-24h/), or load it locally from source:

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Click **Load Temporary Add-on...** and select `manifest.json`.

> If `privacy.resistFingerprinting` is enabled in `about:config`, Firefox overrides JavaScript-side User-Agent reporting. Keep it at its default (`false`) for consistent HTTP and JS detection.

## Browser pool

Four browsers times their latest three stable releases give 12 balanced slots. Safari is always paired with macOS so no impossible browser/OS combination is ever sent.

| Browser | Active versions | Platforms | Version source |
| --- | --- | --- | --- |
| Chrome | `159`, `158`, `157` | macOS, Linux ARM | Google VersionHistory API |
| Edge | `158`, `157`, `156` | macOS, Linux ARM | Microsoft EdgeUpdates API |
| Firefox | `161`, `160`, `159` | macOS, Linux ARM | Mozilla Product-Details API |
| Safari | `27.2`, `27.1`, `27.0` | macOS | MDN `browser-compat-data` |

Versions are checked weekly in CI and validated against regressions before updating the static profiles.

## How it works

- **Strict 24h ceiling.** Rotation is checked via an exact expiry alarm, a 15-minute watchdog alarm, browser startup, and synchronously inside `webRequest.onBeforeSendHeaders` before any request leaves the browser.
- **HTTP and JS parity.** Outgoing `User-Agent` headers are rewritten in `background.js`. Matching `navigator.userAgent`, `appVersion`, `platform`, `vendor`, `oscpu`, and `userAgentData` getters are injected synchronously at `document_start` in `world: "MAIN"` from static files in `profiles/`.
- **Per-site exclusions.** Any site that prefers your native Firefox User-Agent can be excluded in one click from the toolbar popup. Protected Mozilla domains (`addons.mozilla.org`, `accounts.firefox.com`) are always excluded.
- **No runtime network calls.** Zero third-party dependencies, no bundling or minification, no `eval`, and no external requests from the extension.

## Development

Requires Node.js 22+ and `zip`.

```bash
# Refresh the latest 3 versions per browser from upstream release APIs
node scripts/update-versions.mjs

# Run verification tests (catalog integrity, 5,500 rotations, VM profile checks)
node scripts/test.mjs

# Package dist/ua-rotator-24h.xpi
./scripts/build-xpi.sh
```

## License

[MIT](LICENSE)
