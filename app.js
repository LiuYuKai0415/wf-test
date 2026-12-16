const CATEGORY_NAMES = {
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

const PRIME_COMPARE_CATS = new Set(["warframe", "weapon", "companion", "prime_part"]);
const NO_RANK_CATS = new Set(["warframe", "weapon", "companion", "prime_part"]);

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

const PAGE_SIZE = 50;
let currentCategory = "all";
let currentPage = 1;
let totalPages = 1;
let activeItem = null;
let activeDetailTab = "chart";
let chartRange = "90d";
let chartRank = "max";
let priceChart = null;
let volChart = null;
let dataRefDate = new Date();

let compareCache = { "48h": new Map(), "90d": new Map() };
let expandedRows = new Set();

const homeViewEl = document.getElementById("homeView");
const searchHeaderEl = document.getElementById("searchHeader");
const rankingViewEl = document.getElementById("rankingView");
const heroSearchInput = document.getElementById("heroSearchInput");
const clearHeroSearch = document.getElementById("clearHeroSearch");
const searchDropdown = document.getElementById("searchDropdown");
const detailPanel = document.getElementById("detailPanel");
const backToRankBtn = document.getElementById("backToRankBtn");

const timeRangeEl = document.getElementById("timeRange");
const rarityGroupEl = document.getElementById("rarityGroup");
const rarityLabelEl = document.getElementById("rarityLabel");
const rarityFilterEl = document.getElementById("rarityFilter");
const eraGroupEl = document.getElementById("eraGroup");
const eraFilterEl = document.getElementById("eraFilter");
const rankModeGroupEl = document.getElementById("rankModeGroup");
const rankModeLabelEl = document.getElementById("rankModeLabel");
const rankModeEl = document.getElementById("rankMode");
const sortByEl = document.getElementById("sortBy");
const sanityFilterEl = document.getElementById("sanityFilter");
const minVolEl = document.getElementById("minVol");
const tableSearchInputEl = document.getElementById("tableSearchInput");
const compareColHeaderEl = document.getElementById("compareColHeader");
const tableBodyEl = document.getElementById("tableBody");
const paginationBarEl = document.getElementById("paginationBar");

function parseRefDate() {
  const ts = window.WF_DATA && window.WF_DATA.updated_at ? window.WF_DATA.updated_at.slice(0, 10) : "";
  const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function init() {
  if (!window.WF_DATA || !Array.isArray(window.WF_DATA.items)) {
    document.getElementById("heroSub").textContent = "找不到 data.js，請確認 data.js 與 index.html 在同一個資料夾！";
    return;
  }

  dataRefDate = parseRefDate();
  preprocessAllItems(window.WF_DATA.items);
  buildCompareCaches(window.WF_DATA.items);

  const count = window.WF_DATA.items.length;
  document.getElementById("updatedAt").textContent = `收錄 ${count} 件 ｜ ${window.WF_DATA.updated_at.slice(5, 16)}`;

  updateSortOptions(currentCategory);

  heroSearchInput.addEventListener("input", handleHeroSearch);
  heroSearchInput.addEventListener("focus", handleHeroSearch);
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-box-wrap")) {
      searchDropdown.classList.add("hidden");
    }
  });

  clearHeroSearch.addEventListener("click", () => {
    heroSearchInput.value = "";
    clearHeroSearch.classList.add("hidden");
    searchDropdown.classList.add("hidden");
    detailPanel.classList.add("hidden");
    searchHeaderEl.classList.remove("hidden");
    homeViewEl.classList.remove("compact");
    backToRankBtn.classList.add("hidden");
    heroSearchInput.focus();
  });

  const resetAndRender = () => { currentPage = 1; expandedRows.clear(); renderTable(); };
  timeRangeEl.addEventListener("change", resetAndRender);
  rarityFilterEl.addEventListener("change", resetAndRender);
  eraFilterEl.addEventListener("change", resetAndRender);
  rankModeEl.addEventListener("change", resetAndRender);
  sortByEl.addEventListener("change", resetAndRender);
  sanityFilterEl.addEventListener("change", resetAndRender);
  minVolEl.addEventListener("change", resetAndRender);
  tableSearchInputEl.addEventListener("input", resetAndRender);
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

