function initHome() {
  if (!initCommonData()) {
    renderNavbar("home");
    document.getElementById("heroSub").textContent = "找不到 data.js，請確認 data.js 與 index.html 在同一個資料夾！";
    return;
  }

  renderNavbar("home");
  bindGlobalSearch("heroSearchInput", "clearHeroSearch", "searchDropdown");
}

initHome();
