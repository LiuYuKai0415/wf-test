const CATEGORY_NAMES = {
  watchlist: "我的收藏清單",
  ducats: "虛空商人・杜卡德掃貨",
  profit: "賺錢 CP 榜",
  all: "全站物品",
  arcane: "賦能",
  warframe: "Prime 戰甲",
  weapon: "Prime 武器",
  companion: "Prime 同伴",
  prime_part: "Prime 散件",
  mod: "Mod",
  relic: "遺物",
  weapon_other: "一般武器",
  misc: "其他雜項"
};

const NAV_CATEGORIES = [
  "all",
  "arcane",
  "warframe",
  "weapon",
  "companion",
  "prime_part",
  "mod",
  "relic",
  "weapon_other",
  "misc"
];

const PRIME_COMPARE_CATS = new Set(["warframe", "weapon", "companion", "prime_part"]);
const NO_RANK_CATS = new Set(["warframe", "weapon", "companion", "prime_part", "ducats"]);

const RARITY_LABELS = {
  common: "普通",
  uncommon: "罕見",
  rare: "稀有",
  legendary: "傳說"
};

const ERA_LABELS = {
  lith: "古紀",
  meso: "前紀",
  neo: "中紀",
  axi: "後紀",
  requiem: "安魂",
  vanguard: "先鋒",
  other: "其他"
};

const RELIC_TIER_INFO = [
  { key: "r0", label: "完整 (Intact)" },
  { key: "exc", label: "優良 (Exceptional)" },
  { key: "flaw", label: "無瑕 (Flawless)" },
  { key: "max", label: "光輝 (Radiant)" }
];

/* ==================== 品牌幾何鸚鵡螺星象徽章 ＋ 白金 / 杜卡德 SVG ==================== */
const NAUTILUS_EMBLEM_SVG = `<svg class="brand-emblem" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13.5" fill="rgba(229,193,88,0.08)" stroke="#e5c158" stroke-width="1.3" stroke-dasharray="3 2.5"/><path d="M16 5.5 A10.5 10.5 0 1 1 6.5 20.5 A7 7 0 1 1 19 19.5 A4 4 0 1 1 14 14.5 A2 2 0 1 1 16.6 16.4" fill="none" stroke="#38bdf8" stroke-width="1.9" stroke-linecap="round"/><polygon points="16,13.6 18.4,16 16,18.4 13.6,16" fill="#e5c158"/></svg>`;

const PLAT_ICON_SVG = `<svg class="wf-icon wf-icon-plat" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,1.5 21.2,6.8 21.2,17.2 12,22.5 2.8,17.2 2.8,6.8" fill="rgba(125,211,252,0.16)" stroke="#7dd3fc" stroke-width="1.7"/><polygon points="12,5 17.8,8.5 17.8,15.5 12,19 6.2,15.5 6.2,8.5" fill="rgba(186,230,253,0.28)" stroke="#e0f2fe" stroke-width="1.2"/><circle cx="12" cy="12" r="2.6" fill="#e0f2fe"/></svg>`;

const DUCAT_ICON_SVG = `<svg class="wf-icon wf-icon-ducat" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="rgba(245,158,11,0.18)" stroke="#fbbf24" stroke-width="1.7"/><polygon points="12,4.6 15.2,9.2 19.2,12 15.2,14.8 12,19.4 8.8,14.8 4.8,12 8.8,9.2" fill="#f59e0b" stroke="#fef08a" stroke-width="1.1"/><circle cx="12" cy="12" r="2.1" fill="#fef9c3"/></svg>`;

const FALLBACK_THUMB_URI = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#0d1422"/><polygon points="32,10 52,32 32,54 12,32" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-opacity="0.65"/><polygon points="32,19 43,32 32,45 21,32" fill="#38bdf8" fill-opacity="0.2"/><circle cx="32" cy="32" r="4" fill="#e5c158" fill-opacity="0.9"/></svg>`
);

function getItemThumb(item) {
  return (item && item.thumb) ? item.thumb : FALLBACK_THUMB_URI;
}

function handleImgFallback(img) {
  if (!img) return;
  img.onerror = null;
  img.src = FALLBACK_THUMB_URI;
  img.style.visibility = "visible";
  img.classList.add("is-fallback");
}

function platHtml(val) {
  return `<span class="wf-currency wf-plat"><span>${val} 白金</span>${PLAT_ICON_SVG}</span>`;
}

function ducatHtml(val, withUnit = false) {
  return `<span class="wf-currency wf-ducat"><span>${val}${withUnit ? " 杜卡德" : ""}</span>${DUCAT_ICON_SVG}</span>`;
}

function ducatRatioHtml(ratio) {
  return `<span class="wf-currency wf-ducat-ratio"><span>${ratio}</span>${DUCAT_ICON_SVG}<span class="wf-slash">/</span><span>白金</span>${PLAT_ICON_SVG}</span>`;
}

const NAV_META_CACHE_KEY = "wf_nav_meta_v2";
let dataRefDate = new Date();
let compareCache = { "48h": new Map(), "90d": new Map() };
let pageTransitionsBound = false;
let customSelectDocBound = false;
let copyToastTimer = null;