function copyText(text, btnEl) {
  if (!navigator.clipboard) return;
  navigator.clipboard.writeText(text).then(() => {
    const prev = btnEl.textContent;
    btnEl.textContent = "✓ 已複製";
    setTimeout(() => { btnEl.textContent = prev; }, 1200);
  });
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

/* 計算指定天數視窗的加權均價與高低區間 */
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

/* 共用趨勢計算（表格簡潔版與單品詳情頁一致，並做快取） */
function computeWindowTrend(winDays, series90d, s90Avg) {
  const curWin = calcWindowStats(series90d, dataRefDate, -1, winDays);
  const prevWin = calcWindowStats(series90d, dataRefDate, winDays + 1, winDays * 2);

  if (curWin.vol === 0) {
    return { state: "none", pct: null, curWin, baseAvg: 0, baseNote: `近 ${winDays} 天無成交紀錄` };
  }

  let baseAvg = 0, baseNote = "";
  if (prevWin.vol > 0) {
    baseAvg = prevWin.avg;
    baseNote = `對比前 ${winDays} 天均 ${prevWin.avg}p`;
  } else if (s90Avg > 0) {
    baseAvg = s90Avg;
    baseNote = `對比 90 天均 ${s90Avg}p`;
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
    return `<span class="trend-pill none" title="${t.baseNote}"><span class="tp-win">${prefix}</span> 無資料</span>`;
  }
  const sign = t.pct > 0 ? "+" : "";
  const tip = `${prefix}均價 ${t.curWin.avg}p（${sign}${t.pct.toFixed(1)}%），${t.baseNote}`;
  if (t.state === "up") {
    return `<span class="trend-pill up" title="${tip}"><span class="tp-win">${prefix}</span> ▲上漲</span>`;
  }
  if (t.state === "down") {
    return `<span class="trend-pill down" title="${tip}"><span class="tp-win">${prefix}</span> ▼下降</span>`;
  }
  return `<span class="trend-pill flat" title="${tip}"><span class="tp-win">${prefix}</span> ―持平</span>`;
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

  const rangeStr = t.curWin.min === t.curWin.max ? `${t.curWin.min}p` : `${t.curWin.min}~${t.curWin.max}p`;
  const tip = `近 ${winDays} 天均價 ${t.curWin.avg}p（${t.curWin.vol} 筆，高低 ${rangeStr}）${t.baseNote ? "，" + t.baseNote : ""}`;

  return `
    <div class="tele-box ${boxCls}" title="${tip}">
      <div class="tele-label">${label}</div>
      ${valHtml}
      <div class="tele-sub">均 ${t.curWin.avg}p · ${rangeStr}</div>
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
      return { suspect: true, reason: `48h 均價為 90 天均價 (${s90.avg}p) 的 ${ratio.toFixed(1)} 倍，疑似異常拉抬` };
    }
  }
  if (pCur >= 400 && (s90.vol < 20 || s90.days < 10)) {
    return { suspect: true, reason: `高價 (${pCur}p) 但 90 天僅成交 ${s90.vol} 筆（${s90.days} 天），疑似洗錢/無流動` };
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
  if (cmp.diff > 0) return `<span class="verdict-parts">分開收省 ${cmp.diff}p</span>`;
  if (cmp.diff < 0) return `<span class="verdict-set">買整套省 ${Math.abs(cmp.diff)}p</span>`;
  return `<span class="verdict-warn">散件與整套同價</span>`;
}

function updateRankModeDropdown(cat) {
  if (cat === "relic") {
    rankModeGroupEl.classList.remove("hidden");
    rankModeLabelEl.textContent = "遺物精煉基準";
    rankModeEl.innerHTML = `
      <option value="r0" selected>完整均價 (Intact)</option>
      <option value="max">光輝均價 (Radiant)</option>
    `;
  } else if (NO_RANK_CATS.has(cat)) {
    rankModeGroupEl.classList.add("hidden");
    rankModeEl.innerHTML = `<option value="max" selected>均價</option>`;
  } else {
    rankModeGroupEl.classList.remove("hidden");
    rankModeLabelEl.textContent = "價格等級基準";
    rankModeEl.innerHTML = `
      <option value="max" selected>滿級均價 (Max Rank)</option>
      <option value="r0">0 級均價 (Rank 0)</option>
    `;
  }
}

function updateSortOptions(cat) {
  const prev = sortByEl.value;
  const options = [
    { val: "price_desc", text: "價格：由高到低" },
    { val: "price_asc", text: "價格：由低到高" },
    { val: "vol_desc", text: "成交量：由高到低" },
    { val: "name_asc", text: "名稱：A → Z（同系列集中）" },
    { val: "name_desc", text: "名稱：Z → A" },
  ];
  if (PRIME_COMPARE_CATS.has(cat)) {
    options.push(
      { val: "save_parts_desc", text: "比價：分開收省最多" },
      { val: "save_set_desc", text: "比價：買整套省最多" }
    );
  } else if (cat === "mod") {
    options.push({ val: "upgrade_diff_desc", text: "價差：升滿賺最多 (滿等-0等)" });
  } else if (cat === "relic") {
    options.push({ val: "refine_diff_desc", text: "價差：精煉賺最多 (光輝-完整)" });
  }

  sortByEl.innerHTML = options.map(o => `<option value="${o.val}">${o.text}</option>`).join("");
  sortByEl.value = options.some(o => o.val === prev) ? prev : "price_desc";
}

function setActiveNav(navKey) {
  document.querySelectorAll(".nav-link").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.nav === navKey);
  });
}

function openHome(resetSearch = false) {
  backToRankBtn.classList.add("hidden");
  setActiveNav("home");
  homeViewEl.classList.remove("hidden");
  rankingViewEl.classList.add("hidden");
  if (resetSearch) {
    detailPanel.classList.add("hidden");
    searchHeaderEl.classList.remove("hidden");
    homeViewEl.classList.remove("compact");
    heroSearchInput.value = "";
    clearHeroSearch.classList.add("hidden");
  }
  window.scrollTo({ top: 0 });
}

function openCategory(cat) {
  currentCategory = cat;
  currentPage = 1;
  expandedRows.clear();
  setActiveNav(cat);
  homeViewEl.classList.add("hidden");
  rankingViewEl.classList.remove("hidden");
  tableSearchInputEl.value = "";
  rarityFilterEl.value = "all";
  eraFilterEl.value = "all";

  const showRarity = (cat === "arcane" || cat === "mod");
  rarityGroupEl.classList.toggle("hidden", !showRarity);
  if (showRarity) rarityLabelEl.textContent = cat === "arcane" ? "賦能稀有度" : "Mod 稀有度";
  eraGroupEl.classList.toggle("hidden", cat !== "relic");

  updateRankModeDropdown(cat);
  updateSortOptions(cat);
  document.getElementById("rankingTitle").textContent = `${CATEGORY_NAMES[cat]}排行榜`;
  renderTable();
  window.scrollTo({ top: 0 });
}

function returnToRanking() {
  setActiveNav(currentCategory);
  homeViewEl.classList.add("hidden");
  rankingViewEl.classList.remove("hidden");
}

function changePage(delta) {
  const next = currentPage + delta;
  if (next < 1 || next > totalPages) return;
  currentPage = next;
  expandedRows.clear();
  renderTable();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toggleRowBreakdown(slug) {
  if (expandedRows.has(slug)) expandedRows.delete(slug);
  else expandedRows.add(slug);
  renderTable();
}

function handleHeroSearch() {
  const kw = heroSearchInput.value.trim().toLowerCase();
  clearHeroSearch.classList.toggle("hidden", kw.length === 0);

  if (!kw) {
    searchDropdown.classList.add("hidden");
    return;
  }

  const matches = window.WF_DATA.items.filter(it =>
    (it.name || "").toLowerCase().includes(kw) ||
    (it.slug || "").toLowerCase().includes(kw) ||
    (it.en_name || "").toLowerCase().includes(kw)
  ).slice(0, 12);

  if (matches.length === 0) {
    searchDropdown.innerHTML = `<div style="padding:14px 16px; color:var(--muted); font-size:0.9rem;">找不到符合「${heroSearchInput.value}」的物品</div>`;
  } else {
    searchDropdown.innerHTML = matches.map(it => {
      const dispMode = it.has_subtype ? "r0" : "max";
      const m48 = getMetric(it, "48h", dispMode);
      const extraTag = (it.category === "arcane" || it.category === "mod")
        ? rarityBadgeHtml(it.rarity)
        : (it.category === "relic" ? eraBadgeHtml(it.relic_era) : "");
      return `
        <div class="dropdown-item" onclick="showItemDetail('${it.slug}', false)">
          <div class="dropdown-left">
            <img class="dropdown-thumb" src="${it.thumb}" alt="" onerror="this.style.visibility='hidden'" />
            <div>
              <div style="font-weight:600; font-size:0.94rem;">
                ${it.name}
                <span class="cat-tag">${CATEGORY_NAMES[it.category] || it.category}</span>
                ${extraTag}
              </div>
              <div style="font-size:0.76rem; color:var(--muted);">${it.en_name || slugToEnglish(it.slug)}</div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="color:var(--gold); font-weight:700;">${m48.avg} p</div>
            <div style="font-size:0.74rem; color:var(--muted);">48h 量: ${m48.vol}</div>
          </div>
        </div>
      `;
    }).join("");
  }

  searchDropdown.classList.remove("hidden");
}

function switchDetailTab(tabName) {
  activeDetailTab = tabName;
  document.querySelectorAll(".detail-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.getElementById("tabPaneChart").classList.toggle("hidden", tabName !== "chart");
  document.getElementById("tabPaneCompare").classList.toggle("hidden", tabName !== "compare");
  document.getElementById("tabPaneDrops").classList.toggle("hidden", tabName !== "drops");

  if (tabName === "chart") renderCharts();
}

function renderDetailTelemetry(item, rankKey) {
  const effectiveKey = (item.has_subtype || item.has_rank) ? rankKey : "max";
  const m48 = (item._stats["48h"] && item._stats["48h"][effectiveKey]) || item._stats["48h"].max;
  const m90 = (item._stats["90d"] && item._stats["90d"][effectiveKey]) || item._stats["90d"].max;
  const series90d = (item.history && item.history["90d"] && item.history["90d"][effectiveKey]) || [];

  const rarityText = item.rarity && RARITY_LABELS[item.rarity]
    ? RARITY_LABELS[item.rarity]
    : (PRIME_COMPARE_CATS.has(item.category) ? "Prime" : "一般");

  const taxHtml = (typeof item.trading_tax === "number")
    ? `<div class="tele-val" style="color:var(--gold);">${item.trading_tax.toLocaleString()}</div>`
    : `<div class="tele-val muted">待同步資料</div>`;

  const maxVol48 = Math.max(item._stats["48h"].max.vol, item._stats["48h"].r0.vol);
  let liqText = "○ 低流動", liqCls = "muted";
  if (maxVol48 >= 30) { liqText = "🔥 極熱銷"; liqCls = "up"; }
  else if (maxVol48 >= 10) { liqText = "⚡ 高流動"; liqCls = "up"; }
  else if (maxVol48 >= 3) { liqText = "● 中流動"; liqCls = "accent"; }

  let longTrendCls = "";
  let longTrendHtml = `<div class="tele-val muted">暫無對照</div>`;
  if (m48.avg > 0 && m90.avg > 0) {
    const pct = ((m48.avg - m90.avg) / m90.avg) * 100;
    if (pct >= 3) {
      longTrendCls = "trend-up";
      longTrendHtml = `<div class="tele-val up">▲ 偏高 +${pct.toFixed(1)}%</div>`;
    } else if (pct <= -3) {
      longTrendCls = "trend-down";
      longTrendHtml = `<div class="tele-val down">▼ 偏低 ${pct.toFixed(1)}%</div>`;
    } else {
      const sign = pct > 0 ? "+" : "";
      longTrendHtml = `<div class="tele-val">≈ 持平 ${sign}${pct.toFixed(1)}%</div>`;
    }
  }

  const week1Box = buildTrendTelemetryBox("近 1 週浮動 (7D)", 7, series90d, m90.avg);
  const week2Box = buildTrendTelemetryBox("近 2 週浮動 (14D)", 14, series90d, m90.avg);

  document.getElementById("detailTelemetry").innerHTML = `
    <div class="tele-box">
      <div class="tele-label">稀有度</div>
      <div class="tele-val accent">${rarityText}</div>
    </div>
    <div class="tele-box">
      <div class="tele-label">交易稅</div>
      ${taxHtml}
    </div>
    <div class="tele-box">
      <div class="tele-label">市場流動性</div>
      <div class="tele-val ${liqCls}">${liqText}</div>
      <div class="tele-sub">48h 共 ${maxVol48} 筆</div>
    </div>
    ${week1Box}
    ${week2Box}
    <div class="tele-box ${longTrendCls}" title="近 48 小時均價 ${m48.avg}p 對比 90 天長期均價 ${m90.avg}p">
      <div class="tele-label">48h vs 90天</div>
      ${longTrendHtml}
      <div class="tele-sub">90天均 ${m90.avg > 0 ? m90.avg + "p" : "-"}</div>
    </div>
  `;
}

function showItemDetail(slug, fromRanking) {
  const item = window.WF_DATA.items.find(it => it.slug === slug);
  if (!item) return;

  activeItem = item;
  backToRankBtn.classList.toggle("hidden", !fromRanking);

  homeViewEl.classList.remove("hidden");
  homeViewEl.classList.add("compact");
  searchHeaderEl.classList.add("hidden");
  rankingViewEl.classList.add("hidden");
  if (!fromRanking) setActiveNav("home");

  heroSearchInput.value = item.name;
  clearHeroSearch.classList.remove("hidden");
  searchDropdown.classList.add("hidden");

  detailPanel.className = `item-detail-card ${getThemeClass(item)}`;

  const thumbEl = document.getElementById("detailThumb");
  thumbEl.src = item.thumb;
  thumbEl.style.visibility = item.thumb ? "visible" : "hidden";

  const enName = item.en_name || slugToEnglish(item.slug);
  const wikiUrl = buildWikiUrl(item);
  const updText = item.updated_at ? `更新於 ${item.updated_at.slice(5, 16)}` : "";

  const eraTag = item.category === "relic" ? eraBadgeHtml(item.relic_era) : "";
  const rankPill = item.has_rank ? `<span class="eyebrow-pill">最高等級 R${item.max_rank}</span>` : "";
  document.getElementById("detailEyebrow").innerHTML = `
    <span class="eyebrow-pill">${CATEGORY_NAMES[item.category] || item.category}</span>
    ${rankPill}
    ${eraTag}
    ${updText ? `<span>• ${updText}</span>` : ""}
  `;

  document.getElementById("detailNameZh").textContent = item.name;
  document.getElementById("detailNameEn").textContent = enName;

  const bulkHtml = item.bulk_tradable
    ? `<span class="chip-action bulk-tag">⚡ 可批量交易</span>`
    : "";
  document.getElementById("detailQuickLinks").innerHTML = `
    <a class="chip-action" href="${wikiUrl}" target="_blank" rel="noopener">📖 官方維基 ↗</a>
    <button class="chip-action" onclick="copyText('${enName.replace(/'/g, "\\'")}', this)">📋 複製英文名</button>
    <button class="chip-action" onclick="copyText('${item.name.replace(/'/g, "\\'")}', this)">📋 複製中文名</button>
    ${bulkHtml}
  `;

  document.getElementById("detailWfmLink").href = item.url;

  const rankWrap = document.getElementById("chartRankWrap");
  const rankLabel = document.getElementById("chartRankLabel");
  const rankSelect = document.getElementById("chartRankSelect");

  if (item.has_subtype) {
    rankWrap.classList.remove("hidden");
    rankLabel.textContent = "遺物精煉等級";
    rankSelect.innerHTML = `
      <option value="r0">精煉: 完整 (Intact)</option>
      <option value="exc">精煉: 優良 (Exceptional)</option>
      <option value="flaw">精煉: 無瑕 (Flawless)</option>
      <option value="max">精煉: 光輝 (Radiant)</option>
    `;
    chartRank = fromRanking ? rankModeEl.value : "r0";
    rankSelect.value = chartRank;
  } else if (item.has_rank) {
    rankWrap.classList.remove("hidden");
    rankLabel.textContent = "等級篩選";
    rankSelect.innerHTML = `
      <option value="max">等級: 滿等 (R${item.max_rank})</option>
      <option value="r0">等級: 0</option>
    `;
    chartRank = fromRanking ? rankModeEl.value : "max";
    rankSelect.value = chartRank;
  } else {
    rankWrap.classList.add("hidden");
    chartRank = "max";
  }

  renderDetailTelemetry(item, chartRank);
  renderDetailKpi(item);
  renderDetailCompareTab(item);
  renderDetailDropsTab(item, wikiUrl);

  detailPanel.classList.remove("hidden");
  switchDetailTab("chart");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderDetailKpi(item) {
  const kpiEl = document.getElementById("detailKpiStrip");
  if (item.has_subtype) {
    const i48 = item._stats["48h"].r0, r48 = item._stats["48h"].max;
    const i90 = item._stats["90d"].r0, r90 = item._stats["90d"].max;
    kpiEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">完整 (Intact) 48h 均價</div>
        <div class="kpi-value">${i48.avg} 白金</div>
        <div class="kpi-sub">48h 成交 ${i48.vol} 筆 ｜ 90天均 ${i90.avg}p</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">光輝 (Radiant) 48h 均價</div>
        <div class="kpi-value">${r48.avg} 白金</div>
        <div class="kpi-sub">48h 成交 ${r48.vol} 筆 ｜ 90天均 ${r90.avg}p</div>
      </div>
    `;
  } else if (item.has_rank) {
    const mx48 = item._stats["48h"].max, r048 = item._stats["48h"].r0;
    const mx90 = item._stats["90d"].max, r090 = item._stats["90d"].r0;
    kpiEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">滿級 (R${item.max_rank}) 48h 均價</div>
        <div class="kpi-value">${mx48.avg} 白金</div>
        <div class="kpi-sub">48h 成交 ${mx48.vol} 筆 ｜ 90天均 ${mx90.avg}p</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">0 級 (R0) 48h 均價</div>
        <div class="kpi-value">${r048.avg} 白金</div>
        <div class="kpi-sub">48h 成交 ${r048.vol} 筆 ｜ 90天均 ${r090.avg}p</div>
      </div>
    `;
  } else {
    const m48 = item._stats["48h"].max, m90 = item._stats["90d"].max;
    const cmp = getPrimeCompare(item, "48h");
    const cmpCard = cmp ? `
      <div class="kpi-card">
        <div class="kpi-label">散件 vs 整套建議（48h）</div>
        <div style="margin-top:6px;">${buildPrimeVerdictBadge(cmp)}</div>
        <div class="kpi-sub" style="color:var(--muted); margin-top:6px;">整套 ${cmp.setPrice}p vs 散件和 ${cmp.partsTotal}p</div>
      </div>
    ` : "";
    kpiEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">48 小時成交均價</div>
        <div class="kpi-value">${m48.avg} 白金</div>
        <div class="kpi-sub">48h 成交 ${m48.vol} 筆</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">90 天長期均價</div>
        <div class="kpi-value" style="color:#d6e0ea;">${m90.avg} 白金</div>
        <div class="kpi-sub" style="color:var(--muted);">90天共 ${m90.vol} 筆（${m90.days} 天有交易）</div>
      </div>
      ${cmpCard}
    `;
  }
}

