(function () {
  "use strict";

  const ROTATION_MS = 24 * 60 * 60 * 1000;

  const els = {
    statusSubtitle: document.getElementById("statusSubtitle"),
    globalToggle: document.getElementById("globalToggle"),
    permissionBanner: document.getElementById("permissionBanner"),
    grantPermBtn: document.getElementById("grantPermBtn"),
    activeCard: document.getElementById("activeCard"),
    browserDot: document.getElementById("browserDot"),
    browserName: document.getElementById("browserName"),
    osBadge: document.getElementById("osBadge"),
    countdownText: document.getElementById("countdownText"),
    progressFill: document.getElementById("progressFill"),
    uaText: document.getElementById("uaText"),
    copyUaBtn: document.getElementById("copyUaBtn"),
    rotateBtn: document.getElementById("rotateBtn"),
    siteCard: document.getElementById("siteCard"),
    siteHost: document.getElementById("siteHost"),
    toggleSiteBtn: document.getElementById("toggleSiteBtn"),
    osMacos: document.getElementById("osMacos"),
    osLinuxArm: document.getElementById("osLinuxArm"),
    osHint: document.getElementById("osHint"),
    poolCount: document.getElementById("poolCount"),
    poolGrid: document.getElementById("poolGrid"),
    excludedCount: document.getElementById("excludedCount"),
    excludedList: document.getElementById("excludedList"),
  };

  let currentData = null;
  let timerHandle = null;

  function formatRemaining(ms) {
    const clamped = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(clamped / 3600);
    const minutes = Math.floor((clamped % 3600) / 60);
    const seconds = clamped % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }

  function updateCountdown() {
    if (!currentData || !currentData.state) return;
    const { state } = currentData;
    const remaining = state.expiresAt - Date.now();

    if (remaining <= 0) {
      els.countdownText.textContent = "Rotation…";
      els.progressFill.style.width = "0%";
      loadState();
      return;
    }

    els.countdownText.textContent = formatRemaining(remaining);
    const pct = Math.max(0, Math.min(100, (remaining / ROTATION_MS) * 100));
    els.progressFill.style.width = `${pct.toFixed(1)}%`;
  }

  function renderPool(slots, state, profile) {
    els.poolGrid.textContent = "";
    const allowedOS = new Set(state.enabledOSes || []);
    let activeChoices = 0;

    for (const slot of slots) {
      const compatible = slot.oses.some((os) => allowedOS.has(os));
      if (compatible) activeChoices++;

      const item = document.createElement("div");
      item.className = "pool-item";
      if (profile && profile.slotId === slot.slotId) {
        item.classList.add("is-active");
      }
      if (!compatible) {
        item.classList.add("is-disabled");
      }

      const label = document.createElement("span");
      label.textContent = `${slot.browserLabel} ${slot.version}`;
      const tag = document.createElement("span");
      tag.textContent = slot.browserKey === "safari" ? "mac" : "mac/arm";
      tag.style.fontSize = "10px";
      tag.style.opacity = "0.7";

      item.appendChild(label);
      item.appendChild(tag);
      els.poolGrid.appendChild(item);
    }

    els.poolCount.textContent = String(activeChoices);
  }

  function renderExcludedHosts(excludedHosts) {
    els.excludedList.textContent = "";
    const list = Array.isArray(excludedHosts) ? excludedHosts : [];
    els.excludedCount.textContent = String(list.length);

    if (list.length === 0) {
      const empty = document.createElement("p");
      empty.className = "excluded-empty";
      empty.textContent = "Aucun site exclu pour le moment.";
      els.excludedList.appendChild(empty);
      return;
    }

    for (const host of list) {
      const row = document.createElement("div");
      row.className = "excluded-row";

      const span = document.createElement("span");
      span.textContent = host;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "remove-btn";
      btn.title = `Réactiver sur ${host}`;
      btn.textContent = "×";
      btn.addEventListener("click", async () => {
        await browser.runtime.sendMessage({ type: "REMOVE_EXCLUDED_HOST", host });
        await loadState();
      });

      row.appendChild(span);
      row.appendChild(btn);
      els.excludedList.appendChild(row);
    }
  }

  function render(data) {
    currentData = data;
    const { state, profile } = data;

    // Permission banner
    els.permissionBanner.classList.toggle("hidden", Boolean(data.hasHostPermission));

    // Global state
    els.globalToggle.checked = state.enabled;
    els.activeCard.classList.toggle("paused", !state.enabled);
    els.statusSubtitle.textContent = state.enabled
      ? "Actif · rotation auto toutes les 24h"
      : "En pause · User-Agent Firefox réel";

    // Profile card
    if (profile) {
      els.browserDot.style.background = profile.color;
      els.browserName.textContent = `${profile.browserLabel} ${profile.version}`;
      els.osBadge.textContent = profile.osLabel;
      els.uaText.textContent = profile.ua;
    }

    // Active tab exclusion card
    if (data.activeTabHost && !data.activeTabProtected) {
      els.siteCard.classList.remove("hidden");
      els.siteHost.textContent = data.activeTabHost;
      if (data.activeTabExcluded) {
        els.toggleSiteBtn.textContent = "Réactiver ici";
        els.toggleSiteBtn.className = "btn btn-sm btn-primary";
      } else {
        els.toggleSiteBtn.textContent = "Exclure ce site";
        els.toggleSiteBtn.className = "btn btn-sm btn-secondary";
      }
    } else {
      els.siteCard.classList.add("hidden");
    }

    // OS checkboxes
    const osSet = new Set(state.enabledOSes || []);
    els.osMacos.checked = osSet.has("macos");
    els.osLinuxArm.checked = osSet.has("linux-arm");
    if (!osSet.has("macos")) {
      els.osHint.textContent =
        "Mode Linux ARM seul : Safari est temporairement mis de côté (9 choix actifs).";
    } else {
      els.osHint.textContent =
        "Safari est toujours associé à macOS pour rester réaliste (12 choix actifs).";
    }

    renderPool(data.slots || [], state, profile);
    renderExcludedHosts(state.excludedHosts);
    updateCountdown();
  }

  async function loadState() {
    const data = await browser.runtime.sendMessage({ type: "GET_STATE" });
    if (data) render(data);
  }

  // Events
  els.globalToggle.addEventListener("change", async () => {
    await browser.runtime.sendMessage({
      type: "SET_ENABLED",
      enabled: els.globalToggle.checked,
    });
    await loadState();
  });

  els.rotateBtn.addEventListener("click", async () => {
    els.rotateBtn.disabled = true;
    try {
      await browser.runtime.sendMessage({ type: "ROTATE_NOW" });
      await loadState();
    } finally {
      els.rotateBtn.disabled = false;
    }
  });

  els.copyUaBtn.addEventListener("click", async () => {
    if (!currentData || !currentData.profile) return;
    try {
      await navigator.clipboard.writeText(currentData.profile.ua);
      els.copyUaBtn.textContent = "Copié !";
      setTimeout(() => {
        els.copyUaBtn.textContent = "Copier";
      }, 1400);
    } catch (_) {}
  });

  els.toggleSiteBtn.addEventListener("click", async () => {
    if (!currentData || !currentData.activeTabHost) return;
    await browser.runtime.sendMessage({
      type: "TOGGLE_EXCLUDE_HOST",
      host: currentData.activeTabHost,
      reloadTabId: currentData.activeTabId,
    });
    await loadState();
  });

  async function handleOsChange(changedCheckbox) {
    const selected = [];
    if (els.osMacos.checked) selected.push("macos");
    if (els.osLinuxArm.checked) selected.push("linux-arm");

    if (selected.length === 0) {
      // Empêche de tout décocher
      changedCheckbox.checked = true;
      return;
    }

    await browser.runtime.sendMessage({
      type: "SET_ENABLED_OSES",
      enabledOSes: selected,
    });
    await loadState();
  }

  els.osMacos.addEventListener("change", () => handleOsChange(els.osMacos));
  els.osLinuxArm.addEventListener("change", () => handleOsChange(els.osLinuxArm));

  els.grantPermBtn.addEventListener("click", async () => {
    await browser.permissions.request({
      origins: ["http://*/*", "https://*/*"],
    });
    await loadState();
  });

  // Boot
  loadState();
  timerHandle = setInterval(updateCountdown, 1000);
  window.addEventListener("unload", () => {
    if (timerHandle) clearInterval(timerHandle);
  });
})();
