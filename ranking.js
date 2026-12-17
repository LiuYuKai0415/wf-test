const PAGE_SIZE = 50;
let currentCategory = "all";
let currentPage = 1;
let totalPages = 1;
let expandedRows = new Set();

const timeRangeEl = document.getElementById("timeRange");
const profitTypeGroupEl = document.getElementById("profitTypeGroup");
const profitTypeFilterEl = document.getElementById("profitTypeFilter");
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
const tableSearchInputEl = document.getElementById("tableSearchInput");
const compareColHeaderEl = document.getElementById("compareColHeader");
const tableBodyEl = document.getElementById("tableBody");
const paginationBarEl = document.getElementById("paginationBar");

function buildItemPageUrl(slug, rankKey) {
  const params = new URLSearchParams();
  params.set("slug", slug);
  params.set("from", currentCategory);
  if (rankKey) params.set("rank", rankKey);
  return `item.html?${params.toString()}`;
}

function goItem(slug, rankKey) {
  navigateTo(buildItemPageUrl(slug, rankKey));
}

function getEffectiveSubCat() {
  return currentCategory === "profit" ? profitTypeFilterEl.value : currentCategory;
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
      <option value="r0" selected>0 級均價 (Rank 0)</option>
      <option value="max">滿級均價 (Max Rank)</option>
    `;
  }
  refreshCustomSelect(rankModeEl);
}

function syncSubFiltersVisibility() {
  const effCat = getEffectiveSubCat();
  const showRarity = (effCat === "arcane" || effCat === "mod");
  rarityGroupEl.classList.toggle("hidden", !showRarity);
  if (showRarity) {
    rarityLabelEl.textContent = effCat === "arcane" ? "賦能稀有度" : "Mod 稀有度";
  } else {
    rarityFilterEl.value = "all";
    refreshCustomSelect(rarityFilterEl);
  }

  const showEra = (effCat === "relic");
  eraGroupEl.classList.toggle("hidden", !showEra);
  if (!showEra) {
    eraFilterEl.value = "all";
    refreshCustomSelect(eraFilterEl);
  }

  updateRankModeDropdown(effCat);
}

function updateSortOptions(cat) {
  const prev = sortByEl.value;
  const options = [
    { val: "vol_desc", text: "成交量：由高到低" },
    { val: "price_desc", text: "價格：由高到低" },
    { val: "price_asc", text: "價格：由低到高" },
    { val: "name_asc", text: "名稱：A → Z（同系列集中）" },
    { val: "name_desc", text: "名稱：Z → A" },
  ];
  if (cat === "profit") {
    options.unshift(
      { val: "cp_desc", text: "賺錢 CP 值：價量綜合推薦" },
      { val: "turnover_desc", text: "市場總交易額：均價 × 成交量" }
    );
  } else if (cat === "ducats" || cat === "prime_part") {
    options.unshift(
      { val: "ducats_ratio_desc", text: "杜卡德 CP 值：每白金換最多" },
      { val: "ducats_desc", text: "杜卡德價值：由高到低" }
    );
  }
  if (cat === "arcane" || cat === "mod") {
    options.push({ val: "cp_desc", text: "賺錢 CP 值：價量綜合推薦" });
  }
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
  if (cat === "profit") sortByEl.value = "cp_desc";
  else if (cat === "ducats") sortByEl.value = "ducats_ratio_desc";
  else sortByEl.value = options.some(o => o.val === prev) ? prev : "vol_desc";

  refreshCustomSelect(sortByEl);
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
        <div class="part-mini-left">
          <img class="part-mini-thumb" src="${getItemThumb(p)}" alt="" onerror="handleImgFallback(this)" />
          <div>
            <div style="font-size:0.86rem; font-weight:600;">
              ${p.name}${qty > 1 ? `<span class="qty-tag">×${qty}</span>` : ""}
            </div>
            <div style="font-size:0.76rem; color:var(--muted);">
              單價 ${platHtml(pm.avg)}${qty > 1 ? `（小計 ${platHtml(subtotal)}）` : ""} ｜ ${rangeText} 量 ${pm.vol}
            </div>
          </div>
        </div>
        <div style="display:flex; gap:6px;">
          <a class="mini-btn" href="${buildItemPageUrl(p.slug, "max")}">圖表</a>
          <a class="mini-btn" href="${p.url}" target="_blank" rel="noopener">購買 ↗</a>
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
              ${rangeText} 整套 <span style="color:var(--gold); font-weight:700;">${platHtml(cmp.setPrice)}</span>
              （量 ${cmp.setVol}） vs 散件共 ${cmp.totalUnits} 件加總
              <span style="color:var(--green); font-weight:700;">${platHtml(cmp.partsTotal)}</span>
            </span>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <a class="mini-btn" href="${buildItemPageUrl(s.slug, "max")}">看整套圖表</a>
            <a class="mini-btn" href="${s.url}" target="_blank" rel="noopener">整套購買 ↗</a>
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
            ${rangeText} 均價 <strong style="color:var(--gold);">${m.avg > 0 ? platHtml(m.avg) : "無成交"}</strong> ｜ 量 ${m.vol} 筆
          </div>
        </div>
        <a class="mini-btn" href="${buildItemPageUrl(item.slug, tier.key)}">看圖表</a>
      </div>
    `;
  }).join("");

  return `
    <tr class="expand-row">
      <td colspan="${colCount}">
        <div class="breakdown-header">
          <div><strong>${item.name} — 四階精煉行情對照（${rangeText}）</strong></div>
          <a class="mini-btn" href="${item.url}" target="_blank" rel="noopener">前往購買 ↗</a>
        </div>
        <div class="parts-breakdown">${cardsHtml}</div>
      </td>
    </tr>
  `;
}