function renderDetailCompareTab(item) {
  const container = document.getElementById("tabPaneCompare");
  const cmp48 = getPrimeCompare(item, "48h");

  if (cmp48) {
    const cmp90 = getPrimeCompare(item, "90d");
    const s = cmp48.setItem;
    const partsHtml = cmp48.parts.map(p => {
      const qty = p.qty_in_set || 1;
      const p48 = getMetric(p, "48h", "max");
      const p90 = getMetric(p, "90d", "max");
      const isCurrent = p.slug === item.slug;
      return `
        <div class="part-mini-card ${isCurrent ? "current-part" : ""}">
          <div>
            <div style="font-size:0.88rem; font-weight:700;">
              ${p.name}${qty > 1 ? `<span class="qty-tag">×${qty}</span>` : ""}
            </div>
            <div style="font-size:0.78rem; color:var(--muted);">
              48h：<strong style="color:var(--gold);">${p48.avg}p</strong> (${p48.vol}筆) ｜ 90天：${p90.avg}p
            </div>
          </div>
          <div style="display:flex; gap:5px;">
            ${!isCurrent ? `<button class="mini-btn" onclick="showItemDetail('${p.slug}', false)">切換</button>` : ""}
            <a class="mini-btn" href="${p.url}" target="_blank" rel="noopener">WFM ↗</a>
          </div>
        </div>
      `;
    }).join("");

    container.innerHTML = `
      <div class="subpanel-box">
        <div class="subpanel-title">
          <span>${s.name} — 整套 vs 分開收散件比價</span>
          <div>${buildPrimeVerdictBadge(cmp48)}</div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:18px; font-size:0.88rem; color:var(--muted); margin-bottom:14px;">
          <div>48h 整套：<strong style="color:var(--gold);">${cmp48.setPrice}p</strong> vs 散件和 <strong style="color:var(--green);">${cmp48.partsTotal}p</strong></div>
          ${cmp90 ? `<div>90天 整套：<strong style="color:#d6e0ea;">${cmp90.setPrice}p</strong> vs 散件和 <strong>${cmp90.partsTotal}p</strong></div>` : ""}
        </div>
        <div class="parts-breakdown">${partsHtml}</div>
      </div>
    `;
    return;
  }

  if (item.has_subtype) {
    const cards = RELIC_TIER_INFO.map(tier => {
      const m48 = item._stats["48h"][tier.key] || { avg: 0, vol: 0 };
      const m90 = item._stats["90d"][tier.key] || { avg: 0, vol: 0 };
      return `
        <div class="part-mini-card">
          <div>
            <div style="font-size:0.9rem; font-weight:700;">${tier.label}</div>
            <div style="font-size:0.78rem; color:var(--muted);">
              48h：<strong style="color:var(--gold);">${m48.avg > 0 ? m48.avg + "p" : "無成交"}</strong> (${m48.vol}筆)
            </div>
            <div style="font-size:0.76rem; color:var(--muted);">
              90天：${m90.avg > 0 ? m90.avg + "p" : "無成交"} (${m90.vol}筆)
            </div>
          </div>
          <button class="mini-btn" onclick="openRelicChartTier('${item.slug}', '${tier.key}')">看曲線</button>
        </div>
      `;
    }).join("");

    container.innerHTML = `
      <div class="subpanel-box">
        <div class="subpanel-title"><span>遺物四階精煉價差對照</span></div>
        <div class="parts-breakdown">${cards}</div>
      </div>
    `;
    return;
  }

  if (item.has_rank) {
    const sp48 = getModSpread(item, "48h");
    const sp90 = getModSpread(item, "90d");
    container.innerHTML = `
      <div class="subpanel-box">
        <div class="subpanel-title">
          <span>0 等 vs 滿等 (R${item.max_rank}) 強化價差</span>
          ${sp48.complete ? `<span class="${sp48.diff > 0 ? "verdict-parts" : "verdict-warn"}">48h 升滿 ${sp48.diff > 0 ? "+" : ""}${sp48.diff}p</span>` : ""}
        </div>
        <div class="parts-breakdown">
          <div class="part-mini-card">
            <div>
              <div style="font-weight:700;">0 級 (Rank 0)</div>
              <div style="font-size:0.8rem; color:var(--muted);">48h：<strong style="color:var(--gold);">${sp48.r0Price}p</strong> (${sp48.r0Vol}筆)</div>
              <div style="font-size:0.78rem; color:var(--muted);">90天：${sp90.r0Price}p (${sp90.r0Vol}筆)</div>
            </div>
          </div>
          <div class="part-mini-card">
            <div>
              <div style="font-weight:700;">滿級 (Rank ${item.max_rank})</div>
              <div style="font-size:0.8rem; color:var(--muted);">48h：<strong style="color:var(--gold);">${sp48.maxPrice}p</strong> (${sp48.maxVol}筆)</div>
              <div style="font-size:0.78rem; color:var(--muted);">90天：${sp90.maxPrice}p (${sp90.maxVol}筆)</div>
            </div>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const m48 = item._stats["48h"].max, m90 = item._stats["90d"].max;
  container.innerHTML = `
    <div class="subpanel-box">
      <div class="subpanel-title"><span>短期 (48h) vs 長期 (90天) 區間對照</span></div>
      <div class="parts-breakdown">
        <div class="part-mini-card">
          <div>
            <div style="font-weight:700;">近 48 小時</div>
            <div style="font-size:0.82rem; color:var(--muted);">均價 <strong style="color:var(--gold);">${m48.avg}p</strong> ｜ 成交 ${m48.vol} 筆</div>
          </div>
        </div>
        <div class="part-mini-card">
          <div>
            <div style="font-weight:700;">近 90 天</div>
            <div style="font-size:0.82rem; color:var(--muted);">均價 <strong style="color:var(--gold);">${m90.avg}p</strong> ｜ 成交 ${m90.vol} 筆（${m90.days} 天）</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderDetailDropsTab(item, wikiUrl) {
  const container = document.getElementById("tabPaneDrops");

  const descHtml = item.description
    ? `<div class="subpanel-box">
         <div class="subpanel-title"><span>物品描述</span></div>
         <p style="font-size:0.9rem; color:#cfd8e2; line-height:1.65;">${item.description}</p>
       </div>`
    : "";

  let dropsHtml = "";
  if (Array.isArray(item.drops) && item.drops.length > 0) {
    const list = item.drops.map(d => `
      <div class="drop-item-card">
        <span style="color:var(--text);">${d.location || d[0]}</span>
        <strong style="color:var(--teal); white-space:nowrap;">${d.chance || d[1] || ""}</strong>
      </div>
    `).join("");
    dropsHtml = `
      <div class="subpanel-box">
        <div class="subpanel-title"><span>主要掉落來源</span></div>
        <div class="drop-list">${list}</div>
      </div>
    `;
  } else {
    dropsHtml = `
      <div class="subpanel-box">
        <div class="subpanel-title">
          <span>掉落來源與物品描述</span>
          <a class="mini-btn" href="${wikiUrl}" target="_blank" rel="noopener">直接開官方 Wiki 查掉落 ↗</a>
        </div>
        <div class="drop-placeholder">
          目前為純外觀預覽模式，<code>data.js</code> 尚未寫入交易稅、描述與掉落表。<br/>
          確認外觀滿意後，更新 <code>fetch_data.py</code> 跑一次 3 秒的 <code>--meta</code> 就會自動填滿這個區塊！
        </div>
      </div>
    `;
  }

  container.innerHTML = descHtml + dropsHtml;
}

function setChartRange(range) {
  chartRange = range;
  document.getElementById("tab48h").classList.toggle("active", range === "48h");
  document.getElementById("tab90d").classList.toggle("active", range === "90d");
  renderCharts();
}

function setChartRank(rank) {
  chartRank = rank;
  if (activeItem) renderDetailTelemetry(activeItem, rank);
  renderCharts();
}

function renderCharts() {
  if (!activeItem || activeDetailTab !== "chart") return;

  const hist = activeItem.history && activeItem.history[chartRange];
  const series = hist ? (hist[chartRank] || []) : [];

  const noDataEl = document.getElementById("chartNoData");
  const wrapperEl = document.getElementById("chartsWrapper");

  if (!series || series.length === 0) {
    noDataEl.classList.remove("hidden");
    wrapperEl.classList.add("hidden");
    return;
  }

  noDataEl.classList.add("hidden");
  wrapperEl.classList.remove("hidden");

  const labels = series.map(p => p[0]);
  const medians = series.map(p => p[1]);
  const avgs = series.map(p => p[2]);
  const smas = series.map(p => p[3]);
  const dTops = series.map(p => p[4]);
  const dBots = series.map(p => p[5]);
  const vols = series.map(p => p[6]);

  const showMedian = document.getElementById("chkMedian").checked;
  const showSma = document.getElementById("chkSma").checked;
  const showDonch = document.getElementById("chkDonch").checked;
  const showAvg = document.getElementById("chkAvg").checked;

  if (priceChart) priceChart.destroy();
  if (volChart) volChart.destroy();

  const datasets = [];

  if (showDonch) {
    datasets.push({
      label: "唐奇安下軌",
      data: dBots,
      borderColor: "transparent",
      backgroundColor: "transparent",
      pointRadius: 0,
      fill: false,
      tension: 0.25,
      spanGaps: true,
    });
    datasets.push({
      label: "唐奇安通道",
      data: dTops,
      borderColor: "#36a39e",
      borderWidth: 0,
      backgroundColor: "rgba(54, 163, 158, 0.16)",
      pointRadius: 0,
      fill: "-1",
      tension: 0.25,
      spanGaps: true,
    });
  }

  if (showSma) {
    datasets.push({
      label: "簡易移動平均",
      data: smas,
      borderColor: "#9aa5b1",
      backgroundColor: "#9aa5b1",
      borderWidth: 1.6,
      pointRadius: 0,
      pointHoverRadius: 4,
      tension: 0.35,
      spanGaps: true,
    });
  }

  if (showAvg) {
    datasets.push({
      label: "平均價格",
      data: avgs,
      borderColor: "#e05d6f",
      backgroundColor: "#e05d6f",
      borderWidth: 1.8,
      pointRadius: 0,
      pointHoverRadius: 4,
      tension: 0.2,
      spanGaps: true,
    });
  }

  if (showMedian) {
    datasets.push({
      label: "中價",
      data: medians,
      borderColor: "#5294ff",
      backgroundColor: "#5294ff",
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 5,
      tension: 0.15,
      spanGaps: true,
    });
  }

  priceChart = new Chart(document.getElementById("priceCanvas"), {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#1b2329",
          borderColor: "#2e3b44",
          borderWidth: 1,
          multiKeyBackground: "#1b2329",
          boxPadding: 6,
          filter: (item) => item.dataset.label !== "唐奇安下軌",
          callbacks: {
            labelColor: (ctx) => {
              const lbl = ctx.dataset.label;
              if (lbl === "中價") return { borderColor: "#5294ff", backgroundColor: "#5294ff", borderRadius: 2 };
              if (lbl === "簡易移動平均") return { borderColor: "#9aa5b1", backgroundColor: "#9aa5b1", borderRadius: 2 };
              if (lbl === "平均價格") return { borderColor: "#e05d6f", backgroundColor: "#e05d6f", borderRadius: 2 };
              if (lbl === "唐奇安通道") return { borderColor: "#36a39e", backgroundColor: "rgba(54, 163, 158, 0.65)", borderRadius: 2 };
              return { borderColor: "#36a39e", backgroundColor: "#36a39e", borderRadius: 2 };
            },
            label: (ctx) => {
              if (ctx.dataset.label === "唐奇安通道") {
                const top = dTops[ctx.dataIndex];
                const bot = dBots[ctx.dataIndex];
                return `唐奇安通道: ${bot ?? "-"} ~ ${top ?? "-"} 白金`;
              }
              return `${ctx.dataset.label}: ${ctx.parsed.y} 白金`;
            }
          }
        }
      },
      scales: {
        x: { display: false },
        y: {
          grid: { color: "rgba(255,255,255,0.05)", borderDash: [3, 3] },
          ticks: { color: "#7f8d99", font: { size: 11 } }
        }
      }
    }
  });

  volChart = new Chart(document.getElementById("volCanvas"), {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "成交數量",
        data: vols,
        backgroundColor: "rgba(54, 163, 158, 0.6)",
        hoverBackgroundColor: "#36a39e",
        borderRadius: 2,
        maxBarThickness: 12,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#1b2329",
          borderColor: "#2e3b44",
          borderWidth: 1,
          multiKeyBackground: "#1b2329",
          boxPadding: 6,
          callbacks: {
            labelColor: () => ({ borderColor: "#36a39e", backgroundColor: "#36a39e", borderRadius: 2 }),
            label: (ctx) => `成交數量: ${ctx.parsed.y} 筆`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#7f8d99", font: { size: 11 }, maxTicksLimit: 12, maxRotation: 25 }
        },
        y: {
          position: "right",
          beginAtZero: true,
          grid: { color: "rgba(255,255,255,0.05)" },
          ticks: { color: "#7f8d99", font: { size: 11 }, precision: 0 }
        }
      }
    }
  });
}