function parseRefDate() {
  const ts = window.WF_DATA && window.WF_DATA.updated_at ? window.WF_DATA.updated_at.slice(0, 10) : "";
  const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function initCommonData() {
  if (!window.WF_DATA || !Array.isArray(window.WF_DATA.items)) {
    return false;
  }
  dataRefDate = parseRefDate();
  preprocessAllItems(window.WF_DATA.items);
  buildCompareCaches(window.WF_DATA.items);
  try {
    localStorage.setItem(NAV_META_CACHE_KEY, JSON.stringify({
      count: window.WF_DATA.items.length,
      updated_at: window.WF_DATA.updated_at || ""
    }));
  } catch {}
  return true;
}

function formatUpdateTimestamp(rawTs) {
  if (!rawTs || rawTs.length < 16) return "--/-- --:--";
  return rawTs.slice(5, 16).replace("-", "/");
}

function getNavMetaSnapshot() {
  if (window.WF_DATA && Array.isArray(window.WF_DATA.items)) {
    return {
      ready: true,
      count: window.WF_DATA.items.length,
      updated_at: window.WF_DATA.updated_at || ""
    };
  }
  try {
    const cached = JSON.parse(localStorage.getItem(NAV_META_CACHE_KEY) || "null");
    if (cached && typeof cached.count === "number") {
      return { ready: true, count: cached.count, updated_at: cached.updated_at || "" };
    }
  } catch {}
  return { ready: false, count: 0, updated_at: "" };
}

function buildNavStatusHtml(meta) {
  if (!meta.ready) {
    return `<span class="pill-badge">PC</span><span class="nav-meta-text">星圖資料同步中...</span>`;
  }
  const updFmt = formatUpdateTimestamp(meta.updated_at);
  return `<span class="pill-badge">PC</span>
          <span class="nav-meta-text">收錄 <strong>${meta.count}</strong> 件</span>
          <span class="nav-meta-sep">｜</span>
          <span class="nav-meta-text">最後更新時間 <strong>${updFmt}</strong></span>`;
}

function detectEarlyNavKey() {
  const path = (window.location.pathname || "").toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (path.endsWith("ranking.html")) {
    const cat = params.get("cat") || "all";
    return CATEGORY_NAMES[cat] ? cat : "all";
  }
  if (path.endsWith("item.html")) {
    const from = params.get("from") || "";
    return CATEGORY_NAMES[from] ? from : "item";
  }
  return "home";
}

function renderNavbar(activeNavKey) {
  const navEl = document.getElementById("navbar");
  if (!navEl) return;

  const meta = getNavMetaSnapshot();
  const statusHtml = buildNavStatusHtml(meta);
  const path = (window.location.pathname || "").toLowerCase();
  const isHomePage = activeNavKey === "home" && !path.endsWith("item.html") && !path.endsWith("ranking.html");

  if (navEl.dataset.rendered === "1") {
    navEl.querySelectorAll(".nav-link").forEach(a => {
      a.classList.toggle("active", a.dataset.nav === activeNavKey);
    });
    const statusEl = document.getElementById("updatedAt");
    if (statusEl) statusEl.innerHTML = statusHtml;
    return;
  }

  const catLinksHtml = NAV_CATEGORIES.map(cat => {
    const label = cat === "all" ? "全部" : CATEGORY_NAMES[cat];
    const cls = activeNavKey === cat ? "nav-link active" : "nav-link";
    return `<a class="${cls}" data-nav="${cat}" href="ranking.html?cat=${cat}">${label}</a>`;
  }).join("");

  const centerSearchHtml = isHomePage ? "" : `
    <div class="nav-search-center">
      <div class="search-box-wrap wfm-search-shell nav-search-shell">
        <input
          type="text"
          id="navSearchInput"
          class="nav-search-input"
          placeholder="搜尋全站星圖物品（中文或英文，例如：充沛賦能、迅發電漿炮、古紀...）"
          autocomplete="off"
        />
        <button class="clear-search-btn hidden" id="clearNavSearch" title="清除">×</button>
        <button class="wfm-search-go-btn" id="navSearchBtn" type="button">搜尋</button>
        <div class="search-dropdown hidden" id="navSearchDropdown"></div>
      </div>
    </div>
  `;

  navEl.innerHTML = `
    <div class="nav-inner">
      <div class="nav-top-row ${isHomePage ? "nav-top-home" : ""}">
        <a class="brand" href="index.html" title="回到 Nautilus Codex 首頁">
          ${NAUTILUS_EMBLEM_SVG}
          <span class="brand-wordmark">NAUTILUS<span>CODEX</span></span>
        </a>
        ${centerSearchHtml}
        <div class="nav-right" id="updatedAt">${statusHtml}</div>
      </div>
      <div class="nav-links-row">
        <div class="nav-links">
          <a class="nav-link ${activeNavKey === "watchlist" ? "active" : ""}" data-nav="watchlist" href="ranking.html?cat=watchlist">★ 收藏</a>
          <a class="nav-link ${activeNavKey === "ducats" ? "active" : ""}" data-nav="ducats" href="ranking.html?cat=ducats">${DUCAT_ICON_SVG}<span>杜卡德掃貨</span></a>
          <a class="nav-link ${activeNavKey === "profit" ? "active" : ""}" data-nav="profit" href="ranking.html?cat=profit">💰 賺錢 CP 榜</a>
          <span class="nav-divider"></span>
          ${catLinksHtml}
        </div>
      </div>
    </div>
  `;
  navEl.dataset.rendered = "1";

  if (!isHomePage) {
    bindGlobalSearch("navSearchInput", "clearNavSearch", "navSearchDropdown", "navSearchBtn");
  }
}

function renderNavbarEarly(forcedKey) {
  renderNavbar(forcedKey || detectEarlyNavKey());
}

function renderSiteFooter() {
  const footerEl = document.getElementById("siteFooter");
  if (!footerEl || footerEl.dataset.rendered === "1") return;
  footerEl.innerHTML = `
    <div class="footer-inner">
      <div class="footer-brand-row">
        ${NAUTILUS_EMBLEM_SVG}
        <strong>NAUTILUS CODEX ・ 鸚鵡螺星圖資料庫</strong>
        <span class="footer-tag">非營利繁中社群資料站</span>
      </div>
      <p class="footer-note">
        本站為玩家自製之非官方資料彙整與分析工具，非交易平台，與 Digital Extremes Ltd. 或 Warframe.market 無官方隸屬關係。Warframe 與相關遊戲名稱、圖像皆為 Digital Extremes Ltd. 之註冊商標。
      </p>
      <p class="footer-credits">
        市場行情與交易連結來源：<a href="https://warframe.market/" target="_blank" rel="noopener">Warframe.market</a>
        ｜ 遊戲資料與繁體中文條目：<a href="https://wiki.warframe.com/" target="_blank" rel="noopener">Warframe Public Export</a> & <a href="https://github.com/WFCD/warframe-items" target="_blank" rel="noopener">WFCD</a>
      </p>
    </div>
  `;
  footerEl.dataset.rendered = "1";
}

/* ==================== 頁面過場動畫與載入閃爍消除 ==================== */
function navigateTo(url) {
  if (!url) return;
  document.body.classList.add("is-leaving");
  const loader = document.getElementById("pageLoader");
  if (loader) {
    loader.classList.remove("done");
    loader.classList.add("leaving");
  }
  setTimeout(() => {
    window.location.href = url;
  }, 140);
}

function bindPageTransitions() {
  if (pageTransitionsBound) return;
  pageTransitionsBound = true;

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a) return;
    if (a.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;

    const rawHref = a.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript:") || /^https?:\/\//i.test(rawHref)) return;

    const dest = new URL(rawHref, window.location.href);
    if (dest.href === window.location.href) return;

    e.preventDefault();
    navigateTo(rawHref);
  });

  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      document.body.classList.remove("is-leaving", "is-loading");
      document.body.classList.add("page-ready");
      const loader = document.getElementById("pageLoader");
      if (loader) {
        loader.classList.remove("leaving");
        loader.classList.add("done");
      }
    }
  });
}

