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

let dataRefDate = new Date();
let compareCache = { "48h": new Map(), "90d": new Map() };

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
  return true;
}

function renderNavbar(activeNavKey) {
  const navEl = document.getElementById("navbar");
  if (!navEl) return;

  const catLinksHtml = NAV_CATEGORIES.map(cat => {
    const label = cat === "all" ? "全部" : CATEGORY_NAMES[cat];
    const cls = activeNavKey === cat ? "nav-link active" : "nav-link";
    return `<a class="${cls}" data-nav="${cat}" href="ranking.html?cat=${cat}">${label}</a>`;
  }).join("");

  const updatedText = (window.WF_DATA && Array.isArray(window.WF_DATA.items))
    ? `收錄 ${window.WF_DATA.items.length} 件 ｜ ${window.WF_DATA.updated_at.slice(5, 16)}`
    : "尚未載入 data.js";

  navEl.innerHTML = `
    <div class="nav-inner">
      <div class="nav-left">
        <a class="brand" href="index.html">WARFRAME<span>.MARKET</span></a>
        <div class="nav-links">
          <a class="nav-link ${activeNavKey === "home" ? "active" : ""}" data-nav="home" href="index.html">搜尋</a>
          <span class="nav-divider"></span>
          ${catLinksHtml}
        </div>
      </div>
      <div class="nav-right">
        <span class="pill-badge">PC</span>
        <span id="updatedAt">${updatedText}</span>
      </div>
    </div>
  `;
}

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
  if (!text || !navigator.clipboard) return;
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

/* 全站共用搜尋欄：點選直接跳轉至 item.html?slug=... */
function bindGlobalSearch(inputId, clearId, dropdownId) {
  const inputEl = document.getElementById(inputId);
  const clearEl = document.getElementById(clearId);
  const dropdownEl = document.getElementById(dropdownId);
  if (!inputEl || !clearEl || !dropdownEl) return;

  let lastMatches = [];

  const updateDropdown = () => {
    const kw = inputEl.value.trim().toLowerCase();
    clearEl.classList.toggle("hidden", kw.length === 0);

    if (!kw || !window.WF_DATA) {
      dropdownEl.classList.add("hidden");
      lastMatches = [];
      return;
    }

    lastMatches = window.WF_DATA.items.filter(it =>
      (it.name || "").toLowerCase().includes(kw) ||
      (it.slug || "").toLowerCase().includes(kw) ||
      (it.en_name || "").toLowerCase().includes(kw)
    ).slice(0, 12);

    if (lastMatches.length === 0) {
      dropdownEl.innerHTML = `<div style="padding:14px 16px; color:var(--muted); font-size:0.9rem;">找不到符合「${escapeHtml(inputEl.value)}」的物品</div>`;
    } else {
      dropdownEl.innerHTML = lastMatches.map(it => {
        const dispMode = it.has_subtype ? "r0" : "max";
        const m48 = getMetric(it, "48h", dispMode);
        const extraTag = (it.category === "arcane" || it.category === "mod")
          ? rarityBadgeHtml(it.rarity)
          : (it.category === "relic" ? eraBadgeHtml(it.relic_era) : "");
        return `
          <a class="dropdown-item" href="item.html?slug=${encodeURIComponent(it.slug)}">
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
          </a>
        `;
      }).join("");
    }

    dropdownEl.classList.remove("hidden");
  };

  inputEl.addEventListener("input", updateDropdown);
  inputEl.addEventListener("focus", updateDropdown);
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && lastMatches.length > 0) {
      window.location.href = `item.html?slug=${encodeURIComponent(lastMatches[0].slug)}`;
    }
  });

  clearEl.addEventListener("click", () => {
    inputEl.value = "";
    clearEl.classList.add("hidden");
    dropdownEl.classList.add("hidden");
    lastMatches = [];
    inputEl.focus();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-box-wrap")) {
      dropdownEl.classList.add("hidden");
    }
  });
}