function renderPrimeBreakdownRow(item, cmp, range, colCount) {
  const s = cmp.setItem;
  const rangeText = range === "90d" ? "90天" : "48h";
  const partsHtml = cmp.parts.map(p => {
    const qty = p.qty_in_set || 1;
    const pm = getMetric(p, range, "max");
    const subtotal = Math.round(pm.avg * qty * 10) / 10;
    const isCurrent = p.slug === item.slug;
    return `
      <div class="part-mini-card ${isCurrent ? "current-part" : ""}">
        <div>
          <div style="font-size:0.86rem; font-weight:600;">
            ${p.name}${qty > 1 ? `<span class="qty-tag">×${qty}</span>` : ""}
          </div>
          <div style="font-size:0.76rem; color:var(--muted);">
            單價 ${pm.avg}p${qty > 1 ? `（小計 ${subtotal}p）` : ""} ｜ ${rangeText} 量 ${pm.vol}
          </div>
        </div>
        <div style="display:flex; gap:5px;">
          <button class="mini-btn" onclick="showItemDetail('${p.slug}', true)">圖表</button>
          <a class="mini-btn" href="${p.url}" target="_blank" rel="noopener">WFM ↗</a>
        </div>
      </div>
    `;
  }).join("");

  return `
    <tr class="expand-row">
      <td colspan="${colCount}">
        <div class="breakdown-header">
          <div>
            <strong>${s.name}</strong>
            <span style="color:var(--muted); margin-left:8px;">
              ${rangeText} 整套 <span style="color:var(--gold); font-weight:700;">${cmp.setPrice}p</span>
              （量 ${cmp.setVol}） vs 散件共 ${cmp.totalUnits} 件加總
              <span style="color:var(--green); font-weight:700;">${cmp.partsTotal}p</span>
            </span>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="mini-btn" onclick="showItemDetail('${s.slug}', true)">看整套圖表</button>
            <a class="mini-btn" href="${s.url}" target="_blank" rel="noopener">整套 WFM ↗</a>
          </div>
        </div>
        <div class="parts-breakdown">${partsHtml}</div>
      </td>
    </tr>
  `;
}