function finishPageLoad() {
  renderSiteFooter();
  bindPageTransitions();
  const loader = document.getElementById("pageLoader");
  requestAnimationFrame(() => {
    document.body.classList.remove("is-loading", "is-leaving");
    void document.body.offsetWidth;
    document.body.classList.add("page-ready");
    if (loader) loader.classList.add("done");
  });
}

/* ==================== 自訂深色動畫下拉選單 ==================== */
function closeAllCustomSelects(exceptWrap) {
  document.querySelectorAll(".cselect.open").forEach(w => {
    if (w !== exceptWrap) {
      w.classList.remove("open");
      const grp = w.closest(".control-group, .chart-rank-wrap");
      if (grp) grp.classList.remove("cselect-raised");
    }
  });
}

function syncCustomSelectOptions(selectEl) {
  const wrap = selectEl._cselect;
  if (!wrap) return;
  const labelEl = wrap.querySelector(".cselect-label");
  const menuEl = wrap.querySelector(".cselect-menu");
  const opts = Array.from(selectEl.options);
  const selectedOpt = opts.find(o => o.value === selectEl.value) || opts[0];

  labelEl.textContent = selectedOpt ? selectedOpt.textContent : "";
  menuEl.innerHTML = opts.map(o => `
    <button type="button" class="cselect-opt ${o.value === selectEl.value ? "selected" : ""}" data-value="${escapeHtml(o.value)}">
      <span class="cselect-opt-text">${escapeHtml(o.textContent)}</span>
      <span class="cselect-check">✓</span>
    </button>
  `).join("");
}

function refreshCustomSelect(selectEl) {
  if (!selectEl) return;
  if (!selectEl._cselect) {
    enhanceCustomSelect(selectEl);
    return;
  }
  syncCustomSelectOptions(selectEl);
}

function enhanceCustomSelect(selectEl) {
  if (!selectEl || selectEl._cselect) return;

  if (!customSelectDocBound) {
    customSelectDocBound = true;
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".cselect")) closeAllCustomSelects(null);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllCustomSelects(null);
    });
  }

  const wrap = document.createElement("div");
  wrap.className = "cselect";
  if (selectEl.classList.contains("chart-rank-select")) {
    wrap.classList.add("cselect-accent");
  }

  selectEl.parentNode.insertBefore(wrap, selectEl);
  selectEl.classList.add("cselect-native");
  wrap.appendChild(selectEl);

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "cselect-trigger";
  trigger.innerHTML = `<span class="cselect-label"></span><span class="cselect-arrow">▾</span>`;

  const menu = document.createElement("div");
  menu.className = "cselect-menu";
  menu.setAttribute("role", "listbox");

  wrap.appendChild(trigger);
  wrap.appendChild(menu);
  selectEl._cselect = wrap;

  syncCustomSelectOptions(selectEl);

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = !wrap.classList.contains("open");
    closeAllCustomSelects(wrap);
    wrap.classList.toggle("open", willOpen);
    const grp = wrap.closest(".control-group, .chart-rank-wrap");
    if (grp) grp.classList.toggle("cselect-raised", willOpen);
  });

  menu.addEventListener("click", (e) => {
    const btn = e.target.closest(".cselect-opt");
    if (!btn) return;
    const val = btn.dataset.value;
    const changed = selectEl.value !== val;
    selectEl.value = val;
    syncCustomSelectOptions(selectEl);
    closeAllCustomSelects(null);
    if (changed) {
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });

  selectEl.addEventListener("change", () => syncCustomSelectOptions(selectEl));
}