function renderTable() {
  const items = window.WF_DATA.items;
  const range = timeRangeEl.value;
  const rangeText = range === "90d" ? "90天" : "48h";
  const mode = rankModeEl.value;
  const sortBy = sortByEl.value;
  const sanityMode = sanityFilterEl.value;
  const profitType = currentCategory === "profit" ? profitTypeFilterEl.value : "all";
  const effCat = getEffectiveSubCat();
  const rarity = (effCat === "arcane" || effCat === "mod") ? rarityFilterEl.value : "all";
  const era = effCat === "relic" ? eraFilterEl.value : "all";
  const keyword = tableSearchInputEl.value.trim().toLowerCase();

  const isPrimeCat = PRIME_COMPARE_CATS.has(currentCategory);
  const isModCat = currentCategory === "mod";
  const isRelicCat = currentCategory === "relic";
  const isDucatCat = currentCategory === "ducats";
  const isProfitCat = currentCategory === "profit";
  const showCompareCol = isPrimeCat || isModCat || isRelicCat || isDucatCat || isProfitCat;
  const colCount = showCompareCol ? 7 : 6;

  compareColHeaderEl.classList.toggle("hidden", !showCompareCol);
  if (isPrimeCat) compareColHeaderEl.textContent = "散件 vs 整套比價";
  else if (isModCat) compareColHeaderEl.textContent = "0等 vs 滿等價差";
  else if (isRelicCat) compareColHeaderEl.textContent = "完整 vs 光輝價差";
  else if (isDucatCat) compareColHeaderEl.textContent = "杜卡德 CP 值";
  else if (isProfitCat) compareColHeaderEl.textContent = "賺錢 CP 評估";

  if (effCat === "relic") {
    document.getElementById("priceColHeader").textContent = (mode === "max" ? "光輝 " : "完整 ") + rangeText + " 均價";
  } else if (NO_RANK_CATS.has(effCat)) {
    document.getElementById("priceColHeader").textContent = `${rangeText} 均價`;
  } else {
    document.getElementById("priceColHeader").textContent = (mode === "max" ? "滿級 " : "0 級 ") + rangeText + " 均價";
  }
  document.getElementById("volColHeader").textContent = `${rangeText} 成交量`;

  let blockedCount = 0;
  let filtered = [];

  for (const item of items) {
    if (currentCategory === "watchlist") {
      if (!isSaved(item.slug)) continue;
    } else if (currentCategory === "ducats") {
      if (!item.ducats || item.ducats <= 0) continue;
    } else if (currentCategory === "profit") {
      if (profitType !== "all" && item.category !== profitType) continue;
    } else if (currentCategory !== "all" && item.category !== currentCategory) {
      continue;
    }

    if (rarity !== "all" && item.rarity !== rarity) continue;
    if (era !== "all" && item.relic_era !== era) continue;

    const itemMode = (isProfitCat && profitType === "all" && item.has_subtype) ? "r0" : mode;
    const m = getMetric(item, range, itemMode);

    if (keyword) {
      const matchName = (item.name || "").toLowerCase().includes(keyword);
      const matchSlug = (item.slug || "").toLowerCase().includes(keyword);
      const matchEn = (item.en_name || "").toLowerCase().includes(keyword);
      if (!matchName && !matchSlug && !matchEn) continue;
    }

    const sanity = evaluatePriceSanity(item, itemMode, range);
    if (sanity.suspect) blockedCount += 1;

    if (sanityMode === "hide" && sanity.suspect) continue;
    if (sanityMode === "only_suspect" && !sanity.suspect) continue;

    filtered.push({ item, metric: m, sanity, itemMode });
  }

  filtered.sort((a, b) => {
    const pA = a.metric.avg, pB = b.metric.avg;
    const vA = a.metric.vol, vB = b.metric.vol;

    if (sortBy === "cp_desc") {
      return calcProfitMetrics(b.item, range, b.itemMode).score - calcProfitMetrics(a.item, range, a.itemMode).score;
    }
    if (sortBy === "turnover_desc") {
      return calcProfitMetrics(b.item, range, b.itemMode).turnover - calcProfitMetrics(a.item, range, a.itemMode).turnover;
    }
    if (sortBy === "vol_desc") return (vB - vA) || (pB - pA);
    if (sortBy === "price_desc") return pB - pA;
    if (sortBy === "price_asc") return pA - pB;
    if (sortBy === "ducats_ratio_desc") return getDucatsRatio(b.item, range) - getDucatsRatio(a.item, range);
    if (sortBy === "ducats_desc") return (b.item.ducats || 0) - (a.item.ducats || 0);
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

  tableBodyEl.innerHTML = pageRows.map(({ item, metric, sanity, itemMode }, idx) => {
    const rank = startIdx + idx + 1;
    const rankClass = (sortBy.startsWith("name") ? "" : (rank <= 3 ? `rank-${rank}` : ""));
    const mainPrice = metric.avg;
    const mainVol = metric.vol;

    let subText = item.has_rank
      ? `${CATEGORY_NAMES[item.category] || ""} ｜ 最高等級 R${item.max_rank}`
      : (CATEGORY_NAMES[item.category] || "無等級");
    if (item.category === "prime_part") {
      const qtyNote = item.qty_in_set > 1 ? ` ｜ 整套需 ×${item.qty_in_set}` : "";
      subText = `${CATEGORY_NAMES.prime_part} ｜ ${item.slug}${qtyNote}`;
    } else if (item.category === "relic") {
      subText = `${CATEGORY_NAMES.relic} ｜ ${item.slug}`;
    }

    let altLabel = "無等級區分";
    if (item.has_subtype) {
      const other = getMetric(item, range, itemMode === "max" ? "r0" : "max");
      altLabel = itemMode === "max"
        ? `完整均價：${platHtml(other.avg)}`
        : `光輝均價：${platHtml(other.avg)}`;
    } else if (item.has_rank) {
      const other = getMetric(item, range, itemMode === "max" ? "r0" : "max");
      altLabel = itemMode === "max"
        ? `R0 均價：${platHtml(other.avg)}`
        : `滿級 (R${item.max_rank})：${platHtml(other.avg)}`;
    }

    const trends = getItemTrends(item, itemMode);
    const trendTd = `
      <td class="trend-cell">
        <div class="trend-pills">
          ${renderSimpleTrendPill("1週", trends.w1)}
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
            <div class="cmp-sub">整套 ${platHtml(cmp.setPrice)} ｜ 散件和 ${platHtml(cmp.partsTotal)}</div>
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
          if (sp.diff > 0) badgeHtml = `<span class="verdict-parts">升滿 +${platHtml(sp.diff)}</span>`;
          else if (sp.diff < 0) badgeHtml = `<span class="verdict-set">滿等反低 ${platHtml(Math.abs(sp.diff))}</span>`;
          else badgeHtml = `<span class="verdict-warn">0等與滿等同價</span>`;
        }
        compareTd = `
          <td class="cmp-cell">
            <div class="cmp-top">${badgeHtml}</div>
            <div class="cmp-sub">0等 ${platHtml(sp.r0Price)} ｜ 滿等(R${item.max_rank}) ${platHtml(sp.maxPrice)}</div>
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
          if (sp.diff > 0) badgeHtml = `<span class="verdict-parts">精煉 +${platHtml(sp.diff)}</span>`;
          else if (sp.diff < 0) badgeHtml = `<span class="verdict-set">完整反高 ${platHtml(Math.abs(sp.diff))}</span>`;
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
            <div class="cmp-sub">完整 ${platHtml(sp.intactPrice)} ｜ 光輝 ${platHtml(sp.radPrice)}</div>
          </td>
        `;
        if (isOpen) breakdownTr = renderRelicBreakdownRow(item, range, colCount);
      }
    } else if (isDucatCat) {
      const ratio = getDucatsRatio(item, range);
      compareTd = `
        <td class="cmp-cell">
          <div class="cmp-top"><span class="${ratio >= 10 ? "verdict-parts" : "verdict-set"}">${ratio > 0 ? ducatRatioHtml(ratio) : "無成交"}</span></div>
          <div class="cmp-sub">總杜卡德價值：${ducatHtml(item.ducats)}</div>
        </td>
      `;
    } else if (isProfitCat) {
      const pm = calcProfitMetrics(item, range, itemMode);
      compareTd = `
        <td class="cmp-cell" title="${pm.reason}">
          <div class="cmp-top">
            <span class="${pm.badgeClass}">${pm.label}</span>
            <span class="cp-score-pill">CP ${pm.score}</span>
          </div>
          <div class="cmp-sub">${pm.reason}（日均 ${pm.dailyVol} 筆）</div>
        </td>
      `;
    }

    const extraBadge = (item.category === "arcane" || item.category === "mod")
      ? rarityBadgeHtml(item.rarity)
      : (item.category === "relic" ? eraBadgeHtml(item.relic_era) : "");
    const saved = isSaved(item.slug);
    const warnBadge = sanity.suspect
      ? `<span class="suspect-badge" title="${sanity.reason}">⚠ 疑似異常</span>`
      : "";
    const warnNote = sanity.suspect
      ? `<div class="item-warn-note">${sanity.reason}</div>`
      : "";

    const itemRankParam = (item.has_rank || item.has_subtype) ? itemMode : "max";

    return `
      <tr class="clickable-row" onclick="goItem('${item.slug}', '${itemRankParam}')">
        <td class="rank-num ${rankClass}">#${rank}</td>
        <td>
          <div class="item-cell">
            <img class="item-thumb" src="${getItemThumb(item)}" alt="" onerror="handleImgFallback(this)" />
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
          <div class="price-main">${platHtml(mainPrice)}</div>
          <div class="price-alt">${altLabel}</div>
        </td>
        <td>
          <span class="vol-badge ${mainVol < 3 ? 'vol-low' : ''}">${mainVol} 筆</span>
        </td>
        <td onclick="event.stopPropagation()">
          <div class="action-cell">
            <button class="star-btn ${saved ? "saved" : ""}" title="${saved ? "移出收藏" : "加入收藏"}" onclick="toggleWatchlist('${item.slug}', event)">${saved ? "★" : "☆"}</button>
            <a class="wfm-btn" href="${item.url}" target="_blank" rel="noopener">購買 ↗</a>
          </div>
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

function initRanking() {
  const params = new URLSearchParams(window.location.search);
  const catParam = params.get("cat") || "all";
  currentCategory = CATEGORY_NAMES[catParam] ? catParam : "all";

  if (!initCommonData()) {
    renderNavbar(currentCategory);
    document.getElementById("statusText").textContent = "找不到 data.js，請確認檔案位置！";
    finishPageLoad();
    return;
  }

  renderNavbar(currentCategory);

  const titleText = currentCategory === "profit"
    ? CATEGORY_NAMES.profit
    : `${CATEGORY_NAMES[currentCategory]}排行榜`;
  document.title = `${titleText} | Warframe Market`;
  document.getElementById("rankingTitle").textContent = titleText;

  profitTypeGroupEl.classList.toggle("hidden", currentCategory !== "profit");
  initCustomSelects();
  syncSubFiltersVisibility();
  updateSortOptions(currentCategory);

  const resetAndRender = () => { currentPage = 1; expandedRows.clear(); renderTable(); };
  profitTypeFilterEl.addEventListener("change", () => {
    syncSubFiltersVisibility();
    resetAndRender();
  });
  timeRangeEl.addEventListener("change", resetAndRender);
  rarityFilterEl.addEventListener("change", resetAndRender);
  eraFilterEl.addEventListener("change", resetAndRender);
  rankModeEl.addEventListener("change", resetAndRender);
  sortByEl.addEventListener("change", resetAndRender);
  sanityFilterEl.addEventListener("change", resetAndRender);
  tableSearchInputEl.addEventListener("input", resetAndRender);

  window.onWatchlistChanged = () => {
    renderTable();
    if (typeof window.refreshNautilus === "function") window.refreshNautilus();
  };

  renderTable();
  finishPageLoad();
}

initRanking();
