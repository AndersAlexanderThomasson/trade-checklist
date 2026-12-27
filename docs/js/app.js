(() => {
  "use strict";

  const APP_VERSION = "1.0.0";
  const SCHEMA_VERSION = 1;
  const STORAGE_CHECKS = "trade-checklist.checks.v1";
  const STORAGE_DRAFT = "trade-checklist.draft.v1";
  const STARTER_TICKERS = ["TSLA", "NVDA", "META", "AMD", "SPY", "QQQ", "IWM", "IONQ", "MU", "GLD", "SLV", "SPCX"];

  const $ = (id) => document.getElementById(id);

  const els = {
    tabCheck: $("tab-check"),
    tabHistory: $("tab-history"),
    panelCheck: $("panel-check"),
    panelHistory: $("panel-history"),
    actionBar: $("action-bar"),
    progressLabel: $("progress-label"),
    progressFill: $("progress-fill"),
    dirLong: $("dir-long"),
    dirShort: $("dir-short"),
    ticker: $("ticker"),
    tickerChips: $("ticker-chips"),
    sizeCustom: $("size-custom"),
    signalNote: $("signal-note"),
    expiration: $("expiration"),
    dteBadge: $("dte-badge"),
    deltaCustom: $("delta-custom"),
    deltaItem: $("delta-item"),
    deltaOptional: $("delta-optional"),
    ewNote: $("ew-note"),
    ewConfCheck: $("ew-conf-check"),
    ewConfNote: $("ew-conf-note"),
    rsiCheck: $("rsi-check"),
    sectorCheck: $("sector-check"),
    macroCheck: $("macro-check"),
    readyBadge: $("ready-badge"),
    readyText: $("ready-text"),
    btnSave: $("btn-save"),
    btnReset: $("btn-reset"),
    tickerFilter: $("ticker-filter"),
    historyList: $("history-list"),
    historyEmpty: $("history-empty"),
    historyCount: $("history-count"),
    exportCsv: $("export-csv"),
    exportJson: $("export-json"),
    toast: $("toast"),
  };

  let draft = emptyDraft();
  let checks = loadChecks();
  let toastTimer = 0;
  let pendingDeleteId = null;

  function emptyDraft() {
    return {
      direction: null,
      ticker: "",
      positionSizePct: null,
      signal: "",
      signalNote: "",
      timeframe: "",
      expiration: "",
      expirationMode: "",
      delta: null,
      ewCount: "",
      ewCountNote: "",
      ewConfluenceChecked: false,
      ewConfluenceTags: [],
      ewConfluenceNote: "",
      rsiChecked: false,
      rsiStatus: "",
      sectorChecked: false,
      sectorStatus: "",
      macroChecked: false,
      macroStatus: "",
    };
  }

  function loadChecks() {
    try {
      const raw = localStorage.getItem(STORAGE_CHECKS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveChecks() {
    localStorage.setItem(STORAGE_CHECKS, JSON.stringify(checks));
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_DRAFT);
      if (!raw) return emptyDraft();
      return { ...emptyDraft(), ...JSON.parse(raw) };
    } catch {
      return emptyDraft();
    }
  }

  function persistDraft() {
    localStorage.setItem(STORAGE_DRAFT, JSON.stringify(draft));
  }

  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return "chk_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
  }

  function localISODate(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function addDaysISO(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return localISODate(d);
  }

  function dteFrom(iso) {
    if (!iso) return null;
    const parts = iso.split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
    const target = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }

  function parseNum(value) {
    if (value === "" || value === null || value === undefined) return null;
    const n = Number(String(value).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }

  function isStockMode() {
    return draft.expirationMode === "stock";
  }

  function itemComplete(n) {
    switch (n) {
      case 1:
        return Boolean(draft.ticker.trim());
      case 2:
        return draft.positionSizePct !== null && draft.positionSizePct >= 0;
      case 3:
        return Boolean(draft.signal || draft.signalNote.trim());
      case 4:
        return Boolean(draft.timeframe);
      case 5:
        return draft.expirationMode === "stock" || Boolean(draft.expiration);
      case 6:
        return isStockMode() || (draft.delta !== null && draft.delta >= 0);
      case 7:
        return Boolean(draft.ewCount || draft.ewCountNote.trim());
      case 8:
        return draft.ewConfluenceChecked;
      case 9:
        return draft.rsiChecked;
      case 10:
        return draft.sectorChecked;
      case 11:
        return draft.macroChecked;
      default:
        return false;
    }
  }

  function scoreOf(state) {
    const prev = draft;
    draft = state;
    let score = 0;
    for (let i = 1; i <= 11; i += 1) if (itemComplete(i)) score += 1;
    draft = prev;
    return score;
  }

  function readiness(score) {
    if (score >= 10) return "green";
    if (score >= 7) return "yellow";
    return "red";
  }

  function readinessLabel(level, score) {
    const name = level === "green" ? "Grün" : level === "yellow" ? "Gelb" : "Rot";
    return `${name} · ${score}/11`;
  }

  function currentScore() {
    let score = 0;
    for (let i = 1; i <= 11; i += 1) if (itemComplete(i)) score += 1;
    return score;
  }

  function recentTickers() {
    const seen = new Set();
    const recent = [];
    for (const check of checks) {
      const t = (check.ticker || "").toUpperCase();
      if (t && !seen.has(t)) {
        seen.add(t);
        recent.push(t);
      }
      if (recent.length >= 8) break;
    }
    const starters = STARTER_TICKERS.filter((t) => !seen.has(t));
    return [...recent, ...starters];
  }

  function renderTickerChips() {
    const current = draft.ticker.trim().toUpperCase();
    els.tickerChips.innerHTML = recentTickers()
      .map((t) => `<button type="button" class="chip${t === current ? " is-on" : ""}" data-ticker="${t}">${t}</button>`)
      .join("");
  }

  function setChipGroup(selector, attr, value) {
    document.querySelectorAll(selector).forEach((btn) => {
      btn.classList.toggle("is-on", btn.getAttribute(attr) === String(value));
    });
  }

  function setMultiChip(selector, attr, values) {
    const set = new Set(values || []);
    document.querySelectorAll(selector).forEach((btn) => {
      btn.classList.toggle("is-on", set.has(btn.getAttribute(attr)));
    });
  }

  function setCheckBtn(btn, on) {
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function updateDteBadge() {
    if (draft.expirationMode === "stock") {
      els.dteBadge.hidden = false;
      els.dteBadge.textContent = "Aktie";
      return;
    }
    const dte = dteFrom(draft.expiration);
    if (dte === null) {
      els.dteBadge.hidden = true;
      els.dteBadge.textContent = "";
      return;
    }
    els.dteBadge.hidden = false;
    els.dteBadge.textContent = `${dte} DTE`;
  }

  function syncDeltaEnabled() {
    const stock = isStockMode();
    els.deltaItem.classList.toggle("is-disabled", stock);
    els.deltaOptional.hidden = !stock;
    els.deltaCustom.disabled = stock;
    document.querySelectorAll("#delta-chips .chip").forEach((btn) => {
      btn.disabled = stock;
    });
  }

  function renderDraft() {
    els.ticker.value = draft.ticker;
    els.sizeCustom.value = draft.positionSizePct === null ? "" : String(draft.positionSizePct);
    els.signalNote.value = draft.signalNote;
    els.expiration.value = draft.expirationMode === "stock" ? "" : draft.expiration;
    els.deltaCustom.value = draft.delta === null ? "" : String(draft.delta);
    els.ewNote.value = draft.ewCountNote;
    els.ewConfNote.value = draft.ewConfluenceNote;
    els.dirLong.classList.toggle("is-on", draft.direction === "long");
    els.dirShort.classList.toggle("is-on", draft.direction === "short");
    setChipGroup("#size-chips .chip", "data-size", draft.positionSizePct);
    setChipGroup("#signal-chips .chip", "data-signal", draft.signal);
    setChipGroup("#tf-chips .chip", "data-tf", draft.timeframe);
    document.querySelectorAll("#exp-chips .chip").forEach((btn) => {
      const key = btn.getAttribute("data-exp");
      let on = false;
      if (key === "stock") on = draft.expirationMode === "stock";
      else if (draft.expirationMode === "date" && draft.expiration) {
        on = draft.expiration === addDaysISO(Number(key));
      }
      btn.classList.toggle("is-on", on);
    });
    setChipGroup("#delta-chips .chip", "data-delta", draft.delta === null ? "" : Number(draft.delta).toFixed(2));
    setChipGroup("#ew-chips .chip", "data-ew", draft.ewCount);
    setMultiChip("#ew-tag-chips .chip", "data-ewtag", draft.ewConfluenceTags);
    setChipGroup("#rsi-chips .chip", "data-rsi", draft.rsiStatus);
    setChipGroup("#sector-chips .chip", "data-sector", draft.sectorStatus);
    setChipGroup("#macro-chips .chip", "data-macro", draft.macroStatus);
    setCheckBtn(els.ewConfCheck, draft.ewConfluenceChecked);
    setCheckBtn(els.rsiCheck, draft.rsiChecked);
    setCheckBtn(els.sectorCheck, draft.sectorChecked);
    setCheckBtn(els.macroCheck, draft.macroChecked);
    renderTickerChips();
    updateDteBadge();
    syncDeltaEnabled();
    updateProgress();
  }

  function updateProgress() {
    const score = currentScore();
    els.progressLabel.textContent = `${score} / 11`;
    els.progressFill.style.width = `${(score / 11) * 100}%`;
    const level = readiness(score);
    els.readyBadge.dataset.level = level;
    els.readyText.textContent = readinessLabel(level, score);
    for (let i = 1; i <= 11; i += 1) {
      const done = itemComplete(i);
      const item = document.querySelector(`.item[data-item="${i}"]`);
      const mark = document.querySelector(`[data-done="${i}"]`);
      if (item) item.classList.toggle("is-complete", done);
      if (mark) mark.hidden = !done;
    }
    persistDraft();
  }

  function toast(msg) {
    els.toast.hidden = false;
    els.toast.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2200);
  }

  function switchTab(name) {
    const history = name === "history";
    els.tabCheck.classList.toggle("is-active", !history);
    els.tabHistory.classList.toggle("is-active", history);
    els.tabCheck.setAttribute("aria-selected", history ? "false" : "true");
    els.tabHistory.setAttribute("aria-selected", history ? "true" : "false");
    els.panelCheck.hidden = history;
    els.panelHistory.hidden = !history;
    els.panelCheck.classList.toggle("is-active", !history);
    els.panelHistory.classList.toggle("is-active", history);
    els.actionBar.classList.toggle("is-hidden", history);
    document.body.classList.toggle("history-mode", history);
    if (history) renderHistory();
  }

  function formatDe(iso) {
    try {
      return new Intl.DateTimeFormat("de-DE", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function dash(value) {
    if (value === null || value === undefined || value === "") return "—";
    return String(value);
  }

  function summaryText(check) {
    const dir = check.direction === "long" ? "Long" : check.direction === "short" ? "Short" : "—";
    const exp =
      check.expirationMode === "stock"
        ? "Aktie / kein Ablauf"
        : check.expiration
          ? `${check.expiration}${check.dte !== null && check.dte !== undefined ? ` (${check.dte} DTE)` : ""}`
          : "—";
    const tags = (check.ewConfluenceTags || []).join(", ");
    const lines = [
      "Trade-Checklist",
      `Zeit: ${formatDe(check.createdAt)}`,
      `Ticker: ${check.ticker}${dir !== "—" ? ` (${dir})` : ""}`,
      `Einsatz: ${dash(check.positionSizePct)}%`,
      `Signal: ${dash(check.signal)}${check.signalNote ? ` · ${check.signalNote}` : ""}`,
      `Timeframe: ${dash(check.timeframe)}`,
      `Ablauf: ${exp}`,
      `Delta: ${check.expirationMode === "stock" ? "n/a (Aktie)" : check.delta === null || check.delta === undefined ? "—" : Number(check.delta).toFixed(2)}`,
      `EW count: ${dash(check.ewCount)}${check.ewCountNote ? ` · ${check.ewCountNote}` : ""}`,
      `EW confluence: ${check.ewConfluenceChecked ? "Geprüft" : "offen"}${tags ? ` · ${tags}` : ""}${check.ewConfluenceNote ? ` · ${check.ewConfluenceNote}` : ""}`,
      `RSI: ${check.rsiChecked ? "Geprüft" : "offen"}${check.rsiStatus ? ` · ${check.rsiStatus}` : ""}`,
      `Sektor: ${check.sectorChecked ? "Geprüft" : "offen"}${check.sectorStatus ? ` · ${check.sectorStatus}` : ""}`,
      `Macro: ${check.macroChecked ? "Geprüft" : "offen"}${check.macroStatus ? ` · ${check.macroStatus}` : ""}`,
      `Score: ${check.score}/11 (${readinessLabel(check.readiness, check.score).split(" · ")[0]})`,
    ];
    return lines.join("\n");
  }

  function breakdownRows(check) {
    const exp =
      check.expirationMode === "stock"
        ? "Aktie / kein Ablauf"
        : check.expiration
          ? `${check.expiration} · ${check.dte} DTE`
          : "—";
    return [
      ["1", `Ticker: ${dash(check.ticker)}${check.direction ? ` · ${check.direction === "long" ? "Long" : "Short"}` : ""}`],
      ["2", `Einsatz: ${dash(check.positionSizePct)}%`],
      ["3", `Signal: ${dash(check.signal)}${check.signalNote ? ` · ${check.signalNote}` : ""}`],
      ["4", `Timeframe: ${dash(check.timeframe)}`],
      ["5", `Ablauf: ${exp}`],
      ["6", `Delta: ${check.expirationMode === "stock" ? "n/a (Aktie)" : check.delta === null || check.delta === undefined ? "—" : Number(check.delta).toFixed(2)}`],
      ["7", `EW count: ${dash(check.ewCount)}${check.ewCountNote ? ` · ${check.ewCountNote}` : ""}`],
      ["8", `EW confluence: ${check.ewConfluenceChecked ? "Geprüft" : "offen"}${(check.ewConfluenceTags || []).length ? ` · ${check.ewConfluenceTags.join(", ")}` : ""}${check.ewConfluenceNote ? ` · ${check.ewConfluenceNote}` : ""}`],
      ["9", `RSI: ${check.rsiChecked ? "Geprüft" : "offen"}${check.rsiStatus ? ` · ${check.rsiStatus}` : ""}`],
      ["10", `Sektor: ${check.sectorChecked ? "Geprüft" : "offen"}${check.sectorStatus ? ` · ${check.sectorStatus}` : ""}`],
      ["11", `Macro: ${check.macroChecked ? "Geprüft" : "offen"}${check.macroStatus ? ` · ${check.macroStatus}` : ""}`],
    ];
  }

  function renderHistory() {
    const filter = els.tickerFilter.value.trim().toUpperCase();
    const list = checks.filter((c) => !filter || (c.ticker || "").toUpperCase().includes(filter));
    els.historyCount.textContent =
      list.length === 1 ? "1 Check gespeichert" : `${list.length} Checks gespeichert`;
    els.historyEmpty.hidden = checks.length !== 0;
    if (checks.length !== 0 && list.length === 0) {
      els.historyList.innerHTML = `<div class="empty-state"><p>Kein Check für „${escapeHtml(filter)}“.</p></div>`;
      return;
    }
    els.historyList.innerHTML = list
      .map((check) => {
        const dir = check.direction === "long" ? "Long" : check.direction === "short" ? "Short" : "";
        const rows = breakdownRows(check)
          .map(([k, v]) => `<div class="break-row"><span class="k">${k}</span><span class="v">${escapeHtml(v)}</span></div>`)
          .join("");
        const delLabel = pendingDeleteId === check.id ? "Wirklich löschen?" : "Löschen";
        return `<article class="check-card" data-id="${escapeHtml(check.id)}">
          <div class="check-card-top">
            <div>
              <div class="check-ticker">${escapeHtml(check.ticker)}${dir ? ` · ${dir}` : ""}</div>
              <div class="check-meta">${escapeHtml(formatDe(check.createdAt))}${check.timeframe ? ` · ${escapeHtml(check.timeframe)}` : ""}${check.signal ? ` · ${escapeHtml(check.signal)}` : ""}</div>
            </div>
            <div class="score-badge ${escapeHtml(check.readiness)}">${check.score}/11</div>
          </div>
          <div class="check-actions">
            <button type="button" class="btn btn-ghost" data-act="toggle">Details</button>
            <button type="button" class="btn btn-ghost" data-act="copy">Kopieren</button>
            <button type="button" class="btn btn-danger" data-act="delete">${delLabel}</button>
          </div>
          <div class="breakdown">${rows}</div>
        </article>`;
      })
      .join("");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildRecord() {
    const score = currentScore();
    const dte = draft.expirationMode === "stock" ? null : dteFrom(draft.expiration);
    return {
      id: uid(),
      createdAt: new Date().toISOString(),
      direction: draft.direction,
      ticker: draft.ticker.trim().toUpperCase(),
      positionSizePct: draft.positionSizePct,
      signal: draft.signal,
      signalNote: draft.signalNote.trim(),
      timeframe: draft.timeframe,
      expiration: draft.expirationMode === "stock" ? null : draft.expiration || null,
      expirationMode: draft.expirationMode || (draft.expiration ? "date" : ""),
      dte,
      delta: isStockMode() ? null : draft.delta,
      ewCount: draft.ewCount,
      ewCountNote: draft.ewCountNote.trim(),
      ewConfluenceChecked: draft.ewConfluenceChecked,
      ewConfluenceTags: [...draft.ewConfluenceTags],
      ewConfluenceNote: draft.ewConfluenceNote.trim(),
      rsiChecked: draft.rsiChecked,
      rsiStatus: draft.rsiStatus,
      sectorChecked: draft.sectorChecked,
      sectorStatus: draft.sectorStatus,
      macroChecked: draft.macroChecked,
      macroStatus: draft.macroStatus,
      score,
      readiness: readiness(score),
    };
  }

  function saveCheck() {
    if (!draft.ticker.trim()) {
      toast("Bitte zuerst einen Ticker setzen.");
      els.ticker.focus();
      return;
    }
    const record = buildRecord();
    checks.unshift(record);
    saveChecks();
    draft = emptyDraft();
    localStorage.removeItem(STORAGE_DRAFT);
    renderDraft();
    toast(`Check ${record.ticker} gespeichert · ${record.score}/11`);
  }

  function resetDraft() {
    draft = emptyDraft();
    localStorage.removeItem(STORAGE_DRAFT);
    renderDraft();
    toast("Checkliste geleert.");
  }

  function csvEscape(value) {
    const s = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function toCsv(rows) {
    const headers = [
      "id",
      "createdAt",
      "direction",
      "ticker",
      "positionSizePct",
      "signal",
      "signalNote",
      "timeframe",
      "expiration",
      "expirationMode",
      "dte",
      "delta",
      "ewCount",
      "ewCountNote",
      "ewConfluenceChecked",
      "ewConfluenceTags",
      "ewConfluenceNote",
      "rsiChecked",
      "rsiStatus",
      "sectorChecked",
      "sectorStatus",
      "macroChecked",
      "macroStatus",
      "score",
      "readiness",
    ];
    const lines = [headers.join(",")];
    for (const row of rows) {
      lines.push(
        headers
          .map((key) => {
            let val = row[key];
            if (Array.isArray(val)) val = val.join("|");
            if (typeof val === "boolean") val = val ? "true" : "false";
            return csvEscape(val);
          })
          .join(",")
      );
    }
    return lines.join("\n") + "\n";
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function stamp() {
    return new Date().toISOString().replace(/[:.]/g, "-");
  }

  function exportPayload() {
    return {
      app: "Trade-Checklist",
      appVersion: APP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      locale: "de-DE",
      exportedAt: new Date().toISOString(),
      checks: checks.map((c) => ({ ...c })),
    };
  }

  function exportJson() {
    if (!checks.length) {
      toast("Keine Checks zum Export.");
      return;
    }
    download(`trade-checklist-${stamp()}.json`, JSON.stringify(exportPayload(), null, 2) + "\n", "application/json");
    toast("JSON exportiert.");
  }

  function exportCsv() {
    if (!checks.length) {
      toast("Keine Checks zum Export.");
      return;
    }
    download(`trade-checklist-${stamp()}.csv`, toCsv(checks), "text/csv;charset=utf-8");
    toast("CSV exportiert.");
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Zusammenfassung kopiert.");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast("Zusammenfassung kopiert.");
    }
  }

  function bind() {
    els.tabCheck.addEventListener("click", () => switchTab("check"));
    els.tabHistory.addEventListener("click", () => switchTab("history"));

    els.dirLong.addEventListener("click", () => {
      draft.direction = draft.direction === "long" ? null : "long";
      renderDraft();
    });
    els.dirShort.addEventListener("click", () => {
      draft.direction = draft.direction === "short" ? null : "short";
      renderDraft();
    });

    els.ticker.addEventListener("input", () => {
      draft.ticker = els.ticker.value.toUpperCase().replace(/[^A-Z0-9.\-]/g, "");
      els.ticker.value = draft.ticker;
      renderTickerChips();
      updateProgress();
    });

    els.tickerChips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ticker]");
      if (!btn) return;
      draft.ticker = btn.getAttribute("data-ticker");
      renderDraft();
    });

    $("size-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-size]");
      if (!btn) return;
      draft.positionSizePct = parseNum(btn.getAttribute("data-size"));
      renderDraft();
    });
    els.sizeCustom.addEventListener("input", () => {
      draft.positionSizePct = parseNum(els.sizeCustom.value);
      setChipGroup("#size-chips .chip", "data-size", draft.positionSizePct);
      updateProgress();
    });

    $("signal-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-signal]");
      if (!btn) return;
      const val = btn.getAttribute("data-signal");
      draft.signal = draft.signal === val ? "" : val;
      renderDraft();
    });
    els.signalNote.addEventListener("input", () => {
      draft.signalNote = els.signalNote.value;
      updateProgress();
    });

    $("tf-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tf]");
      if (!btn) return;
      const val = btn.getAttribute("data-tf");
      draft.timeframe = draft.timeframe === val ? "" : val;
      renderDraft();
    });

    $("exp-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-exp]");
      if (!btn) return;
      const key = btn.getAttribute("data-exp");
      if (key === "stock") {
        if (draft.expirationMode === "stock") {
          draft.expirationMode = "";
          draft.expiration = "";
        } else {
          draft.expirationMode = "stock";
          draft.expiration = "";
          draft.delta = null;
        }
      } else {
        const iso = addDaysISO(Number(key));
        if (draft.expirationMode === "date" && draft.expiration === iso) {
          draft.expirationMode = "";
          draft.expiration = "";
        } else {
          draft.expirationMode = "date";
          draft.expiration = iso;
        }
      }
      renderDraft();
    });
    els.expiration.addEventListener("input", () => {
      draft.expiration = els.expiration.value;
      draft.expirationMode = draft.expiration ? "date" : "";
      renderDraft();
    });

    $("delta-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-delta]");
      if (!btn || btn.disabled) return;
      const val = parseNum(btn.getAttribute("data-delta"));
      draft.delta = draft.delta === val ? null : val;
      renderDraft();
    });
    els.deltaCustom.addEventListener("input", () => {
      draft.delta = parseNum(els.deltaCustom.value);
      setChipGroup("#delta-chips .chip", "data-delta", draft.delta === null ? "" : Number(draft.delta).toFixed(2));
      updateProgress();
    });

    $("ew-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ew]");
      if (!btn) return;
      const val = btn.getAttribute("data-ew");
      draft.ewCount = draft.ewCount === val ? "" : val;
      renderDraft();
    });
    els.ewNote.addEventListener("input", () => {
      draft.ewCountNote = els.ewNote.value;
      updateProgress();
    });

    els.ewConfCheck.addEventListener("click", () => {
      draft.ewConfluenceChecked = !draft.ewConfluenceChecked;
      renderDraft();
    });
    $("ew-tag-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ewtag]");
      if (!btn) return;
      const val = btn.getAttribute("data-ewtag");
      const set = new Set(draft.ewConfluenceTags);
      if (set.has(val)) set.delete(val);
      else set.add(val);
      draft.ewConfluenceTags = [...set];
      renderDraft();
    });
    els.ewConfNote.addEventListener("input", () => {
      draft.ewConfluenceNote = els.ewConfNote.value;
      persistDraft();
    });

    els.rsiCheck.addEventListener("click", () => {
      draft.rsiChecked = !draft.rsiChecked;
      renderDraft();
    });
    $("rsi-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-rsi]");
      if (!btn) return;
      const val = btn.getAttribute("data-rsi");
      draft.rsiStatus = draft.rsiStatus === val ? "" : val;
      renderDraft();
    });

    els.sectorCheck.addEventListener("click", () => {
      draft.sectorChecked = !draft.sectorChecked;
      renderDraft();
    });
    $("sector-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-sector]");
      if (!btn) return;
      const val = btn.getAttribute("data-sector");
      draft.sectorStatus = draft.sectorStatus === val ? "" : val;
      renderDraft();
    });

    els.macroCheck.addEventListener("click", () => {
      draft.macroChecked = !draft.macroChecked;
      renderDraft();
    });
    $("macro-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-macro]");
      if (!btn) return;
      const val = btn.getAttribute("data-macro");
      draft.macroStatus = draft.macroStatus === val ? "" : val;
      renderDraft();
    });

    els.btnSave.addEventListener("click", saveCheck);
    els.btnReset.addEventListener("click", resetDraft);

    els.tickerFilter.addEventListener("input", () => {
      els.tickerFilter.value = els.tickerFilter.value.toUpperCase();
      renderHistory();
    });
    els.exportCsv.addEventListener("click", exportCsv);
    els.exportJson.addEventListener("click", exportJson);

    els.historyList.addEventListener("click", (e) => {
      const card = e.target.closest(".check-card");
      const btn = e.target.closest("[data-act]");
      if (!card || !btn) return;
      const id = card.getAttribute("data-id");
      const check = checks.find((c) => c.id === id);
      if (!check) return;
      const act = btn.getAttribute("data-act");
      if (act === "toggle") {
        card.classList.toggle("is-open");
        btn.textContent = card.classList.contains("is-open") ? "Zuklappen" : "Details";
      } else if (act === "copy") {
        copyText(summaryText(check));
      } else if (act === "delete") {
        if (pendingDeleteId !== id) {
          pendingDeleteId = id;
          renderHistory();
          return;
        }
        checks = checks.filter((c) => c.id !== id);
        pendingDeleteId = null;
        saveChecks();
        renderHistory();
        renderTickerChips();
        toast("Check gelöscht.");
      }
    });
  }

  function registerSw() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  draft = loadDraft();
  bind();
  renderDraft();
  registerSw();
})();