function initCustomSelects(root = document) {
  root.querySelectorAll("select").forEach(sel => enhanceCustomSelect(sel));
}

/* ==================== 一鍵複製與輕量提示 Toast ==================== */
function showCopyToast(message) {
  let toast = document.getElementById("copyToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "copyToast";
    toast.className = "copy-toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("show");
  if (copyToastTimer) clearTimeout(copyToastTimer);
  copyToastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 1500);
}

function copyTextWithFeedback(text, el) {
  if (!text) return;
  const onDone = () => {
    showCopyToast(`✓ 已複製：${text}`);
    if (el) {
      el.classList.add("copied-flash");
      setTimeout(() => el.classList.remove("copied-flash"), 480);
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(onDone).catch(() => {});
  } else {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); onDone(); } catch {}
    document.body.removeChild(ta);
  }
}

/* ==================== 基礎工具與資料計算 ==================== */
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "\x26amp;")
    .replace(/</g, "\x26lt;")
    .replace(/>/g, "\x26gt;")
    .replace(/"/g, "\x26quot;")
    .replace(/'/g, "\x26#39;");
}

function slugToEnglish(slug) {
  if (!slug) return "";
  return slug
    .split("_")
    .map(w => {
      if (/^[ivx]+$/i.test(w) && w.length <= 4 && !["in", "i"].includes(w.toLowerCase())) {
        return w.toUpperCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function buildWikiUrl(item) {
  if (item.wiki_url) return item.wiki_url;
  let baseSlug = item.slug || "";
  if (baseSlug.endsWith("_set")) {
    baseSlug = baseSlug.slice(0, -4);
  } else if (item.category === "prime_part" && baseSlug.includes("_prime_")) {
    baseSlug = baseSlug.split("_prime_")[0] + "_prime";
  } else if (item.category === "relic" && baseSlug.endsWith("_relic")) {
    baseSlug = baseSlug.slice(0, -6);
  }
  const title = slugToEnglish(baseSlug).replace(/ /g, "_");
  return `https://wiki.warframe.com/w/${encodeURIComponent(title)}`;
}

function getThemeClass(item) {
  if (item.rarity && ["legendary", "rare", "uncommon", "common"].includes(item.rarity)) {
    return `theme-${item.rarity}`;
  }
  if (PRIME_COMPARE_CATS.has(item.category)) {
    return "theme-prime";
  }
  return "";
}

function copyFromBtn(btnEl) {
  const text = btnEl.dataset.copy || "";
  if (!text) return;
  copyTextWithFeedback(text, btnEl);
}

function calcSeriesSummary(series) {
  if (!Array.isArray(series) || series.length === 0) {
    return { avg: 0, vol: 0, days: 0, minMed: 0, maxMed: 0 };
  }
  let totalVol = 0, weightedSum = 0, days = 0, minMed = Infinity, maxMed = 0;

  for (const p of series) {
    const med = p[1], avg = p[2], vol = p[6] || 0;
    if (vol > 0) {
      days += 1;
      totalVol += vol;
      if (typeof avg === "number") weightedSum += avg * vol;
      if (typeof med === "number" && med > 0) {
        if (med < minMed) minMed = med;
        if (med > maxMed) maxMed = med;
      }
    }
  }
  return {
    avg: totalVol > 0 ? Math.round((weightedSum / totalVol) * 10) / 10 : 0,
    vol: totalVol,
    days,
    minMed: minMed === Infinity ? 0 : minMed,
    maxMed
  };
}

function calcWindowStats(series, refDate, minDaysAgo, maxDaysAgo) {
  if (!Array.isArray(series) || series.length === 0) {
    return { avg: 0, vol: 0, min: 0, max: 0, days: 0 };
  }
  const refYear = refDate.getFullYear();
  let totalVol = 0, weightedSum = 0, minP = Infinity, maxP = 0, days = 0;

  for (const p of series) {
    const match = (p[0] || "").match(/^(\d+)月(\d+)日$/);
    if (!match) continue;
    const month = Number(match[1]) - 1;
    const day = Number(match[2]);
    let d = new Date(refYear, month, day);
    if (d.getTime() - refDate.getTime() > 7 * 86400000) {
      d = new Date(refYear - 1, month, day);
    }
    const daysAgo = Math.round((refDate.getTime() - d.getTime()) / 86400000);
    if (daysAgo < minDaysAgo || daysAgo > maxDaysAgo) continue;

    const vol = p[6] || 0;
    const avg = p[2];
    const med = p[1];
    if (vol > 0 && typeof avg === "number" && avg > 0) {
      totalVol += vol;
      weightedSum += avg * vol;
      days += 1;
      const refVal = (typeof med === "number" && med > 0) ? med : avg;
      if (refVal < minP) minP = refVal;
      if (refVal > maxP) maxP = refVal;
    }
  }

  return {
    avg: totalVol > 0 ? Math.round((weightedSum / totalVol) * 10) / 10 : 0,
    vol: totalVol,
    min: minP === Infinity ? 0 : Math.round(minP * 10) / 10,
    max: Math.round(maxP * 10) / 10,
    days
  };
}

function computeWindowTrend(winDays, series90d, s90Avg) {
  const curWin = calcWindowStats(series90d, dataRefDate, -1, winDays);
  const prevWin = calcWindowStats(series90d, dataRefDate, winDays + 1, winDays * 2);

  if (curWin.vol === 0) {
    return { state: "none", pct: null, curWin, baseAvg: 0, baseNote: `近 ${winDays} 天無成交紀錄` };
  }

  let baseAvg = 0, baseNote = "";
  if (prevWin.vol > 0) {
    baseAvg = prevWin.avg;
    baseNote = `對比前 ${winDays} 天均 ${prevWin.avg} 白金`;
  } else if (s90Avg > 0) {
    baseAvg = s90Avg;
    baseNote = `對比 90 天均 ${s90Avg} 白金`;
  }

  let state = "flat";
  let pct = 0;
  if (baseAvg > 0) {
    pct = ((curWin.avg - baseAvg) / baseAvg) * 100;
    if (pct >= 3) state = "up";
    else if (pct <= -3) state = "down";
  }

  return { state, pct, curWin, baseAvg, baseNote };
}

function getItemTrends(item, mode) {
  const key = (mode === "r0" && (item.has_rank || item.has_subtype)) ? "r0" : "max";
  if (!item._trendCache) item._trendCache = {};
  if (!item._trendCache[key]) {
    const series90d = (item.history && item.history["90d"] && item.history["90d"][key]) || [];
    const s90Avg = (item._stats["90d"] && item._stats["90d"][key] && item._stats["90d"][key].avg) || 0;
    item._trendCache[key] = {
      w1: computeWindowTrend(7, series90d, s90Avg),
      w2: computeWindowTrend(14, series90d, s90Avg)
    };
  }
  return item._trendCache[key];
}

function renderSimpleTrendPill(prefix, t) {
  if (t.state === "none") {
    return `<span class="trend-pill none" title="${t.baseNote}"><span class="tp-win">${prefix}</span><span class="tp-sep"></span><span class="tp-dir">無資料</span></span>`;
  }
  const sign = t.pct > 0 ? "+" : "";
  const tip = `${prefix}均價 ${t.curWin.avg} 白金（${sign}${t.pct.toFixed(1)}%），${t.baseNote}`;
  if (t.state === "up") {
    return `<span class="trend-pill up" title="${tip}"><span class="tp-win">${prefix}</span><span class="tp-sep"></span><span class="tp-dir">▲上漲</span></span>`;
  }
  if (t.state === "down") {
    return `<span class="trend-pill down" title="${tip}"><span class="tp-win">${prefix}</span><span class="tp-sep"></span><span class="tp-dir">▼下降</span></span>`;
  }
  return `<span class="trend-pill flat" title="${tip}"><span class="tp-win">${prefix}</span><span class="tp-sep"></span><span class="tp-dir">―持平</span></span>`;
}

function buildTrendTelemetryBox(label, winDays, series90d, s90Avg) {
  const t = computeWindowTrend(winDays, series90d, s90Avg);
  if (t.state === "none") {
    return `
      <div class="tele-box" title="${t.baseNote}">
        <div class="tele-label">${label}</div>
        <div class="tele-val muted">無成交</div>
        <div class="tele-sub">近 ${winDays} 天無紀錄</div>
      </div>
    `;
  }

  let boxCls = "";
  let valHtml = "";
  if (t.state === "up") {
    boxCls = "trend-up";
    valHtml = `<div class="tele-val up">▲ 上漲 +${t.pct.toFixed(1)}%</div>`;
  } else if (t.state === "down") {
    boxCls = "trend-down";
    valHtml = `<div class="tele-val down">▼ 下降 ${t.pct.toFixed(1)}%</div>`;
  } else {
    const sign = t.pct > 0 ? "+" : "";
    valHtml = `<div class="tele-val">≈ 持平 ${sign}${t.pct.toFixed(1)}%</div>`;
  }

  const rangeStr = t.curWin.min === t.curWin.max
    ? `${t.curWin.min}`
    : `${t.curWin.min}~${t.curWin.max}`;
  const tip = `近 ${winDays} 天均價 ${t.curWin.avg} 白金（${t.curWin.vol} 筆，區間 ${rangeStr} 白金）${t.baseNote ? "，" + t.baseNote : ""}`;

  return `
    <div class="tele-box ${boxCls}" title="${tip}">
      <div class="tele-label">${label}</div>
      ${valHtml}
      <div class="tele-sub">均 ${platHtml(t.curWin.avg)} · ${rangeStr}</div>
    </div>
  `;
}

function inferRelicEra(item) {
  if (item.relic_era) return item.relic_era;
  const slug = item.slug || "";
  for (const era of ["lith", "meso", "neo", "axi", "requiem", "vanguard"]) {
    if (slug.startsWith(era + "_")) return era;
  }
  return "other";
}

function preprocessAllItems(items) {
  for (const it of items) {
    if (it.category === "relic") it.relic_era = inferRelicEra(it);

    const h48 = (it.history && it.history["48h"]) || {};
    const h90 = (it.history && it.history["90d"]) || {};

    const s48Max = calcSeriesSummary(h48.max);
    const s48R0 = calcSeriesSummary(h48.r0 || h48.max);
    const s90Max = calcSeriesSummary(h90.max);
    const s90R0 = calcSeriesSummary(h90.r0 || h90.max);

    it._stats = {
      "48h": {
        max: { avg: it.price_max ?? s48Max.avg, vol: it.vol_max ?? s48Max.vol, days: s48Max.days },
        r0: { avg: it.price_r0 ?? s48R0.avg, vol: it.vol_r0 ?? s48R0.vol, days: s48R0.days },
      },
      "90d": { max: s90Max, r0: s90R0 }
    };

    if (it.has_subtype) {
      it._stats["48h"].exc = calcSeriesSummary(h48.exc);
      it._stats["48h"].flaw = calcSeriesSummary(h48.flaw);
      it._stats["90d"].exc = calcSeriesSummary(h90.exc);
      it._stats["90d"].flaw = calcSeriesSummary(h90.flaw);
    }
  }
}

function getMetric(item, range, mode) {
  const m = (mode === "r0" && (item.has_rank || item.has_subtype)) ? "r0" : "max";
  return item._stats[range][m];
}

function evaluatePriceSanity(item, mode, range) {
  const m = (mode === "r0" && (item.has_rank || item.has_subtype)) ? "r0" : "max";
  const cur = item._stats[range][m];
  const s48 = item._stats["48h"][m];
  const s90 = item._stats["90d"][m];

  const pCur = cur.avg, vCur = cur.vol;
  if (pCur <= 0 || vCur <= 0) return { suspect: false, reason: "" };

  if (range === "48h" && s48.vol <= 6 && s90.avg > 0 && s90.days >= 3) {
    const ratio = s48.avg / s90.avg;
    if (ratio >= 2.2 && (s48.avg - s90.avg) >= 60) {
      return { suspect: true, reason: `48h 均價為 90 天均價 (${s90.avg} 白金) 的 ${ratio.toFixed(1)} 倍，疑似異常拉抬` };
    }
  }
  if (pCur >= 400 && (s90.vol < 20 || s90.days < 10)) {
    return { suspect: true, reason: `高價 (${pCur} 白金) 但 90 天僅成交 ${s90.vol} 筆（${s90.days} 天），疑似洗錢/無流動` };
  }
  if (pCur >= 150 && (s90.vol < 10 || s90.days < 5)) {
    return { suspect: true, reason: `90 天僅成交 ${s90.vol} 筆（${s90.days} 天），價格缺乏市場支撐` };
  }
  if (pCur >= 50 && s90.vol <= 5 && s90.days <= 3) {
    return { suspect: true, reason: `90 天僅 ${s90.days} 天有成交（共 ${s90.vol} 筆），流動性過低` };
  }
  if (pCur >= 150 && s90.vol <= 15 && s90.minMed > 0 && (s90.maxMed / s90.minMed) >= 4) {
    return { suspect: true, reason: `低流動且 90 天價差波動達 ${(s90.maxMed / s90.minMed).toFixed(1)} 倍` };
  }
  return { suspect: false, reason: "" };
}

function rarityBadgeHtml(rarity) {
  if (!rarity || !RARITY_LABELS[rarity]) return "";
  return `<span class="rarity-badge rarity-${rarity}">${RARITY_LABELS[rarity]}</span>`;
}

function eraBadgeHtml(era) {
  if (!era || !ERA_LABELS[era]) return "";
  return `<span class="era-badge era-${era}">${ERA_LABELS[era]}</span>`;
}

function inferSetSlug(item) {
  if (["warframe", "weapon", "companion"].includes(item.category) && item.slug.endsWith("_set")) {
    return item.slug;
  }
  if (item.category === "prime_part") {
    if (item.set_slug) return item.set_slug;
    if (item.slug.startsWith("kavasa_prime_")) return "kavasa_prime_kubrow_collar_set";
    if (item.slug.includes("_prime_")) return item.slug.split("_prime_")[0] + "_prime_set";
  }
  return "";
}

function buildCompareCaches(items) {
  ["48h", "90d"].forEach(range => {
    const setMap = new Map();
    const partsBySet = new Map();

    items.forEach(it => {
      if (["warframe", "weapon", "companion"].includes(it.category) && it.slug.endsWith("_set")) {
        setMap.set(it.slug, it);
        partsBySet.set(it.slug, []);
      }
    });

    items.forEach(it => {
      if (it.category !== "prime_part") return;
      const targetSet = inferSetSlug(it);
      if (targetSet && partsBySet.has(targetSet)) {
        partsBySet.get(targetSet).push(it);
      }
    });

    const cache = new Map();
    setMap.forEach((setItem, setSlug) => {
      const parts = partsBySet.get(setSlug) || [];
      if (parts.length === 0) return;

      parts.sort((a, b) => a.slug.localeCompare(b.slug));

      let partsTotal = 0, missingPriceCount = 0, totalUnits = 0;
      parts.forEach(p => {
        const qty = p.qty_in_set || 1;
        const pPrice = getMetric(p, range, "max").avg;
        totalUnits += qty;
        if (pPrice > 0) partsTotal += pPrice * qty;
        else missingPriceCount += 1;
      });

      partsTotal = Math.round(partsTotal * 10) / 10;
      const setMetric = getMetric(setItem, range, "max");
      const setPrice = setMetric.avg;
      const hasCompletePrice = setPrice > 0 && missingPriceCount === 0;
      const diff = hasCompletePrice ? Math.round((setPrice - partsTotal) * 10) / 10 : 0;

      cache.set(setSlug, {
        setItem, parts, totalUnits, setPrice, setVol: setMetric.vol,
        partsTotal, missingPriceCount, hasCompletePrice, diff
      });
    });

    compareCache[range] = cache;
  });
}

function getPrimeCompare(item, range) {
  const setSlug = inferSetSlug(item);
  return setSlug ? compareCache[range].get(setSlug) || null : null;
}

function getModSpread(item, range) {
  if (!item.has_rank) return null;
  const r0 = item._stats[range].r0;
  const mx = item._stats[range].max;
  const complete = r0.avg > 0 && mx.avg > 0;
  const diff = complete ? Math.round((mx.avg - r0.avg) * 10) / 10 : 0;
  return { r0Price: r0.avg, r0Vol: r0.vol, maxPrice: mx.avg, maxVol: mx.vol, complete, diff };
}

function getRelicSpread(item, range) {
  if (!item.has_subtype) return null;
  const intact = item._stats[range].r0;
  const rad = item._stats[range].max;
  const complete = intact.avg > 0 && rad.avg > 0;
  const diff = complete ? Math.round((rad.avg - intact.avg) * 10) / 10 : 0;
  return { intactPrice: intact.avg, intactVol: intact.vol, radPrice: rad.avg, radVol: rad.vol, complete, diff };
}

function buildPrimeVerdictBadge(cmp) {
  if (!cmp) return "";
  if (!cmp.hasCompletePrice) return `<span class="verdict-warn">缺價 (${cmp.missingPriceCount} 件無成交)</span>`;
  if (cmp.diff > 0) return `<span class="verdict-parts">分開收省 ${platHtml(cmp.diff)}</span>`;
  if (cmp.diff < 0) return `<span class="verdict-set">買整套省 ${platHtml(Math.abs(cmp.diff))}</span>`;
  return `<span class="verdict-warn">散件與整套同價</span>`;
}

/* ==================== 全站賺錢 CP 值評估 ==================== */
function calcProfitMetrics(item, range, mode) {
  const m = getMetric(item, range, mode);
  const avg = m.avg || 0;
  const vol = m.vol || 0;
  if (avg <= 0 || vol <= 0) {
    return {
      score: 0,
      turnover: 0,
      dailyVol: 0,
      tier: "none",
      label: "無成交",
      reason: "該區間無成交紀錄",
      badgeClass: "verdict-low"
    };
  }

  const daysDiv = range === "90d" ? 90 : 2;
  const dailyVol = Math.round((vol / daysDiv) * 10) / 10;
  const turnover = Math.round(avg * vol);
  const score = Math.round(avg * Math.sqrt(dailyVol));

  let tier = "low", label = "○ 偏冷門", reason = "價格與銷量皆偏低，不建議專程刷", badgeClass = "verdict-low";
  if (score >= 420 && dailyVol >= 8 && avg >= 40) {
    tier = "s";
    label = "🔥 極推搶手";
    reason = "單價夠肥且買家搶著收，刷到秒出";
    badgeClass = "verdict-parts";
  } else if (score >= 160 && dailyVol >= 3 && avg >= 30) {
    tier = "a";
    label = "💎 穩賺主力";
    reason = "價量平衡穩健，出單快又賺得有感";
    badgeClass = "verdict-set";
  } else if (dailyVol >= 15 && avg >= 6) {
    tier = "fast";
    label = "⚡ 薄利快銷";
    reason = "單價不高但走量極快，靠量堆白金";
    badgeClass = "verdict-fast";
  } else if (avg >= 80 && dailyVol < 3) {
    tier = "slow";
    label = "⏳ 高價慢賣";
    reason = "賣一件賺不少，但掛單需要耐心等買家";
    badgeClass = "verdict-warn";
  } else if (score >= 65) {
    tier = "mid";
    label = "● 順手可賣";
    reason = "有基本流動性，手上有多的可掛單出清";
    badgeClass = "verdict-mid";
  }

  return { score, turnover, dailyVol, tier, label, reason, badgeClass };
}

/* ==================== 全站顯眼搜尋下拉選單（空白聚焦列熱門品項） ==================== */
function bindGlobalSearch(inputId, clearId, dropdownId, btnId) {
  const inputEl = document.getElementById(inputId);
  const clearEl = document.getElementById(clearId);
  const dropdownEl = document.getElementById(dropdownId);
  const btnEl = btnId ? document.getElementById(btnId) : null;
  if (!inputEl || !clearEl || !dropdownEl || inputEl.dataset.boundSearch === "1") return;
  inputEl.dataset.boundSearch = "1";

  let lastMatches = [];

  const renderMatches = (list, headingText) => {
    const headHtml = headingText
      ? `<div class="dropdown-section-head">${headingText}</div>`
      : "";
    dropdownEl.innerHTML = headHtml + list.map(it => {
      const dispMode = (it.has_rank || it.has_subtype) ? "r0" : "max";
      const m48 = getMetric(it, "48h", dispMode);
      const extraTag = (it.category === "arcane" || it.category === "mod")
        ? rarityBadgeHtml(it.rarity)
        : (it.category === "relic" ? eraBadgeHtml(it.relic_era) : "");
      return `
        <a class="dropdown-item" href="item.html?slug=${encodeURIComponent(it.slug)}">
          <div class="dropdown-left">
            <img class="dropdown-thumb" src="${getItemThumb(it)}" alt="" onerror="handleImgFallback(this)" />
            <div style="min-width:0;">
              <div class="dropdown-title">
                ${it.name}
                <span class="cat-tag">${CATEGORY_NAMES[it.category] || it.category}</span>
                ${extraTag}
              </div>
              <div class="dropdown-en">${it.en_name || slugToEnglish(it.slug)}</div>
            </div>
          </div>
          <div class="dropdown-right">
            <div class="dropdown-price">${platHtml(m48.avg)}</div>
            <div class="dropdown-vol">48h 成交 ${m48.vol} 筆</div>
          </div>
        </a>
      `;
    }).join("");
  };

  const updateDropdown = (showHotWhenEmpty) => {
    const kw = inputEl.value.trim().toLowerCase();
    clearEl.classList.toggle("hidden", kw.length === 0);

    if (!window.WF_DATA || !Array.isArray(window.WF_DATA.items)) {
      dropdownEl.classList.add("hidden");
      lastMatches = [];
      return;
    }

    if (!kw) {
      if (!showHotWhenEmpty) {
        dropdownEl.classList.add("hidden");
        lastMatches = [];
        return;
      }
      lastMatches = [...window.WF_DATA.items]
        .sort((a, b) => {
          const ma = getMetric(a, "48h", (a.has_rank || a.has_subtype) ? "r0" : "max");
          const mb = getMetric(b, "48h", (b.has_rank || b.has_subtype) ? "r0" : "max");
          return mb.vol - ma.vol;
        })
        .slice(0, 10);
      renderMatches(lastMatches, "🔥 近期熱門交易速選（直接輸入中英文篩選）");
      dropdownEl.classList.remove("hidden");
      return;
    }

    lastMatches = window.WF_DATA.items
      .filter(it =>
        (it.name || "").toLowerCase().includes(kw) ||
        (it.slug || "").toLowerCase().includes(kw) ||
        (it.en_name || "").toLowerCase().includes(kw)
      )
      .sort((a, b) => {
        const aExact = (a.name || "").toLowerCase().startsWith(kw) ? 1 : 0;
        const bExact = (b.name || "").toLowerCase().startsWith(kw) ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        const ma = getMetric(a, "48h", (a.has_rank || a.has_subtype) ? "r0" : "max");
        const mb = getMetric(b, "48h", (b.has_rank || b.has_subtype) ? "r0" : "max");
        return mb.vol - ma.vol;
      })
      .slice(0, 14);

    if (lastMatches.length === 0) {
      dropdownEl.innerHTML = `<div style="padding:14px 16px; color:var(--muted); font-size:0.9rem;">找不到符合「${escapeHtml(inputEl.value)}」的物品</div>`;
    } else {
      renderMatches(lastMatches, "");
    }

    dropdownEl.classList.remove("hidden");
  };

  inputEl.addEventListener("input", () => updateDropdown(true));
  inputEl.addEventListener("focus", () => updateDropdown(true));
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && lastMatches.length > 0) {
      navigateTo(`item.html?slug=${encodeURIComponent(lastMatches[0].slug)}`);
    } else if (e.key === "Escape") {
      dropdownEl.classList.add("hidden");
      inputEl.blur();
    }
  });

  if (btnEl) {
    btnEl.addEventListener("click", () => {
      if (inputEl.value.trim() && lastMatches.length > 0) {
        navigateTo(`item.html?slug=${encodeURIComponent(lastMatches[0].slug)}`);
      } else {
        inputEl.focus();
        updateDropdown(true);
      }
    });
  }

  clearEl.addEventListener("click", () => {
    inputEl.value = "";
    clearEl.classList.add("hidden");
    inputEl.focus();
    updateDropdown(true);
  });

  document.addEventListener("click", (e) => {
    const shell = inputEl.closest(".search-box-wrap");
    if (shell && !shell.contains(e.target)) {
      dropdownEl.classList.add("hidden");
    }
  });
}

/* ==================== 我的收藏清單 & 杜卡德工具 ==================== */
const WATCHLIST_KEY = "wf_watchlist_v1";
let watchlist = {};
try { watchlist = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || "{}"); } catch { watchlist = {}; }

function saveWatchlist() {
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
}

function isSaved(slug) {
  return Object.prototype.hasOwnProperty.call(watchlist, slug);
}

function toggleWatchlist(slug, ev) {
  if (ev) ev.stopPropagation();
  if (isSaved(slug)) delete watchlist[slug];
  else watchlist[slug] = true;
  saveWatchlist();
  if (typeof window.onWatchlistChanged === "function") window.onWatchlistChanged(slug);
}

function getDucatsRatio(item, range) {
  const d = item.ducats || 0;
  const p = getMetric(item, range, "max").avg;
  return (d > 0 && p > 0) ? Math.round((d / p) * 10) / 10 : 0;
}