function renderRelicBreakdownRow(item, range, colCount) {
  const rangeText = range === "90d" ? "90天" : "48h";
  const cardsHtml = RELIC_TIER_INFO.map(tier => {
    const m = item._stats[range][tier.key] || { avg: 0, vol: 0 };
    const isCurrent = rankModeEl.value === tier.key;
    return `
      <div class="part-mini-card ${isCurrent ? "current-part" : ""}">
        <div>
          <div style="font-size:0.88rem; font-weight:600;">${tier.label}</div>
          <div style="font-size:0.78rem; color:var(--muted);">
            ${rangeText} 均價 <strong style="color:var(--gold);">${m.avg > 0 ? m.avg + "p" : "無成交"}</strong> ｜ 量 ${m.vol} 筆
          </div>
        </div>
        <button class="mini-btn" onclick="openRelicChartTier('${item.slug}', '${tier.key}')">看圖表</button>
      </div>
    `;
  }).join("");

  return `
    <tr class="expand-row">
      <td colspan="${colCount}">
        <div class="breakdown-header">
          <div><strong>${item.name} — 四階精煉行情對照（${rangeText}）</strong></div>
          <a class="mini-btn" href="${item.url}" target="_blank" rel="noopener">前往 WFM ↗</a>
        </div>
        <div class="parts-breakdown">${cardsHtml}</div>
      </td>
    </tr>
  `;
}

