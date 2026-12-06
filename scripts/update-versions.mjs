#!/usr/bin/env node
/**
 * Met à jour automatiquement les 3 dernières versions stables de :
 *   - Chrome  (API officielle Google VersionHistory)
 *   - Edge    (API officielle Microsoft EdgeUpdates)
 *   - Firefox (API officielle Mozilla Product-Details)
 *   - Safari  (dépôt officiel MDN browser-compat-data)
 *
 * Aucune dépendance externe : uniquement Node.js natif (fetch + fs).
 * Utilisation :
 *   node scripts/update-versions.mjs
 *   node scripts/update-versions.mjs --bump-manifest
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const catalogPath = path.join(rootDir, "data", "catalog.js");
const manifestPath = path.join(rootDir, "manifest.json");
const bumpManifest = process.argv.includes("--bump-manifest");

const MAJOR_RE = /^\d{2,4}$/;
const SAFARI_RE = /^\d{1,3}\.\d{1,2}$/;

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} sur ${url}`);
  }
  return res.json();
}

function compareSemver(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function fetchChromeVersions() {
  const data = await fetchJson(
    "https://versionhistory.googleapis.com/v1/chrome/platforms/mac/channels/stable/versions?pageSize=40"
  );
  const majors = Array.from(
    new Set(
      (data.versions || [])
        .map((v) => String(v.version || "").split(".")[0])
        .filter((m) => MAJOR_RE.test(m))
    )
  ).sort((a, b) => Number(b) - Number(a));

  return majors.slice(0, 3);
}

async function fetchEdgeVersions() {
  const products = await fetchJson(
    "https://edgeupdates.microsoft.com/api/products?view=enterprise"
  );
  const stable = (products || []).find((p) => p.Product === "Stable");
  if (!stable || !Array.isArray(stable.Releases)) {
    throw new Error("Canal Stable introuvable dans l'API Edge");
  }
  const majors = Array.from(
    new Set(
      stable.Releases
        .map((r) => String(r.ProductVersion || "").split(".")[0])
        .filter((m) => MAJOR_RE.test(m))
    )
  ).sort((a, b) => Number(b) - Number(a));

  return majors.slice(0, 3);
}

async function fetchFirefoxVersions() {
  const data = await fetchJson(
    "https://product-details.mozilla.org/1.0/firefox_versions.json"
  );
  const latestMajor = String(data.LATEST_FIREFOX_VERSION || "").split(".")[0];
  if (!MAJOR_RE.test(latestMajor)) {
    throw new Error(`Version Firefox invalide : ${data.LATEST_FIREFOX_VERSION}`);
  }
  const n = Number(latestMajor);
  return [String(n), String(n - 1), String(n - 2)];
}

async function fetchSafariVersions() {
  const data = await fetchJson(
    "https://raw.githubusercontent.com/mdn/browser-compat-data/main/browsers/safari.json"
  );
  const releases = data?.browsers?.safari?.releases;
  if (!releases || typeof releases !== "object") {
    throw new Error("Données Safari introuvables dans MDN browser-compat-data");
  }

  const versions = Object.entries(releases)
    .filter(([, info]) => (info.status === "current" || info.status === "retired") && info.release_date)
    .sort((a, b) => b[1].release_date.localeCompare(a[1].release_date))
    .map(([ver]) => (ver.includes(".") ? ver : `${ver}.0`))
    .filter((ver) => SAFARI_RE.test(ver));

  return Array.from(new Set(versions)).slice(0, 3);
}

function validateVersions(browser, nextList, prevList) {
  const re = browser === "safari" ? SAFARI_RE : MAJOR_RE;
  if (!Array.isArray(nextList) || nextList.length !== 3) {
    throw new Error(`${browser} : 3 versions attendues, reçu ${JSON.stringify(nextList)}`);
  }
  for (const v of nextList) {
    if (typeof v !== "string" || !re.test(v)) {
      throw new Error(`${browser} : format de version invalide (${v})`);
    }
  }
  // Protection anti-régression : refuse de revenir en arrière par rapport à la version la plus récente
  if (prevList && prevList[0] && compareSemver(nextList[0], prevList[0]) < 0) {
    throw new Error(
      `${browser} : régression détectée (${nextList[0]} < ${prevList[0]}), mise à jour annulée`
    );
  }
}

function bumpPatchVersion(versionStr) {
  const parts = versionStr.split(".").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error(`Version manifest.json invalide : ${versionStr}`);
  }
  parts[2] += 1;
  return parts.join(".");
}

async function main() {
  const currentCatalog = require(catalogPath);
  const prevVersions = currentCatalog.BROWSER_VERSIONS;

  const [chrome, edge, firefox, safari] = await Promise.all([
    fetchChromeVersions(),
    fetchEdgeVersions(),
    fetchFirefoxVersions(),
    fetchSafariVersions(),
  ]);

  const nextVersions = { chrome, edge, firefox, safari };

  for (const browser of ["chrome", "edge", "firefox", "safari"]) {
    validateVersions(browser, nextVersions[browser], prevVersions[browser]);
  }

  const changed = JSON.stringify(prevVersions) !== JSON.stringify(nextVersions);
  if (!changed) {
    console.log("✓ Toutes les versions sont déjà à jour :", JSON.stringify(nextVersions));
    return;
  }

  // Mise à jour propre du bloc BEGIN_VERSIONS ... END_VERSIONS dans data/catalog.js
  const rawCatalog = fs.readFileSync(catalogPath, "utf8");
  const blockRe = /\/\/ BEGIN_VERSIONS[\s\S]*?\/\/ END_VERSIONS/;
  if (!blockRe.test(rawCatalog)) {
    throw new Error("Marqueurs BEGIN_VERSIONS / END_VERSIONS introuvables dans data/catalog.js");
  }

  const formattedBlock = [
    "// BEGIN_VERSIONS",
    "  const BROWSER_VERSIONS = {",
    `    "chrome": ${JSON.stringify(nextVersions.chrome)},`,
    `    "edge": ${JSON.stringify(nextVersions.edge)},`,
    `    "firefox": ${JSON.stringify(nextVersions.firefox)},`,
    `    "safari": ${JSON.stringify(nextVersions.safari)}`,
    "  };",
    "  // END_VERSIONS",
  ].join("\n");

  fs.writeFileSync(catalogPath, rawCatalog.replace(blockRe, formattedBlock), "utf8");

  // Régénère les 21 scripts statiques de profils
  execFileSync(process.execPath, [path.join(__dirname, "generate-profiles.mjs")], {
    stdio: "inherit",
  });

  if (bumpManifest) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    manifest.version = bumpPatchVersion(manifest.version);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
    console.log(`✓ Version de manifest.json incrémentée → ${manifest.version}`);
  }

  console.log("✓ Nouvelles versions appliquées :", JSON.stringify(nextVersions));
}

main().catch((err) => {
  console.error("✗ Échec mise à jour des versions :", err.message);
  process.exit(1);
});
