let spotlightItems = [];
let spotlightIdx = 0;
let spotlightElapsed = 0;
let spotlightLastTs = 0;
let spotlightPaused = false;
let spotlightRaf = null;
const SPOTLIGHT_INTERVAL = 3200;

function getHotCandidates() {
  const list = [];
  for (const it of window.WF_DATA.items) {
    const mode = (it.has_rank || it.has_subtype) ? "r0" : "max";
    const m48 = getMetric(it, "48h", mode);
    if (m48.vol < 5 || m48.avg < 8) continue;
    if (evaluatePriceSanity(it, mode, "48h").suspect) continue;

    const trends = getItemTrends(it, mode);
    const turnover = m48.avg * m48.vol;
    list.push({ item: it, mode, m48, trends, turnover });
  }
  return list;
}

function renderSpotlightCard() {
  const wrap = document.getElementById("spotlightBody");
  if (!wrap || spotlightItems.length === 0) return;

  const entry = spotlightItems[spotlightIdx];
  const { item, m48, trends } = entry;
  const tagText = CATEGORY_NAMES[item.category] || item.category;
  const extraBadge = (item.category === "arcane" || item.category === "mod")
    ? rarityBadgeHtml(item.rarity)
    : (item.category === "relic" ? eraBadgeHtml(item.relic_era) : "");

  spotlightElapsed = 0;
  spotlightLastTs = performance.now();

  wrap.innerHTML = `
    <a class="spotlight-card fade-swap" href="item.html?slug=${encodeURIComponent(item.slug)}">
      <div class="spotlight-left">
        <img class="spotlight-thumb" src="${getItemThumb(item)}" alt="" onerror="handleImgFallback(this)" />
        <div>
          <div class="spotlight-meta">
            <span class="spotlight-pill">🔥 市場焦點 ${spotlightIdx + 1}/${spotlightItems.length}</span>
            <span class="cat-tag">${tagText}</span>${extraBadge}
          </div>
          <div class="spotlight-name">${item.name}</div>
          <div class="spotlight-en">${item.en_name || slugToEnglish(item.slug)}</div>
        </div>
      </div>
      <div class="spotlight-right">
        <div class="spotlight-price">${platHtml(m48.avg)}</div>
        <div class="spotlight-sub">
          <span>48h 成交 ${m48.vol} 筆</span>
          ${renderSimpleTrendPill("1週", trends.w1)}
        </div>
      </div>
      <div class="spotlight-progress">
        <div class="spotlight-progress-bar" id="spotlightProgressBar" style="width:0%;"></div>
      </div>
    </a>
  `;

  document.querySelectorAll(".spot-dot").forEach((dot, i) => {
    dot.classList.toggle("active", i === spotlightIdx);
  });
}

function stepSpotlight(delta) {
  if (spotlightItems.length === 0) return;
  spotlightIdx = (spotlightIdx + delta + spotlightItems.length) % spotlightItems.length;
  renderSpotlightCard();
}

function jumpSpotlight(idx) {
  spotlightIdx = idx;
  renderSpotlightCard();
}

// 單一 rAF 同時控制讀條寬度與切頁，暫停與續跑 100% 同步不漂移
function startSpotlightLoop() {
  if (spotlightRaf) cancelAnimationFrame(spotlightRaf);
  spotlightLastTs = performance.now();

  const tick = (now) => {
    const dt = Math.min(100, Math.max(0, now - spotlightLastTs));
    spotlightLastTs = now;

    if (!spotlightPaused && !document.hidden && spotlightItems.length > 1) {
      spotlightElapsed += dt;
      const pct = Math.min(100, (spotlightElapsed / SPOTLIGHT_INTERVAL) * 100);
      const bar = document.getElementById("spotlightProgressBar");
      if (bar) bar.style.width = `${pct}%`;

      if (spotlightElapsed >= SPOTLIGHT_INTERVAL) {
        stepSpotlight(1);
      }
    }
    spotlightRaf = requestAnimationFrame(tick);
  };

  spotlightRaf = requestAnimationFrame(tick);
}

function buildHotCardHtml({ item, m48, trends }) {
  return `
    <a class="hot-card" href="item.html?slug=${encodeURIComponent(item.slug)}">
      <div class="hot-card-top">
        <img class="hot-thumb" src="${getItemThumb(item)}" alt="" onerror="handleImgFallback(this)" />
        <div style="min-width:0;">
          <div class="hot-name">${item.name}</div>
          <div class="hot-cat">${CATEGORY_NAMES[item.category] || item.category}</div>
        </div>
      </div>
      <div class="hot-card-bottom">
        <div>
          <div class="hot-price">${platHtml(m48.avg)}</div>
          <div class="hot-vol">48h ${m48.vol} 筆</div>
        </div>
        ${renderSimpleTrendPill("1週", trends.w1)}
      </div>
    </a>
  `;
}

function renderTrendingSection() {
  const sec = document.getElementById("trendingSection");
  const candidates = getHotCandidates();
  if (!sec || candidates.length === 0) return;

  spotlightItems = [...candidates]
    .sort((a, b) => b.turnover - a.turnover)
    .slice(0, 6);

  const hotByVol = [...candidates]
    .sort((a, b) => b.m48.vol - a.m48.vol)
    .slice(0, 10);

  const dotsHtml = spotlightItems.map((_, i) =>
    `<button class="spot-dot ${i === 0 ? "active" : ""}" onclick="jumpSpotlight(${i})" aria-label="第 ${i + 1} 項"></button>`
  ).join("");

  const singleRowHtml = hotByVol.map(buildHotCardHtml).join("");

  sec.innerHTML = `
    <div class="spotlight-wrap" id="spotlightWrap">
      <div class="spotlight-bar">
        <span class="section-heading">近期熱門焦點</span>
        <div class="spot-controls">
          <div class="spot-dots">${dotsHtml}</div>
          <button class="spot-nav-btn" onclick="stepSpotlight(-1)" title="上一個">‹</button>
          <button class="spot-nav-btn" onclick="stepSpotlight(1)" title="下一個">›</button>
        </div>
      </div>
      <div id="spotlightBody"></div>
    </div>

    <div class="hot-grid-head">
      <span class="section-heading">48h 熱門成交速覽</span>
      <div style="display:flex; gap:14px; align-items:center;">
        <a class="hot-more-link" href="ranking.html?cat=profit">💰 賺錢 CP 榜 →</a>
        <a class="hot-more-link" href="ranking.html?cat=all">完整排行榜 →</a>
      </div>
    </div>
    <div class="hot-marquee-viewport">
      <div class="hot-marquee-track">
        ${singleRowHtml}
        ${singleRowHtml}
      </div>
    </div>
  `;

  sec.classList.remove("hidden");
  renderSpotlightCard();
  startSpotlightLoop();

  const wrapEl = document.getElementById("spotlightWrap");
  wrapEl.addEventListener("mouseenter", () => {
    spotlightPaused = true;
    wrapEl.classList.add("paused");
  });
  wrapEl.addEventListener("mouseleave", () => {
    spotlightPaused = false;
    spotlightLastTs = performance.now();
    wrapEl.classList.remove("paused");
  });
}

function initHome() {
  if (!initCommonData()) {
    renderNavbar("home");
    document.getElementById("heroSub").textContent = "找不到 data.js，請確認 data.js 與 index.html 在同一個資料夾！";
    finishPageLoad();
    return;
  }

  renderNavbar("home");
  bindGlobalSearch("heroSearchInput", "clearHeroSearch", "searchDropdown", "heroSearchBtn");
  renderTrendingSection();
  finishPageLoad();
}

initHome();
