let activeItem = null;
let fromCategory = "";
let activeDetailTab = "chart";
let chartRange = "90d";
let chartRank = "max";
let priceChart = null;
let volChart = null;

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
}

function openRelicChartTier(tierKey) {
  chartRank = tierKey;
  const rankSelect = document.getElementById("chartRankSelect");
  if (rankSelect) rankSelect.value = tierKey;
  if (activeItem) renderDetailTelemetry(activeItem, tierKey);
  switchDetailTab("chart");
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
    const fromSuffix = fromCategory ? `&from=${encodeURIComponent(fromCategory)}` : "";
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
            ${!isCurrent ? `<a class="mini-btn" href="item.html?slug=${encodeURIComponent(p.slug)}${fromSuffix}">切換</a>` : ""}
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
          目前 <code>data.js</code> 尚未寫入交易稅、描述與掉落表。<br/>
          之後更新 <code>fetch_data.py</code> 跑一次 <code>--meta</code> 就會自動填滿這個區塊！
        </div>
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

function initItemPage() {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get("slug") || "";
  const fromParam = params.get("from") || "";
  fromCategory = CATEGORY_NAMES[fromParam] ? fromParam : "";

  const dataReady = initCommonData();
  renderNavbar(fromCategory || "home");
  bindGlobalSearch("heroSearchInput", "clearHeroSearch", "searchDropdown");

  const backBtn = document.getElementById("backToRankBtn");
  if (fromCategory) {
    backBtn.href = `ranking.html?cat=${encodeURIComponent(fromCategory)}`;
    backBtn.textContent = `← 返回${CATEGORY_NAMES[fromCategory]}排行榜`;
    backBtn.classList.remove("hidden");
  }

  if (!dataReady) {
    document.getElementById("itemNotFound").textContent = "找不到 data.js，請確認檔案位置！";
    document.getElementById("itemNotFound").classList.remove("hidden");
    return;
  }

  const item = window.WF_DATA.items.find(it => it.slug === slug);
  if (!item) {
    document.getElementById("itemNotFound").classList.remove("hidden");
    return;
  }

  activeItem = item;
  document.title = `${item.name} | Warframe Market`;

  const searchInput = document.getElementById("heroSearchInput");
  searchInput.value = item.name;
  document.getElementById("clearHeroSearch").classList.remove("hidden");

  const detailPanel = document.getElementById("detailPanel");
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
    <button class="chip-action" data-copy="${escapeHtml(enName)}" onclick="copyFromBtn(this)">📋 複製英文名</button>
    <button class="chip-action" data-copy="${escapeHtml(item.name)}" onclick="copyFromBtn(this)">📋 複製中文名</button>
    ${bulkHtml}
  `;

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
      <option value="max">等級: 滿等 (R${item.max_rank})</option>
      <option value="r0">等級: 0</option>
    `;
    chartRank = ["max", "r0"].includes(rankParam) ? rankParam : "max";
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

  const tabParam = params.get("tab");
  const initialTab = ["chart", "compare", "drops"].includes(tabParam) ? tabParam : "chart";
  switchDetailTab(initialTab);
}

initItemPage();
