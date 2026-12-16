let spotlightItems = [];
let spotlightIdx = 0;
let spotlightTimer = null;
const SPOTLIGHT_INTERVAL = 2800;

function getHotCandidates() {
  const list = [];
  for (const it of window.WF_DATA.items) {
    const mode = it.has_subtype ? "r0" : "max";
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

  wrap.innerHTML = `
    <a class="spotlight-card fade-swap" href="item.html?slug=${encodeURIComponent(item.slug)}">
      <div class="spotlight-left">
        <img class="spotlight-thumb" src="${item.thumb}" alt="" onerror="this.style.visibility='hidden'" />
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
        <div class="spotlight-price">${m48.avg} <span>白金</span></div>
        <div class="spotlight-sub">
          <span>48h 成交 ${m48.vol} 筆</span>
          ${renderSimpleTrendPill("1週", trends.w1)}
        </div>
      </div>
      <div class="spotlight-progress">
        <div class="spotlight-progress-bar" style="animation-duration:${SPOTLIGHT_INTERVAL}ms;"></div>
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
  startSpotlightTimer();
}

function startSpotlightTimer() {
  stopSpotlightTimer();
  spotlightTimer = setInterval(() => stepSpotlight(1), SPOTLIGHT_INTERVAL);
}

function stopSpotlightTimer() {
  if (spotlightTimer) {
    clearInterval(spotlightTimer);
    spotlightTimer = null;
  }
}

function buildHotCardHtml({ item, m48, trends }) {
  return `
    <a class="hot-card" href="item.html?slug=${encodeURIComponent(item.slug)}">
      <div class="hot-card-top">
        <img class="hot-thumb" src="${item.thumb}" alt="" onerror="this.style.visibility='hidden'" />
        <div style="min-width:0;">
          <div class="hot-name">${item.name}</div>
          <div class="hot-cat">${CATEGORY_NAMES[item.category] || item.category}</div>
        </div>
      </div>
      <div class="hot-card-bottom">
        <div>
          <div class="hot-price">${m48.avg} p</div>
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

  // 市場焦點：綜合 48h 交易額（均價 × 成交量）取前 6 名快速輪播
  spotlightItems = [...candidates]
    .sort((a, b) => b.turnover - a.turnover)
    .slice(0, 6);

  // 48h 熱門成交速覽：取前 10 名做成無縫橫向跑馬燈（滑鼠移入自動暫停）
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
          <button class="spot-nav-btn" onclick="stepSpotlight(-1); startSpotlightTimer();" title="上一個">‹</button>
          <button class="spot-nav-btn" onclick="stepSpotlight(1); startSpotlightTimer();" title="下一個">›</button>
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
  startSpotlightTimer();

  const wrapEl = document.getElementById("spotlightWrap");
  wrapEl.addEventListener("mouseenter", () => {
    stopSpotlightTimer();
    wrapEl.classList.add("paused");
  });
  wrapEl.addEventListener("mouseleave", () => {
    wrapEl.classList.remove("paused");
    startSpotlightTimer();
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
  bindGlobalSearch("heroSearchInput", "clearHeroSearch", "searchDropdown");
  renderTrendingSection();
  finishPageLoad();
}

initHome();