function openRelicChartTier(slug, tierKey) {
  showItemDetail(slug, true);
  chartRank = tierKey;
  document.getElementById("chartRankSelect").value = tierKey;
  renderDetailTelemetry(activeItem, tierKey);
  switchDetailTab("chart");
}

function renderTable() {
  const items = window.WF_DATA.items;
  const range = timeRangeEl.value;
  const rangeText = range === "90d" ? "90天" : "48h";
  const mode = rankModeEl.value;
  const sortBy = sortByEl.value;
  const sanityMode = sanityFilterEl.value;
  const minVol = Number(minVolEl.value);
  const rarity = (currentCategory === "arcane" || currentCategory === "mod") ? rarityFilterEl.value : "all";
  const era = currentCategory === "relic" ? eraFilterEl.value : "all";
  const keyword = tableSearchInputEl.value.trim().toLowerCase();

  const isPrimeCat = PRIME_COMPARE_CATS.has(currentCategory);
  const isModCat = currentCategory === "mod";
  const isRelicCat = currentCategory === "relic";
  const showCompareCol = isPrimeCat || isModCat || isRelicCat;
  const colCount = showCompareCol ? 7 : 6;

  compareColHeaderEl.classList.toggle("hidden", !showCompareCol);
  if (isPrimeCat) compareColHeaderEl.textContent = "散件 vs 整套比價";
  else if (isModCat) compareColHeaderEl.textContent = "0等 vs 滿等價差";
  else if (isRelicCat) compareColHeaderEl.textContent = "完整 vs 光輝價差";

  if (isRelicCat) {
    document.getElementById("priceColHeader").textContent = (mode === "max" ? "光輝 " : "完整 ") + rangeText + " 均價";
  } else if (NO_RANK_CATS.has(currentCategory)) {
    document.getElementById("priceColHeader").textContent = `${rangeText} 均價`;
  } else {
    document.getElementById("priceColHeader").textContent = (mode === "max" ? "滿級 " : "0 級 ") + rangeText + " 均價";
  }
  document.getElementById("volColHeader").textContent = `${rangeText} 成交量`;

  let blockedCount = 0;
  let filtered = [];

  for (const item of items) {
    if (currentCategory !== "all" && item.category !== currentCategory) continue;
    if (rarity !== "all" && item.rarity !== rarity) continue;
    if (era !== "all" && item.relic_era !== era) continue;

    const m = getMetric(item, range, mode);
    if (m.vol < minVol) continue;

    if (keyword) {
      const matchName = (item.name || "").toLowerCase().includes(keyword);
      const matchSlug = (item.slug || "").toLowerCase().includes(keyword);
      if (!matchName && !matchSlug) continue;
    }

    const sanity = evaluatePriceSanity(item, mode, range);
    if (sanity.suspect) blockedCount += 1;

    if (sanityMode === "hide" && sanity.suspect) continue;
    if (sanityMode === "only_suspect" && !sanity.suspect) continue;

    filtered.push({ item, metric: m, sanity });
  }

  filtered.sort((a, b) => {
    const pA = a.metric.avg, pB = b.metric.avg;
    const vA = a.metric.vol, vB = b.metric.vol;

    if (sortBy === "price_desc") return pB - pA;
    if (sortBy === "price_asc") return pA - pB;
    if (sortBy === "vol_desc") return vB - vA;
    if (sortBy === "name_asc") return (a.item.slug || "").localeCompare(b.item.slug || "");
    if (sortBy === "name_desc") return (b.item.slug || "").localeCompare(a.item.slug || "");

    if (sortBy === "save_parts_desc" || sortBy === "save_set_desc") {
      const cmpA = getPrimeCompare(a.item, range);
      const cmpB = getPrimeCompare(b.item, range);
      const okA = !!(cmpA && cmpA.hasCompletePrice);
      const okB = !!(cmpB && cmpB.hasCompletePrice);
      if (okA !== okB) return okA ? -1 : 1;
      if (!okA) return pB - pA;
      return sortBy === "save_parts_desc" ? (cmpB.diff - cmpA.diff) : (cmpA.diff - cmpB.diff);
    }

    if (sortBy === "upgrade_diff_desc") {
      const spA = getModSpread(a.item, range);
      const spB = getModSpread(b.item, range);
      const okA = !!(spA && spA.complete);
      const okB = !!(spB && spB.complete);
      if (okA !== okB) return okA ? -1 : 1;
      if (!okA) return pB - pA;
      return spB.diff - spA.diff;
    }

    if (sortBy === "refine_diff_desc") {
      const spA = getRelicSpread(a.item, range);
      const spB = getRelicSpread(b.item, range);
      const okA = !!(spA && spA.complete);
      const okB = !!(spB && spB.complete);
      if (okA !== okB) return okA ? -1 : 1;
      if (!okA) return pB - pA;
      return spB.diff - spA.diff;
    }
    return 0;
  });

  totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;

  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  const blockNote = (sanityMode === "hide" && blockedCount > 0)
    ? ` ｜ 已自動攔截 ${blockedCount} 筆疑似洗錢/異常低量品`
    : "";
  document.getElementById("statusText").textContent =
    `統計：${rangeText}均價 ｜ 共 ${filtered.length} 筆（第 ${filtered.length ? startIdx + 1 : 0}～${startIdx + pageRows.length} 筆）${blockNote}`;

  if (pageRows.length === 0) {
    tableBodyEl.innerHTML = `<tr><td colspan="${colCount}" class="empty-msg">沒有符合篩選條件的物品</td></tr>`;
    paginationBarEl.classList.add("hidden");
    return;
  }

  tableBodyEl.innerHTML = pageRows.map(({ item, metric, sanity }, idx) => {
    const rank = startIdx + idx + 1;
    const rankClass = (sortBy.startsWith("name") ? "" : (rank <= 3 ? `rank-${rank}` : ""));
    const mainPrice = metric.avg;
    const mainVol = metric.vol;

    let subText = item.has_rank
      ? `最高等級 R${item.max_rank}`
      : (CATEGORY_NAMES[item.category] || "無等級");
    if (item.category === "prime_part") {
      const qtyNote = item.qty_in_set > 1 ? ` ｜ 整套需 ×${item.qty_in_set}` : "";
      subText = `${item.slug}${qtyNote}`;
    } else if (item.category === "relic") {
      subText = item.slug;
    }

    let altLabel = "無等級區分";
    if (item.has_subtype) {
      const other = getMetric(item, range, mode === "max" ? "r0" : "max");
      altLabel = mode === "max" ? `完整均價：${other.avg} p` : `光輝均價：${other.avg} p`;
    } else if (item.has_rank) {
      const other = getMetric(item, range, mode === "max" ? "r0" : "max");
      altLabel = mode === "max" ? `R0 均價：${other.avg} p` : `滿級 (R${item.max_rank})：${other.avg} p`;
    }

    // 近 1 週 / 近 2 週簡潔走勢標籤
    const trends = getItemTrends(item, mode);
    const trendTd = `
      <td class="trend-cell">
        <div class="trend-pills">
          ${renderSimpleTrendPill("1週", trends.w1)}
          ${renderSimpleTrendPill("2週", trends.w2)}
        </div>
      </td>
    `;

    let compareTd = "";
    let breakdownTr = "";

    if (isPrimeCat) {
      const cmp = getPrimeCompare(item, range);
      const isOpen = expandedRows.has(item.slug);
      if (cmp) {
        compareTd = `
          <td class="cmp-cell" onclick="event.stopPropagation()">
            <div class="cmp-top">
              ${buildPrimeVerdictBadge(cmp)}
              <button class="detail-toggle-btn ${isOpen ? "open" : ""}" onclick="toggleRowBreakdown('${item.slug}')">
                明細 ${isOpen ? "▴" : "▾"}
              </button>
            </div>
            <div class="cmp-sub">整套 ${cmp.setPrice}p ｜ 散件和 ${cmp.partsTotal}p</div>
          </td>
        `;
        if (isOpen) breakdownTr = renderPrimeBreakdownRow(item, cmp, range, colCount);
      } else {
        compareTd = `<td class="cmp-cell" style="color:var(--muted); font-size:0.82rem;">無對應套組</td>`;
      }
    } else if (isModCat) {
      const sp = getModSpread(item, range);
      if (!sp) {
        compareTd = `<td class="cmp-cell" style="color:var(--muted); font-size:0.82rem;">無等級強化</td>`;
      } else {
        let badgeHtml = `<span class="verdict-warn">單邊無成交</span>`;
        if (sp.complete) {
          if (sp.diff > 0) badgeHtml = `<span class="verdict-parts">升滿 +${sp.diff}p</span>`;
          else if (sp.diff < 0) badgeHtml = `<span class="verdict-set">滿等反低 ${Math.abs(sp.diff)}p</span>`;
          else badgeHtml = `<span class="verdict-warn">0等與滿等同價</span>`;
        }
        compareTd = `
          <td class="cmp-cell">
            <div class="cmp-top">${badgeHtml}</div>
            <div class="cmp-sub">0等 ${sp.r0Price}p ｜ 滿等(R${item.max_rank}) ${sp.maxPrice}p</div>
          </td>
        `;
      }
    } else if (isRelicCat) {
      const sp = getRelicSpread(item, range);
      const isOpen = expandedRows.has(item.slug);
      if (!sp) {
        compareTd = `<td class="cmp-cell" style="color:var(--muted); font-size:0.8rem;">請執行 python fetch_data.py --relics 啟用精煉對照</td>`;
      } else {
        let badgeHtml = `<span class="verdict-warn">單邊無成交</span>`;
        if (sp.complete) {
          if (sp.diff > 0) badgeHtml = `<span class="verdict-parts">精煉 +${sp.diff}p</span>`;
          else if (sp.diff < 0) badgeHtml = `<span class="verdict-set">完整反高 ${Math.abs(sp.diff)}p</span>`;
          else badgeHtml = `<span class="verdict-warn">完整與光輝同價</span>`;
        }
        compareTd = `
          <td class="cmp-cell" onclick="event.stopPropagation()">
            <div class="cmp-top">
              ${badgeHtml}
              <button class="detail-toggle-btn ${isOpen ? "open" : ""}" onclick="toggleRowBreakdown('${item.slug}')">
                明細 ${isOpen ? "▴" : "▾"}
              </button>
            </div>
            <div class="cmp-sub">完整 ${sp.intactPrice}p ｜ 光輝 ${sp.radPrice}p</div>
          </td>
        `;
        if (isOpen) breakdownTr = renderRelicBreakdownRow(item, range, colCount);
      }
    }

    const extraBadge = (item.category === "arcane" || item.category === "mod")
      ? rarityBadgeHtml(item.rarity)
      : (item.category === "relic" ? eraBadgeHtml(item.relic_era) : "");
    const warnBadge = sanity.suspect
      ? `<span class="suspect-badge" title="${sanity.reason}">⚠ 疑似異常</span>`
      : "";
    const warnNote = sanity.suspect
      ? `<div class="item-warn-note">${sanity.reason}</div>`
      : "";

    return `
      <tr class="clickable-row" onclick="showItemDetail('${item.slug}', true)">
        <td class="rank-num ${rankClass}">#${rank}</td>
        <td>
          <div class="item-cell">
            <img class="item-thumb" src="${item.thumb}" alt="" onerror="this.style.visibility='hidden'" />
            <div>
              <div class="item-name">${item.name}${extraBadge}${warnBadge}</div>
              <div class="item-sub">${subText}</div>
              ${warnNote}
            </div>
          </div>
        </td>
        ${trendTd}
        ${compareTd}
        <td>
          <div class="price-main">${mainPrice} 白金</div>
          <div class="price-alt">${altLabel}</div>
        </td>
        <td>
          <span class="vol-badge ${mainVol < 3 ? 'vol-low' : ''}">${mainVol} 筆</span>
        </td>
        <td onclick="event.stopPropagation()">
          <a class="wfm-btn" href="${item.url}" target="_blank" rel="noopener">前往 WFM ↗</a>
        </td>
      </tr>
      ${breakdownTr}
    `;
  }).join("");

  if (totalPages > 1) {
    paginationBarEl.classList.remove("hidden");
    document.getElementById("pageInfo").textContent = `第 ${currentPage} / ${totalPages} 頁`;
    document.getElementById("prevPageBtn").disabled = currentPage <= 1;
    document.getElementById("nextPageBtn").disabled = currentPage >= totalPages;
  } else {
    paginationBarEl.classList.add("hidden");
  }
}

init();