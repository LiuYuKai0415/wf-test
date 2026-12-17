let activeItem = null;
let fromCategory = "";
let activeDetailTab = "chart";
let chartRange = "90d";
let chartRank = "r0";
let priceChart = null;
let volChart = null;

const REWARD_TIER_ORDER = { gold: 1, silver: 2, bronze: 3 };

function syncItemUrl() {
  if (!activeItem) return;
  const params = new URLSearchParams();
  params.set("slug", activeItem.slug);
  if (fromCategory) params.set("from", fromCategory);
  if (activeDetailTab !== "chart") params.set("tab", activeDetailTab);
  if (chartRange !== "90d") params.set("range", chartRange);
  if (activeItem.has_rank || activeItem.has_subtype) params.set("rank", chartRank);
  window.history.replaceState(null, "", `item.html?${params.toString()}`);
}

function switchDetailTab(tabName) {
  activeDetailTab = tabName;
  document.querySelectorAll(".detail-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.getElementById("tabPaneChart").classList.toggle("hidden", tabName !== "chart");
  document.getElementById("tabPaneCompare").classList.toggle("hidden", tabName !== "compare");
  document.getElementById("tabPaneDrops").classList.toggle("hidden", tabName !== "drops");

  syncItemUrl();
  if (tabName === "chart") renderCharts();
}

function setChartRange(range) {
  chartRange = range;
  document.getElementById("tab48h").classList.toggle("active", range === "48h");
  document.getElementById("tab90d").classList.toggle("active", range === "90d");
  syncItemUrl();
  renderCharts();
}

function setChartRank(rank) {
  chartRank = rank;
  if (activeItem) renderDetailTelemetry(activeItem, rank);
  syncItemUrl();
  renderCharts();
  if (typeof window.refreshNautilus === "function") window.refreshNautilus();
}

function openRelicChartTier(tierKey) {
  chartRank = tierKey;
  const rankSelect = document.getElementById("chartRankSelect");
  if (rankSelect) {
    rankSelect.value = tierKey;
    refreshCustomSelect(rankSelect);
  }
  if (activeItem) renderDetailTelemetry(activeItem, tierKey);
  switchDetailTab("chart");
  if (typeof window.refreshNautilus === "function") window.refreshNautilus();
}

function renderDetailQuickLinks() {
  if (!activeItem) return;
  const wikiUrl = buildWikiUrl(activeItem);
  const bulkHtml = activeItem.bulk_tradable
    ? `<span class="chip-action bulk-tag">⚡ 可批量交易</span>`
    : "";
  const saved = isSaved(activeItem.slug);

  document.getElementById("detailQuickLinks").innerHTML = `
    <button class="chip-action ${saved ? "saved-chip" : ""}" onclick="toggleWatchlist('${activeItem.slug}', event)">${saved ? "★ 已收藏" : "☆ 加入收藏"}</button>
    <a class="chip-action" href="${wikiUrl}" target="_blank" rel="noopener">📖 官方維基 ↗</a>
    ${bulkHtml}
  `;
}

function getShortPartLabel(partItem, setItem) {
  const baseName = (setItem.name || "").replace(/\s*一套\s*$/, "").trim();
  const raw = (partItem.name || "").trim();
  if (baseName && raw.startsWith(baseName)) {
    const trimmed = raw.slice(baseName.length).trim();
    if (trimmed) return trimmed;
  }
  return raw;
}

function renderDetailPrimeStrip(item) {
  const stripEl = document.getElementById("detailPrimeStrip");
  if (!stripEl) return;

  const cmp = getPrimeCompare(item, "48h");
  if (!cmp) {
    stripEl.classList.add("hidden");
    stripEl.innerHTML = "";
    return;
  }

  const fromSuffix = fromCategory ? `&from=${encodeURIComponent(fromCategory)}` : "";
  const s = cmp.setItem;
  const isSetCurrent = item.slug === s.slug;

  const setNodeHtml = `
    <a class="prime-part-node set-node ${isSetCurrent ? "active" : ""}"
       href="item.html?slug=${encodeURIComponent(s.slug)}${fromSuffix}"
       title="${escapeHtml(s.name)}（48h 均價 ${cmp.setPrice} 白金）">
      <div class="prime-node-circle">
        <img src="${getItemThumb(s)}" alt="" onerror="handleImgFallback(this)" />
        <span class="prime-node-qty set-qty">整套</span>
      </div>
      <div class="prime-node-name">整套</div>
      <div class="prime-node-price">${cmp.setPrice > 0 ? platHtml(cmp.setPrice) : "-"}</div>
    </a>
  `;

  let keyPart = null;
  let keyPartCost = 0;
  let keyPartUnitPrice = 0;

  const partsNodesHtml = cmp.parts.map(p => {
    const qty = p.qty_in_set || 1;
    const pm = getMetric(p, "48h", "max");
    const subtotal = pm.avg * qty;
    if (subtotal > keyPartCost) {
      keyPartCost = subtotal;
      keyPartUnitPrice = pm.avg;
      keyPart = p;
    }

    const isCurrent = item.slug === p.slug;
    const shortName = getShortPartLabel(p, s);
    return `
      <a class="prime-part-node ${isCurrent ? "active" : ""}"
         href="item.html?slug=${encodeURIComponent(p.slug)}${fromSuffix}"
         title="${escapeHtml(p.name)}（需求 ×${qty}，48h 均價 ${pm.avg} 白金）">
        <div class="prime-node-circle">
          <img src="${getItemThumb(p)}" alt="" onerror="handleImgFallback(this)" />
          <span class="prime-node-qty ${qty > 1 ? "multi" : ""}">×${qty}</span>
        </div>
        <div class="prime-node-name">${escapeHtml(shortName)}</div>
        <div class="prime-node-price">${pm.avg > 0 ? platHtml(pm.avg) : "-"}</div>
      </a>
    `;
  }).join("");

  let keyPartHtml = "";
  if (keyPart && cmp.partsTotal > 0) {
    const keyShort = getShortPartLabel(keyPart, s);
    const keyQty = keyPart.qty_in_set || 1;
    const sharePct = Math.min(100, Math.round((keyPartCost / cmp.partsTotal) * 100));
    const isViewingKey = item.slug === keyPart.slug;
    const jumpLink = isViewingKey
      ? `<a class="mini-btn" href="item.html?slug=${encodeURIComponent(s.slug)}${fromSuffix}">回整套 →</a>`
      : `<a class="mini-btn" href="item.html?slug=${encodeURIComponent(keyPart.slug)}${fromSuffix}">看最貴件 →</a>`;

    keyPartHtml = `
      <div class="prime-key-row">
        <div class="prime-key-info">
          <span class="prime-key-label">最貴關鍵件</span>
          <strong class="prime-key-name">${escapeHtml(keyShort)}${keyQty > 1 ? ` ×${keyQty}` : ""}</strong>
          <span class="prime-key-meta">${platHtml(keyPartUnitPrice)}（佔散件 ${sharePct}%）</span>
        </div>
        ${jumpLink}
      </div>
      <div class="prime-share-bar" title="${escapeHtml(keyShort)} 佔整組散件成本 ${sharePct}%">
        <div class="prime-share-fill" style="width:${sharePct}%;"></div>
      </div>
    `;
  }

  stripEl.innerHTML = `
    <div class="prime-strip-layout">
      <div class="prime-strip-left">
        <div class="prime-strip-head">
          <span class="prime-strip-label">Prime 套組快速傳送（共 ${cmp.totalUnits} 件部件）</span>
        </div>
        <div class="prime-strip-list">
          ${setNodeHtml}
          <span class="prime-strip-divider" aria-hidden="true"></span>
          ${partsNodesHtml}
        </div>
      </div>

      <div class="prime-strip-summary">
        <div class="prime-summary-top">
          <div class="prime-summary-prices">
            <span>整套 <strong style="color:var(--gold);">${cmp.setPrice > 0 ? platHtml(cmp.setPrice) : "-"}</strong></span>
            <span class="prime-summary-vs">vs</span>
            <span>散件和 <strong style="color:var(--green);">${cmp.partsTotal > 0 ? platHtml(cmp.partsTotal) : "-"}</strong></span>
          </div>
          <div>${buildPrimeVerdictBadge(cmp)}</div>
        </div>
        ${keyPartHtml}
      </div>
    </div>
  `;
  stripEl.classList.remove("hidden");
}

function renderDetailTelemetry(item, rankKey) {
  const effectiveKey = (item.has_subtype || item.has_rank) ? rankKey : "max";
  const m90 = (item._stats["90d"] && item._stats["90d"][effectiveKey]) || item._stats["90d"].max;
  const series90d = (item.history && item.history["90d"] && item.history["90d"][effectiveKey]) || [];

  const rarityText = item.rarity && RARITY_LABELS[item.rarity]
    ? RARITY_LABELS[item.rarity]
    : (PRIME_COMPARE_CATS.has(item.category) ? "Prime" : "一般");

  const taxHtml = (typeof item.trading_tax === "number")
    ? `<div class="tele-val" style="color:var(--gold);">${item.trading_tax.toLocaleString()}</div><div class="tele-sub">現金（買方支付）</div>`
    : `<div class="tele-val muted">待同步資料</div><div class="tele-sub">請執行 --meta</div>`;

  const maxVol48 = Math.max(item._stats["48h"].max.vol, item._stats["48h"].r0.vol);
  let liqText = "○ 低流動", liqCls = "muted";
  if (maxVol48 >= 30) { liqText = "🔥 極熱銷"; liqCls = "up"; }
  else if (maxVol48 >= 10) { liqText = "⚡ 高流動"; liqCls = "up"; }
  else if (maxVol48 >= 3) { liqText = "● 中流動"; liqCls = "accent"; }

  const week1Box = buildTrendTelemetryBox("近 1 週趨勢 (7D)", 7, series90d, m90.avg);

  const pm = calcProfitMetrics(item, "48h", effectiveKey);
  const cpBoxCls = (pm.tier === "s" || pm.tier === "a") ? "trend-up" : "";
  const cpValCls = (pm.tier === "s" || pm.tier === "a") ? "up" : (pm.tier === "fast" ? "accent" : "muted");
  const profitBoxHtml = `
    <div class="tele-box ${cpBoxCls}" title="${pm.reason}">
      <div class="tele-label">賺錢 CP 值</div>
      <div class="tele-val ${cpValCls}">${pm.label}</div>
      <div class="tele-sub">CP ${pm.score} · 日均 ${pm.dailyVol} 筆</div>
    </div>
  `;

  let ducatBoxHtml = "";
  if (item.ducats && item.ducats > 0) {
    const ratio = getDucatsRatio(item, "48h");
    const boxCls = ratio >= 10 ? "trend-up" : "";
    const subHtml = ratio > 0 ? `每白金換 ${ducatHtml(ratio)} (48h)` : "暫無 48h 均價";
    ducatBoxHtml = `
      <div class="tele-box ${boxCls}" title="虛空商人杜卡德兌換價值">
        <div class="tele-label">杜卡德金幣價值</div>
        <div class="tele-val" style="color:#fbbf24;">${ducatHtml(item.ducats)}</div>
        <div class="tele-sub">${subHtml}</div>
      </div>
    `;
  } else {
    ducatBoxHtml = `
      <div class="tele-box">
        <div class="tele-label">杜卡德金幣價值</div>
        <div class="tele-val muted">不可兌換</div>
        <div class="tele-sub">非虛空商人兌換品</div>
      </div>
    `;
  }

  document.getElementById("detailTelemetry").innerHTML = `
    <div class="tele-box tele-center">
      <div class="tele-label">稀有度</div>
      <div class="tele-val accent tele-val-lg">${rarityText}</div>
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
    ${profitBoxHtml}
    ${ducatBoxHtml}
  `;
}

function renderDetailKpi(item) {
  const kpiEl = document.getElementById("detailKpiStrip");
  if (item.has_subtype) {
    const i48 = item._stats["48h"].r0, r48 = item._stats["48h"].max;
    const i90 = item._stats["90d"].r0, r90 = item._stats["90d"].max;
    kpiEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">完整 (Intact) 48h 均價</div>
        <div class="kpi-value">${platHtml(i48.avg)}</div>
        <div class="kpi-sub">48h 成交 ${i48.vol} 筆 ｜ 90天均 ${platHtml(i90.avg)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">光輝 (Radiant) 48h 均價</div>
        <div class="kpi-value">${platHtml(r48.avg)}</div>
        <div class="kpi-sub">48h 成交 ${r48.vol} 筆 ｜ 90天均 ${platHtml(r90.avg)}</div>
      </div>
    `;
  } else if (item.has_rank) {
    const r048 = item._stats["48h"].r0, mx48 = item._stats["48h"].max;
    const r090 = item._stats["90d"].r0, mx90 = item._stats["90d"].max;
    kpiEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">0 級 (R0) 48h 均價</div>
        <div class="kpi-value">${platHtml(r048.avg)}</div>
        <div class="kpi-sub">48h 成交 ${r048.vol} 筆 ｜ 90天均 ${platHtml(r090.avg)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">滿級 (R${item.max_rank}) 48h 均價</div>
        <div class="kpi-value">${platHtml(mx48.avg)}</div>
        <div class="kpi-sub">48h 成交 ${mx48.vol} 筆 ｜ 90天均 ${platHtml(mx90.avg)}</div>
      </div>
    `;
  } else {
    const m48 = item._stats["48h"].max, m90 = item._stats["90d"].max;
    const cmp = getPrimeCompare(item, "48h");
    const cmpCard = cmp ? `
      <div class="kpi-card">
        <div class="kpi-label">散件 vs 整套建議（48h）</div>
        <div style="margin-top:6px;">${buildPrimeVerdictBadge(cmp)}</div>
        <div class="kpi-sub" style="color:var(--muted); margin-top:6px;">整套 ${platHtml(cmp.setPrice)} vs 散件和 ${platHtml(cmp.partsTotal)}</div>
      </div>
    ` : "";
    kpiEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">48 小時成交均價</div>
        <div class="kpi-value">${platHtml(m48.avg)}</div>
        <div class="kpi-sub">48h 成交 ${m48.vol} 筆</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">90 天長期均價</div>
        <div class="kpi-value" style="color:#d6e0ea;">${platHtml(m90.avg)}</div>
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
    const fromSuffix = fromCategory ? `&from=${encodeURIComponent(fromCategory)}` : "";
    const partsHtml = cmp48.parts.map(p => {
      const qty = p.qty_in_set || 1;
      const p48 = getMetric(p, "48h", "max");
      const p90 = getMetric(p, "90d", "max");
      const isCurrent = p.slug === item.slug;
      return `
        <div class="part-mini-card ${isCurrent ? "current-part" : ""}">
          <div class="part-mini-left">
            <img class="part-mini-thumb" src="${getItemThumb(p)}" alt="" onerror="handleImgFallback(this)" />
            <div>
              <div style="font-size:0.88rem; font-weight:700;">
                ${p.name}${qty > 1 ? `<span class="qty-tag">×${qty}</span>` : ""}
              </div>
              <div style="font-size:0.78rem; color:var(--muted);">
                48h：<strong style="color:var(--gold);">${platHtml(p48.avg)}</strong> (${p48.vol}筆) ｜ 90天：${platHtml(p90.avg)}
              </div>
            </div>
          </div>
          <div style="display:flex; gap:6px;">
            ${!isCurrent ? `<a class="mini-btn" href="item.html?slug=${encodeURIComponent(p.slug)}${fromSuffix}">切換</a>` : ""}
            <a class="mini-btn" href="${p.url}" target="_blank" rel="noopener">購買 ↗</a>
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
          <div>48h 整套：<strong style="color:var(--gold);">${platHtml(cmp48.setPrice)}</strong> vs 散件和 <strong style="color:var(--green);">${platHtml(cmp48.partsTotal)}</strong></div>
          ${cmp90 ? `<div>90天 整套：<strong style="color:#d6e0ea;">${platHtml(cmp90.setPrice)}</strong> vs 散件和 <strong>${platHtml(cmp90.partsTotal)}</strong></div>` : ""}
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
              48h：<strong style="color:var(--gold);">${m48.avg > 0 ? platHtml(m48.avg) : "無成交"}</strong> (${m48.vol}筆)
            </div>
            <div style="font-size:0.76rem; color:var(--muted);">
              90天：${m90.avg > 0 ? platHtml(m90.avg) : "無成交"} (${m90.vol}筆)
            </div>
          </div>
          <button class="mini-btn" onclick="openRelicChartTier('${tier.key}')">看曲線</button>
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
    const pmMax = calcProfitMetrics(item, "48h", "max");
    const pmR0 = calcProfitMetrics(item, "48h", "r0");
    container.innerHTML = `
      <div class="subpanel-box">
        <div class="subpanel-title">
          <span>0 等 vs 滿等 (R${item.max_rank}) 強化價差</span>
          ${sp48.complete ? `<span class="${sp48.diff > 0 ? "verdict-parts" : "verdict-warn"}">48h 升滿 ${sp48.diff > 0 ? "+" : ""}${platHtml(sp48.diff)}</span>` : ""}
        </div>
        <div class="parts-breakdown">
          <div class="part-mini-card">
            <div>
              <div style="font-weight:700;">0 級 (Rank 0)</div>
              <div style="font-size:0.8rem; color:var(--muted);">48h：<strong style="color:var(--gold);">${platHtml(sp48.r0Price)}</strong> (${sp48.r0Vol}筆)</div>
              <div style="font-size:0.78rem; color:var(--muted);">90天：${platHtml(sp90.r0Price)} (${sp90.r0Vol}筆)</div>
              <div style="font-size:0.76rem; color:var(--teal); margin-top:3px;">CP 評估：${pmR0.label}（${pmR0.score}）</div>
            </div>
          </div>
          <div class="part-mini-card">
            <div>
              <div style="font-weight:700;">滿級 (Rank ${item.max_rank})</div>
              <div style="font-size:0.8rem; color:var(--muted);">48h：<strong style="color:var(--gold);">${platHtml(sp48.maxPrice)}</strong> (${sp48.maxVol}筆)</div>
              <div style="font-size:0.78rem; color:var(--muted);">90天：${platHtml(sp90.maxPrice)} (${sp90.maxVol}筆)</div>
              <div style="font-size:0.76rem; color:var(--teal); margin-top:3px;">CP 評估：${pmMax.label}（${pmMax.score}）</div>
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
            <div style="font-size:0.82rem; color:var(--muted);">均價 <strong style="color:var(--gold);">${platHtml(m48.avg)}</strong> ｜ 成交 ${m48.vol} 筆</div>
          </div>
        </div>
        <div class="part-mini-card">
          <div>
            <div style="font-weight:700;">近 90 天</div>
            <div style="font-size:0.82rem; color:var(--muted);">均價 <strong style="color:var(--gold);">${platHtml(m90.avg)}</strong> ｜ 成交 ${m90.vol} 筆（${m90.days} 天）</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function resolveRelicSlugFromText(locText) {
  if (!locText || !window.WF_DATA) return "";
  const clean = locText.replace(/^\[[^\]]+\]\s*/, "").trim();
  const zhMatch = clean.match(/^(古紀|前紀|中紀|後紀|安魂|先鋒)\s+([A-Z0-9]+)/i);
  if (zhMatch) {
    const eraMap = { "古紀": "lith", "前紀": "meso", "中紀": "neo", "後紀": "axi", "安魂": "requiem", "先鋒": "vanguard" };
    const cand = `${eraMap[zhMatch[1]]}_${zhMatch[2].toLowerCase()}_relic`;
    if (window.WF_DATA.items.some(it => it.slug === cand)) return cand;
  }
  const enMatch = clean.match(/^(Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+([A-Z0-9]+)/i);
  if (enMatch) {
    const cand = `${enMatch[1].toLowerCase()}_${enMatch[2].toLowerCase()}_relic`;
    if (window.WF_DATA.items.some(it => it.slug === cand)) return cand;
  }
  return "";
}

function inferRelicTierFromChance(chStr) {
  const m = String(chStr || "").match(/(\d+(?:\.\d+)?)%/);
  if (!m) return "";
  const pct = Number(m[1]);
  if (pct <= 5) return "gold";
  if (pct <= 15) return "silver";
  return "bronze";
}

function buildDropTierBadge(tier) {
  if (tier === "gold") return `<span class="drop-tier-badge tier-gold" title="稀有獎勵（金賞）">金賞</span>`;
  if (tier === "silver") return `<span class="drop-tier-badge tier-silver" title="罕見獎勵（銀賞）">銀賞</span>`;
  if (tier === "bronze") return `<span class="drop-tier-badge tier-bronze" title="普通獎勵（銅賞）">銅賞</span>`;
  return "";
}

function getRelicMarketPriceInfo(relicSlug, itemBySlug) {
  const rel = relicSlug ? itemBySlug.get(relicSlug) : null;
  if (!rel) {
    return {
      priceHtml: `<span class="drop-price-none">暫無價格</span>`,
      tip: ""
    };
  }
  const r0_48 = getMetric(rel, "48h", "r0");
  const rad_48 = getMetric(rel, "48h", "max");
  const r0_90 = getMetric(rel, "90d", "r0");
  const rad_90 = getMetric(rel, "90d", "max");

  let priceHtml = `<span class="drop-price-none">無成交</span>`;
  if (r0_48.avg > 0) {
    priceHtml = `<span class="drop-relic-price">${platHtml(r0_48.avg)}</span>`;
  } else if (rad_48.avg > 0) {
    priceHtml = `<span class="drop-relic-price">${platHtml(rad_48.avg)}<span class="drop-price-note">光輝</span></span>`;
  } else if (r0_90.avg > 0) {
    priceHtml = `<span class="drop-relic-price is-90d">${platHtml(r0_90.avg)}<span class="drop-price-note">90天</span></span>`;
  } else if (rad_90.avg > 0) {
    priceHtml = `<span class="drop-relic-price is-90d">${platHtml(rad_90.avg)}<span class="drop-price-note">光輝</span></span>`;
  }

  const tip = `48h 完整 ${r0_48.avg > 0 ? r0_48.avg + " 白金" : "無成交"} ｜ 光輝 ${rad_48.avg > 0 ? rad_48.avg + " 白金" : "無成交"}`;
  return { priceHtml, tip };
}

function buildRelicRewardsHtml(descText) {
  const byName = new Map();
  if (window.WF_DATA && Array.isArray(window.WF_DATA.items)) {
    window.WF_DATA.items.forEach(it => {
      if (it.name) byName.set(it.name.trim(), it);
    });
  }

  return descText.split("\n").map(line => {
    const m = line.match(/^(金賞?（稀有）|銀賞?（罕見）|銅賞?（普通）)：(.*)$/);
    if (!m) {
      return `<div class="relic-reward-line">${escapeHtml(line)}</div>`;
    }
    const tierLabel = m[1];
    const cls = tierLabel.startsWith("金") ? "tier-rare" : (tierLabel.startsWith("銀") ? "tier-uncommon" : "tier-common");
    const itemsHtml = m[2].split("、").map(rawName => {
      const n = rawName.trim();
      const targetItem = byName.get(n) || byName.get(n.replace(/\s*藍圖$/, ""));
      if (targetItem) {
        const p48 = getMetric(targetItem, "48h", "max").avg;
        const priceTip = p48 > 0 ? `（48h 均價 ${p48} 白金）` : "";
        return `<a class="relic-reward-chip" href="item.html?slug=${encodeURIComponent(targetItem.slug)}&from=prime_part" title="${escapeHtml(n)}${priceTip}">${escapeHtml(n)} ↗</a>`;
      }
      return `<span class="relic-reward-chip static">${escapeHtml(n)}</span>`;
    }).join("");

    return `
      <div class="relic-reward-row">
        <span class="relic-tier-tag ${cls}">${tierLabel}</span>
        <div class="relic-reward-chips">${itemsHtml}</div>
      </div>
    `;
  }).join("");
}

function renderDetailDropsTab(item, wikiUrl) {
  const container = document.getElementById("tabPaneDrops");

  const descTitle = item.category === "relic"
    ? "遺物內含獎勵一覽（點擊可直達該部件頁面）"
    : ((item.category === "arcane" || item.category === "mod") ? "滿級效果說明" : "物品描述");

  let descHtml = "";
  if (item.description) {
    if (item.category === "relic" && /金賞?（稀有）|銀賞?（罕見）|銅賞?（普通）/.test(item.description)) {
      descHtml = `
        <div class="subpanel-box">
          <div class="subpanel-title"><span>${descTitle}</span></div>
          <div class="relic-rewards-list">${buildRelicRewardsHtml(item.description)}</div>
        </div>
      `;
    } else {
      descHtml = `
        <div class="subpanel-box">
          <div class="subpanel-title"><span>${descTitle}</span></div>
          <p style="font-size:0.9rem; color:#cfd8e2; line-height:1.7; white-space:pre-line;">${escapeHtml(item.description)}</p>
        </div>
      `;
    }
  }

  const dropTitle = item.category === "prime_part"
    ? "對應遺物來源（依金銀銅賞排序・附遺物 48h 均價）"
    : (PRIME_COMPARE_CATS.has(item.category) ? "各部件對應遺物來源（依金銀銅賞排序・附遺物 48h 均價）" : "主要掉落來源");

  let dropsHtml = "";
  if (Array.isArray(item.drops) && item.drops.length > 0) {
    const itemBySlug = new Map();
    if (window.WF_DATA && Array.isArray(window.WF_DATA.items)) {
      window.WF_DATA.items.forEach(it => itemBySlug.set(it.slug, it));
    }

    const parsedDrops = item.drops.map((d, idx) => {
      const rawLoc = d.location || d[0] || "";
      const rawCh = d.chance || d[1] || "";
      const relicSlug = d.slug || d[2] || resolveRelicSlugFromText(rawLoc);
      const rewardTier = d.tier || d[3] || (relicSlug ? inferRelicTierFromChance(rawCh) : "");
      return { rawLoc, rawCh, relicSlug, rewardTier, idx };
    });

    // 若包含遺物來源，強制依 金賞(1) -> 銀賞(2) -> 銅賞(3) 排序
    if (parsedDrops.some(x => x.relicSlug)) {
      parsedDrops.sort((a, b) => {
        const oa = REWARD_TIER_ORDER[a.rewardTier] || 9;
        const ob = REWARD_TIER_ORDER[b.rewardTier] || 9;
        if (oa !== ob) return oa - ob;
        return a.idx - b.idx;
      });
    }

    const list = parsedDrops.map(({ rawLoc, rawCh, relicSlug, rewardTier }) => {
      const loc = escapeHtml(rawLoc);
      const ch = escapeHtml(rawCh);

      if (relicSlug) {
        const tierBadgeHtml = buildDropTierBadge(rewardTier);
        const priceInfo = getRelicMarketPriceInfo(relicSlug, itemBySlug);
        const tipText = priceInfo.tip ? `${rawLoc}（${priceInfo.tip}）` : `點擊查看 ${rawLoc}`;
        return `
          <a class="drop-item-card drop-item-link"
             href="item.html?slug=${encodeURIComponent(relicSlug)}&from=relic"
             title="${escapeHtml(tipText)}">
            <span class="drop-loc-text">${tierBadgeHtml || '<span class="drop-relic-dot"></span>'}<span class="drop-loc-name">${loc}</span></span>
            <span class="drop-right-group">
              ${priceInfo.priceHtml}
              <span class="drop-jump-arrow">前往 →</span>
            </span>
          </a>
        `;
      }
      return `
        <div class="drop-item-card">
          <span class="drop-loc-text"><span class="drop-loc-name">${loc}</span></span>
          <strong class="drop-chance">${ch}</strong>
        </div>
      `;
    }).join("");

    dropsHtml = `
      <div class="subpanel-box">
        <div class="subpanel-title">
          <span>${dropTitle}（顯示前 ${parsedDrops.length} 項）</span>
          <a class="mini-btn" href="${wikiUrl}" target="_blank" rel="noopener">完整掉落見官方 Wiki ↗</a>
        </div>
        <div class="drop-list">${list}</div>
      </div>
    `;
  } else {
    const isSynced = typeof item.trading_tax === "number" || Array.isArray(item.drops);
    const emptyMsg = isSynced
      ? (item.category === "relic"
          ? "此遺物目前查無常駐任務掉落（可能已進入 Prime 寶庫或僅由 Prime 重生兌換）。"
          : "此物品查無常駐任務掉落表（可能為集團／NPC 商店兌換、虛空商人、活動限定或入庫品），可點右上角前往官方 Wiki 確認取得方式。")
      : "目前 <code>data.js</code> 尚未同步交易稅、中文描述與掉落表。<br/>請在終端機執行 <code>python fetch_data.py --meta</code>（約 10～15 秒）即可完成寫入。";

    dropsHtml = `
      <div class="subpanel-box">
        <div class="subpanel-title">
          <span>${dropTitle}</span>
          <a class="mini-btn" href="${wikiUrl}" target="_blank" rel="noopener">直接開官方 Wiki 查掉落 ↗</a>
        </div>
        <div class="drop-placeholder">${emptyMsg}</div>
      </div>
    `;
  }

  container.innerHTML = descHtml + dropsHtml;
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
      borderColor: "#38bdf8",
      borderWidth: 0,
      backgroundColor: "rgba(56, 189, 248, 0.14)",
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
      borderColor: "#94a3b8",
      backgroundColor: "#94a3b8",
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
      borderColor: "#f43f5e",
      backgroundColor: "#f43f5e",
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
      borderColor: "#e5c158",
      backgroundColor: "#e5c158",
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
          backgroundColor: "#0e1624",
          borderColor: "#24344d",
          borderWidth: 1,
          multiKeyBackground: "#0e1624",
          boxPadding: 6,
          filter: (item) => item.dataset.label !== "唐奇安下軌",
          callbacks: {
            labelColor: (ctx) => {
              const lbl = ctx.dataset.label;
              if (lbl === "中價") return { borderColor: "#e5c158", backgroundColor: "#e5c158", borderRadius: 2 };
              if (lbl === "簡易移動平均") return { borderColor: "#94a3b8", backgroundColor: "#94a3b8", borderRadius: 2 };
              if (lbl === "平均價格") return { borderColor: "#f43f5e", backgroundColor: "#f43f5e", borderRadius: 2 };
              if (lbl === "唐奇安通道") return { borderColor: "#38bdf8", backgroundColor: "rgba(56, 189, 248, 0.55)", borderRadius: 2 };
              return { borderColor: "#38bdf8", backgroundColor: "#38bdf8", borderRadius: 2 };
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
          grid: { color: "rgba(148,163,184,0.08)", borderDash: [3, 3] },
          ticks: { color: "#8b9bb4", font: { size: 11 } }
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
        backgroundColor: "rgba(56, 189, 248, 0.55)",
        hoverBackgroundColor: "#38bdf8",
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
          backgroundColor: "#0e1624",
          borderColor: "#24344d",
          borderWidth: 1,
          multiKeyBackground: "#0e1624",
          boxPadding: 6,
          callbacks: {
            labelColor: () => ({ borderColor: "#38bdf8", backgroundColor: "#38bdf8", borderRadius: 2 }),
            label: (ctx) => `成交數量: ${ctx.parsed.y} 筆`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#8b9bb4", font: { size: 11 }, maxTicksLimit: 12, maxRotation: 25 }
        },
        y: {
          position: "right",
          beginAtZero: true,
          grid: { color: "rgba(148,163,184,0.08)" },
          ticks: { color: "#8b9bb4", font: { size: 11 }, precision: 0 }
        }
      }
    }
  });
}

function initItemPage() {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get("slug") || "";
  const fromParam = params.get("from") || "";
  fromCategory = CATEGORY_NAMES[fromParam] ? fromParam : "";

  const dataReady = initCommonData();
  renderNavbar(fromCategory || "item");

  const topNavWrap = document.getElementById("itemTopNav");
  const backBtn = document.getElementById("backToRankBtn");
  if (fromCategory && topNavWrap && backBtn) {
    backBtn.href = `ranking.html?cat=${encodeURIComponent(fromCategory)}`;
    const backName = fromCategory === "profit" ? CATEGORY_NAMES.profit : `${CATEGORY_NAMES[fromCategory]}排行榜`;
    backBtn.textContent = `← 返回${backName}`;
    topNavWrap.classList.remove("hidden");
  }

  if (!dataReady) {
    document.getElementById("itemNotFound").textContent = "找不到 data.js，請確認檔案位置！";
    document.getElementById("itemNotFound").classList.remove("hidden");
    finishPageLoad();
    return;
  }

  const item = window.WF_DATA.items.find(it => it.slug === slug);
  if (!item) {
    document.getElementById("itemNotFound").classList.remove("hidden");
    finishPageLoad();
    return;
  }

  activeItem = item;
  document.title = `${item.name} | Nautilus Codex`;

  const navSearchInput = document.getElementById("navSearchInput");
  const clearNavSearch = document.getElementById("clearNavSearch");
  if (navSearchInput) {
    navSearchInput.value = item.name;
    if (clearNavSearch) clearNavSearch.classList.remove("hidden");
  }

  const detailPanel = document.getElementById("detailPanel");
  detailPanel.className = `item-detail-card ${getThemeClass(item)}`;

  const thumbEl = document.getElementById("detailThumb");
  thumbEl.onerror = () => handleImgFallback(thumbEl);
  thumbEl.src = getItemThumb(item);
  thumbEl.style.visibility = "visible";

  const enName = item.en_name || slugToEnglish(item.slug);
  const wikiUrl = buildWikiUrl(item);
  const updText = item.updated_at ? `最後更新時間 ${formatUpdateTimestamp(item.updated_at)}` : "";

  const eraTag = item.category === "relic" ? eraBadgeHtml(item.relic_era) : "";
  const rankPill = item.has_rank ? `<span class="eyebrow-pill">最高等級 R${item.max_rank}</span>` : "";
  document.getElementById("detailEyebrow").innerHTML = `
    <span class="eyebrow-pill">${CATEGORY_NAMES[item.category] || item.category}</span>
    ${rankPill}
    ${eraTag}
    ${updText ? `<span>• ${updText}</span>` : ""}
  `;

  const nameZhEl = document.getElementById("detailNameZh");
  const nameEnEl = document.getElementById("detailNameEn");
  nameZhEl.textContent = item.name;
  nameEnEl.textContent = enName;
  nameZhEl.onclick = () => copyTextWithFeedback(item.name, nameZhEl);
  nameEnEl.onclick = () => copyTextWithFeedback(enName, nameEnEl);

  renderDetailQuickLinks();
  renderDetailPrimeStrip(item);
  window.onWatchlistChanged = () => {
    renderDetailQuickLinks();
    if (typeof window.refreshNautilus === "function") window.refreshNautilus();
  };

  document.getElementById("detailWfmLink").href = item.url;

  const rangeParam = params.get("range");
  chartRange = (rangeParam === "48h" || rangeParam === "90d") ? rangeParam : "90d";
  document.getElementById("tab48h").classList.toggle("active", chartRange === "48h");
  document.getElementById("tab90d").classList.toggle("active", chartRange === "90d");

  const rankParam = params.get("rank") || "";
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
    chartRank = ["r0", "exc", "flaw", "max"].includes(rankParam) ? rankParam : "r0";
    rankSelect.value = chartRank;
  } else if (item.has_rank) {
    rankWrap.classList.remove("hidden");
    rankLabel.textContent = "等級篩選";
    rankSelect.innerHTML = `
      <option value="r0">等級: 0</option>
      <option value="max">等級: 滿等 (R${item.max_rank})</option>
    `;
    chartRank = ["r0", "max"].includes(rankParam) ? rankParam : "r0";
    rankSelect.value = chartRank;
  } else {
    rankWrap.classList.add("hidden");
    chartRank = "max";
  }

  initCustomSelects();
  refreshCustomSelect(rankSelect);

  renderDetailTelemetry(item, chartRank);
  renderDetailKpi(item);
  renderDetailCompareTab(item);
  renderDetailDropsTab(item, wikiUrl);

  detailPanel.classList.remove("hidden");

  const tabParam = params.get("tab");
  const initialTab = ["chart", "compare", "drops"].includes(tabParam) ? tabParam : "chart";
  switchDetailTab(initialTab);
  finishPageLoad();
}

initItemPage();
