(function () {
  const STATE_KEY = "wf_nautilus_state_v4";
  const AUTO_ROTATE_MS = 8500;

  let state = { open: true };
  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
    if (saved && typeof saved === "object" && typeof saved.open === "boolean") {
      state.open = saved.open;
    }
  } catch {}

  let lines = [];
  let lineIdx = 0;
  let rotateTimer = null;
  let isHovering = false;
  let rootEl, orbEl, bubbleEl, textEl, tagEl, countEl;

  // ==================== 戰甲／武器／賦能／Mod 專屬吐槽與誇獎台詞庫 ====================
  const ITEM_LORE_RULES = [
    // 守護與本尊
    { prefix: "nautilus_prime", mood: "praise", tag: "本尊登場", text: "哎呀，這不是全始源星系最可靠、最帥氣的鸚鵡螺 Prime 嗎？買我絕對不虧，附贈吸怪與自動修船服務！" },
    { prefix: "verglas_prime", mood: "praise", tag: "我的專屬神槍", text: "這把是我的專屬冰凍雷射！裝滿 Mod 之後我清怪速度有時候比指揮官還快，低調一點別跟別人說。" },
    { prefix: "shade_prime", mood: "calm", tag: "同業觀察", text: "幽靈 Prime 專精隱身保命，雖然沒有我帥，但搭配技能流戰甲確實挺好用的。" },
    { prefix: "wyrm_prime", mood: "calm", tag: "同業觀察", text: "蛟龍 Prime 的狀態免疫相當貼心，高壓場合偶爾能救你一命。" },

    // 熱門 Prime 戰甲（整套與散件都會自動觸發！）
    { prefix: "kullervo_prime", mood: "praise", tag: "近戰核彈", text: "Kullervo Prime 一刀下去滿畫面紅爆數字！人氣高到成交量嚇人，買之前記得先看最新 48h 價位別追高。" },
    { prefix: "sevagoth_prime", mood: "praise", tag: "暗影收割", text: "Sevagoth Prime 帥到沒朋友，雙集團卡全屏清圖超舒壓！但要先幫指揮官祈禱：本體、暗影加爪子，你的 Forma 庫存撐得住嗎？" },
    { prefix: "khora_prime", mood: "praise", tag: "刷資天后", text: "Khora Prime 是農夫界永遠的神！花點白金收回來，進鋼鐵生存開大籠子甩鞭子，很快就能連本帶利賺回來。" },
    { prefix: "wisp_prime", mood: "praise", tag: "全隊摯愛", text: "Wisp Prime 只要往地上插三朵花，全隊攻速跑速回血直接拉滿！永遠不會退環境的萬金油戰甲。" },
    { prefix: "revenant_prime", mood: "praise", tag: "無敵代名詞", text: "Revenant Prime 開了催眠皮膚根本不會死！打高波數鋼鐵或執政官懶得躲招時，帶他出門就對了。" },
    { prefix: "gauss_prime", mood: "praise", tag: "貼牆音速", text: "Gauss Prime 跑起來連我的鏡頭都追不上！建議指揮官操作時小心門框，撞牆撞到暈車我可不負責喔。" },
    { prefix: "volt_prime", mood: "praise", tag: "三傻常客", text: "Volt Prime 上可秒捕獲、中可炸聖殿、下可打夜靈三傻，從萌新用到老屁股都不會過氣的常青樹！" },
    { prefix: "saryn_prime", mood: "praise", tag: "全圖毒王", text: "Saryn Prime 一開孢子，還沒看到怪在哪裡經驗值就自己跳出來了！聖殿與高難度常勝軍。" },
    { prefix: "mesa_prime", mood: "praise", tag: "西部神槍", text: "Mesa Prime 開 4 技原地轉一圈，畫面上的敵人瞬間蒸發！而且造型帥氣度也是始源星系前幾名。" },
    { prefix: "octavia_prime", mood: "calm", tag: "掛機舞王", text: "Octavia Prime 只要跟著節拍蹲下站起來，怪就會聽音樂把自己打死……最強大但也最容易讓人打瞌睡的戰甲。" },
    { prefix: "titania_prime", mood: "praise", tag: "音速妖精", text: "Titania Prime 刷虛空捕獲裂縫 40 秒一場！農核桃效率天花板，買了絕對能幫你省下一大堆時間。" },
    { prefix: "wukong_prime", mood: "calm", tag: "雲霧老友", text: "Wukong Prime 一朵筋斗雲穿過所有雷射門，刷間諜與救援任務最省心的好夥伴。" },
    { prefix: "protea_prime", mood: "praise", tag: "砲台工匠", text: "Protea Prime 既能無限產彈藥能量，火砲輸出又爆炸高，根本是一人軍隊！" },
    { prefix: "xaku_prime", mood: "praise", tag: "自動拆箱", text: "Xaku Prime 偷敵人的槍自己開火，還能開大招全圖震碎箱子，刷集團獎章和稀有資源超好用！" },
    { prefix: "lavos_prime", mood: "calm", tag: "煉金大師", text: "Lavos Prime 不用藍條改吃冷卻，開銳捷號當艦長簡直完美！每次他上船我都覺得引擎特別順暢。" },
    { prefix: "yareli_prime", mood: "calm", tag: "滑板偶像", text: "Yareli Prime 騎浪漪珊瑚減傷超高，但室內地圖轉彎技術考驗指揮官的駕照有沒有過關喔！" },
    { prefix: "hildryn_prime", mood: "praise", tag: "護盾坦克", text: "Hildryn Prime 渾身都是護盾還能扒光敵人護甲，飛在天上轟炸超霸氣。" },
    { prefix: "baruuk_prime", mood: "praise", tag: "物理超渡", text: "Baruuk Prime 平常講和平，怒氣條一掉直接拳風隔牆轟爆全場，反差萌第一名。" },
    { prefix: "nova_prime", mood: "praise", tag: "控場天花板", text: "Nova Prime 現在能隨時切換加速跟減速，防禦加速刷怪、攔截減速控場，隊友看到你直接按讚！" },
    { prefix: "nekros_prime", mood: "praise", tag: "摸屍專家", text: "Nekros Prime 開著褻瀆站在角落就能多摸一堆資源，跟 Khora 一起組隊簡直是資源印鈔機。" },
    { prefix: "mirage_prime", mood: "praise", tag: "光影炸場", text: "Mirage Prime 分身配日蝕增傷，不管玩武器流還是稜鏡球流，傷害面板都誇張到不行。" },
    { prefix: "rhino_prime", mood: "calm", tag: "鋼鐵老大哥", text: "Rhino Prime 的戰吼幾乎是全遊戲最萬用的增傷技能，簡單暴力又可靠！" },
    { prefix: "ember_prime", mood: "calm", tag: "烈焰女王", text: "Ember Prime 隕石從天而降，清低中階圖超爽，外觀黨倉庫裡必備的一尊戰甲。" },
    { prefix: "frost_prime", mood: "praise", tag: "冰罩護衛", text: "Frost Prime 改版後冰凍疊爆擊又疊超宏防護，早就不是只會蓋球守點的冰塊囉！" },
    { prefix: "harrow_prime", mood: "calm", tag: "爆頭牧師", text: "Harrow Prime 上鏈條、敲香爐、全隊紅爆回藍！只要隊友別搶光你的怪，玩起來手感一流。" },
    { prefix: "garuda_prime", mood: "praise", tag: "血之女皇", text: "Garuda Prime 內建回藍配無敵大招，切出血流傷害高得嚇人。" },
    { prefix: "nidus_prime", mood: "calm", tag: "感染之王", text: "Nidus Prime 只要在生存裡疊滿層數就幾乎死不了，就是短任務裡還沒疊完隊友就到撤離點了……" },
    { prefix: "zephyr_prime", mood: "praise", tag: "龍捲風神", text: "Zephyr Prime 跳在空中就自帶高爆率加龍捲風擴散，低投資也能打出天文數字！" },
    { prefix: "nezha_prime", mood: "praise", tag: "風火輪", text: "Nezha Prime 跑得快、有火圈免傷又能插矛全場易傷，手感滑順到像在冰上飄移。" },
    { prefix: "ivara_prime", mood: "calm", tag: "隱身獵手", text: "Ivara Prime 隱身散步過間諜、抓保育動物、釣魚全都零壓力，休閒農夫的秘密武器。" },
    { prefix: "vauban_prime", mood: "warn", tag: "材料黑洞", text: "Vauban Prime 的黑洞聚怪超好玩，但組裝要吃一堆奧席金屬和永凍晶礦，收套前記得先看看倉庫材料夠不夠喔！" },
    { prefix: "grendel_prime", mood: "calm", tag: "貪吃坦克", text: "Grendel Prime 把怪吞進肚子滾成肉球！而且他的滋養技能堪稱全遊戲最香的移植技能之一。" },
    { prefix: "caliban_prime", mood: "praise", tag: "靈煞指揮", text: "Caliban Prime 召喚小弟幫打又能扒甲回盾，重製之後強度跟排場都帥氣升級！" },

    // 經典武器
    { prefix: "glaive_prime", mood: "praise", tag: "投擲天花板", text: "戰刃 Prime 丟出去引爆直接強制高額切割，多年來價格一直居高不下的傳奇近戰！" },
    { prefix: "acceltra_prime", mood: "praise", tag: "連發火箭", text: "迅發電漿炮 Prime 射起來超爽快，記得配個彈藥轉換，不然子彈噴得比白金還快。" },
    { prefix: "epitaph_prime", mood: "praise", tag: "上狀態神副", text: "墓指 Prime 不管拿來範圍掛異常還是蓄力爆頭都頂尖，副武器欄的萬年常客！" },
    { prefix: "fulmin_prime", mood: "calm", tag: "無限彈藥", text: "雷霆 Prime 自帶充能無限彈藥，消音霰彈跟自動步槍隨意切換，開荒推圖超安逸。" },
    { prefix: "burston_prime", mood: "praise", tag: "靈化神槍", text: "伯斯頓 Prime 裝上靈化之源後直接化身雷射機槍，零件雖然親民但實用度絕對頂級！" },
    { prefix: "latron_prime", mood: "praise", tag: "彈跳神武", text: "拉特昂 Prime 靈化後子彈到處彈跳還能扒甲，別因為它便宜就小看它的實力喔。" },
    { prefix: "strun_wraith", mood: "praise", tag: "靈化黑馬", text: "斯特朗亡魂搭上靈化直接起飛！這類入侵絕版品價格波動很大，撿到低價就是賺到。" },
    { prefix: "nikana_prime", mood: "praise", tag: "武士名刀", text: "侍刃 Prime 顏值與切割傷害雙雙在線，手感俐落，近戰控倉庫裡總要留一把。" },
    { prefix: "okina_prime", mood: "praise", tag: "靈化雙匕", text: "歐奇納 Prime 裝上靈化後跑速飛快又能叫出冰刃分身，人氣超高！" },

    // 熱門賦能
    { prefix: "arcane_energize", mood: "praise", tag: "萬年硬通貨", text: "充沛賦能登場！戰甲界的黃金硬通貨，價格只要稍微回檔就會被缺藍的指揮官們秒光。" },
    { prefix: "arcane_hot_shot", mood: "praise", tag: "版本寵兒", text: "暴炎賦能最近熱度爆表，滿級單價漂亮又天天爆賣，出門刷到直接荷包滿滿！" },
    { prefix: "arcane_aegis", mood: "praise", tag: "護盾保險", text: "神盾賦能一觸發直接變相無敵十幾秒，盾甲流保命神器，需求量一直都很穩！" },
    { prefix: "arcane_avenger", mood: "praise", tag: "加算爆率", text: "復仇者賦能直接給你加算 +45% 爆擊率，連本來不爆擊的武器都能打出黃橘字，高玩最愛！" },
    { prefix: "arcane_fury", mood: "praise", tag: "近戰增傷", text: "狂怒賦能配爆擊近戰幾乎常駐滿層增傷，市場成交超穩，是很好脫手的賦能之一。" },
    { prefix: "arcane_velocity", mood: "praise", tag: "Mesa 專武", text: "迅速賦能根本是為了 Mesa 的和平使者量身打造的，手槍射速直接起飛！" },
    { prefix: "arcane_steadfast", mood: "calm", tag: "省藍奇兵", text: "堅決賦能觸發後連放三次技能不耗藍，對愛亂甩技能的指揮官超友善。" },
    { prefix: "arcane_reaper", mood: "calm", tag: "近戰續航", text: "收割者賦能兼顧護甲跟回血，近戰硬扛流的好夥伴，滿級價位也一直挺有看頭。" },
    { prefix: "molt_augmented", mood: "praise", tag: "強度必備", text: "蛻化效能幾乎每隻吃強度的戰甲都會塞一顆，扎日曼聲望變現最穩的印鈔選擇！" },
    { prefix: "melee_influence", mood: "praise", tag: "近戰版本神", text: "近戰感電一電電全場，直接改寫整個近戰生態的神級賦能！自己一定要先留一顆滿級再賣多餘的。" },
    { prefix: "melee_duplicate", mood: "praise", tag: "黃爆翻倍", text: "近戰連打只從深層科研或每週網格掉，稀缺度高，價格一直維持在很香的水準。" },
    { prefix: "exodia_contagion", mood: "praise", tag: "瘟疫傳奇", text: "神威觸染是季節限定活動品，每次活動結束隔幾個月就會慢慢回漲，囤貨黨的最愛！" },
    { prefix: "longbow_sharpshot", mood: "calm", tag: "弓箭爆頭", text: "長弓銳箭給弓箭的獨立倍率誇張到不行，就是雙衍王境刷起來有點看臉。" },

    // 經典 Mod
    { prefix: "hammer_shot", mood: "calm", tag: "噩夢奇蹟", text: "重錘射擊的掉落率低到令人懷疑人生，與其刷到睡著，不如賺白金直接收還比較護肝！" },
    { prefix: "primed_chamber", mood: "warn", tag: "土豪傳家寶", text: "膛室 Prime！收藏價值遠大於日常實用度，確定錢包夠厚再來碰這張傳奇老古董喔。" },
    { prefix: "bite", mood: "praise", tag: "毛孩神卡", text: "咬碎是庫狛與庫娃輸出的核心卡，掉落機率極低，開出來或合成出來都值一筆好價錢！" },
    { prefix: "condition_overload", mood: "praise", tag: "近戰基石", text: "異況超量是近戰必備基石卡，新人需求超大，平常清倉庫掛單很順手。" },
    { prefix: "galvanized_", mood: "praise", tag: "鍍層必備", text: "鍍層系列是進軍鋼鐵之路的入場券，用生息精華換來賣一直都有穩定的剛性買盤！" },
    { prefix: "archon_", mood: "calm", tag: "執政官系列", text: "執政官系列要靠每週卡爾駐軍任務累積存貨，升滿 R10 出售常常能賺到不錯的內融核心工錢。" },
    { prefix: "primed_", mood: "warn", tag: "虛空商人限定", text: "Prime Mod 交易一張要收 100 萬現金交易稅！約好買賣去道場前記得先確認荷包現金夠不夠喔。" }
  ];

  function saveState() {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }

  function findNautilusThumb() {
    if (!window.WF_DATA || !Array.isArray(window.WF_DATA.items)) return "";
    const exact = window.WF_DATA.items.find(i => i.slug === "nautilus_prime_set");
    if (exact && exact.thumb) return exact.thumb;
    const any = window.WF_DATA.items.find(i => (i.slug || "").startsWith("nautilus_prime") && i.thumb);
    return any ? any.thumb : "";
  }

  function pickOne(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function findItemLore(slug) {
    for (const rule of ITEM_LORE_RULES) {
      if (slug.startsWith(rule.prefix)) return rule;
    }
    return null;
  }

  function buildLinesForPage() {
    const result = [];
    const path = (window.location.pathname || "").toLowerCase();
    const params = new URLSearchParams(window.location.search);

    if (!window.WF_DATA || !Array.isArray(window.WF_DATA.items)) {
      return [{ mood: "warn", tag: "核心斷線", text: "指揮官！data.js 失聯了，我的掃描器只看到一片虛空，快檢查一下檔案路徑！" }];
    }

    const items = window.WF_DATA.items;

    // ==================== 1. 商品詳情頁 ====================
    if (path.endsWith("item.html") || params.has("slug")) {
      const slug = params.get("slug") || "";
      const item = items.find(i => i.slug === slug);
      if (!item) {
        return [{ mood: "calm", tag: "雷達空白", text: "指揮官，星圖裡找不到這筆物品紀錄，是不是網址少貼了幾個字？" }];
      }

      const mode = params.get("rank") || (item.has_subtype ? "r0" : "max");
      const m48 = getMetric(item, "48h", mode);
      const m90 = getMetric(item, "90d", mode);
      const sanity = evaluatePriceSanity(item, mode, "48h");
      const trends = getItemTrends(item, mode);
      const cmp = getPrimeCompare(item, "48h");
      const pm = calcProfitMetrics(item, "48h", mode);

      // A. 專屬戰甲／物品角色台詞（沒命中就給動態品類專屬點評）
      const lore = findItemLore(slug);
      if (lore) {
        result.push({ mood: lore.mood, tag: lore.tag, text: lore.text });
      } else if (item.category === "warframe") {
        result.push({ mood: "praise", tag: "戰甲檔案", text: `正在掃描「${item.name}」！目前 48h 成交 ${m48.vol} 筆，${m48.vol >= 80 ? "人氣超火熱，買賣都不用等太久！" : "走勢平穩，可以慢慢掛理想價收。"}` });
      } else if (item.category === "weapon") {
        result.push({ mood: "calm", tag: "軍械庫掃描", text: `「${item.name}」目前均價 ${m48.avg}p！收之前別忘了瞄一眼下方部件列，看看有沒有分開收更便宜的撿漏空間。` });
      } else if (item.category === "prime_part" && cmp) {
        const isMostExp = cmp.parts.every(p => (getMetric(p, "48h", "max").avg * (p.qty_in_set || 1)) <= (m48.avg * (item.qty_in_set || 1)));
        if (isMostExp && m48.avg >= 20) {
          result.push({ mood: "praise", tag: "套組最貴金件", text: `抓到了！「${item.name}」就是這整套裡最值錢的核心卡點（${m48.avg}p），開核桃出這塊直接血賺！` });
        } else if (m48.avg > 0 && m48.avg <= 8) {
          result.push({ mood: "calm", tag: "親民散件", text: `「${item.name}」只要 ${m48.avg}p，屬於這套裡最好湊的親民零件，拿去湊整套或換杜卡德都無痛。` });
        }
      } else if (item.category === "relic") {
        const eraName = ERA_LABELS[item.relic_era] || "特殊";
        result.push({
          mood: m48.avg >= 15 ? "praise" : "calm",
          tag: `${eraName}核桃鑑定`,
          text: m48.avg >= 15
            ? `這顆${eraName}遺物單顆就值 ${m48.avg}p！大概率是已入庫的稀有老核桃，組滿 4 光輝車再開才不會浪費！`
            : `這顆${eraName}遺物目前親民價 ${m48.avg}p，拿來配野團刷虛空光體或湊垃圾件換杜卡德很輕鬆。`
        });
      } else if (item.category === "arcane") {
        result.push({ mood: "calm", tag: "賦能掃描", text: `「${item.name}」最高 R${item.max_rank}，目前 48h 均價 ${m48.avg}p，點「價差與明細」可以馬上對照 0 等跟滿等哪邊划算。` });
      } else if (item.category === "mod" && slug.includes("riven")) {
        result.push({ mood: "praise", tag: "未開裂罅", text: "未開裂罅就是始源星系的刮刮樂！賭贏開出神武直接翻十倍，不想看臉的話直接賣未開最穩賺。" });
      }

      // B. 防洗錢／異常警示
      if (sanity.suspect) {
        result.push({ mood: "warn", tag: "防雷警報", text: `嗶嗶！偵測到可疑報價：${sanity.reason}。這味道聞起來像 Corpus 的洗錢陷阱，拜託切去 90 天圖表冷靜一下！` });
      }

      // C. 賺錢 CP 值評價
      if (pm.tier === "s") {
        result.push({ mood: "praise", tag: "暴利首選", text: `賺錢 CP 值高達 ${pm.score}（${pm.label}）！單價漂亮又天天爆賣（日均 ${pm.dailyVol} 筆），根本是始源星系的印鈔機！` });
      } else if (pm.tier === "a") {
        result.push({ mood: "praise", tag: "穩健跑商", text: `CP 值 ${pm.score}（${pm.label}），價量平衡超穩健，掛上 WFM 睡一覺起來通常就成交了。` });
      } else if (pm.tier === "fast") {
        result.push({ mood: "calm", tag: "跑量神器", text: `雖然單件只要 ${m48.avg}p，但日均成交高達 ${pm.dailyVol} 筆！薄利多銷流的最愛，完全不怕砸在手裡。` });
      } else if (pm.tier === "slow") {
        result.push({ mood: "warn", tag: "考驗耐心", text: `單價雖然看起來很香，但日均不到 3 筆成交，掛上去可能會等到下次 Baro 來才有人密你喔。` });
      } else if (pm.tier === "low") {
        result.push({ mood: "warn", tag: "冷門吐槽", text: `這件的價量雙雙躺平……如果只是自己收藏或配裝直接收就好，想靠它發財建議換個目標吧！` });
      }

      // D. 48h vs 90d 價位偏高/偏低分析
      if (m48.avg > 0 && m90.avg > 0) {
        const pct = ((m48.avg - m90.avg) / m90.avg) * 100;
        if (pct <= -12) {
          result.push({ mood: "praise", tag: "抄底良機", text: `好消息！現在 48h 均價比 90 天均價便宜了 ${Math.abs(pct).toFixed(1)}%，像打折清倉一樣，要收的話現在很甜！` });
        } else if (pct >= 18) {
          result.push({ mood: "warn", tag: "溢價吐槽", text: `現在比 90 天均價硬生生貴了 ${pct.toFixed(1)}%！衝進去買根本是在幫莊家抬轎，不急的話忍個幾天吧。` });
        } else if (pct >= 6) {
          result.push({ mood: "calm", tag: "略高於均線", text: `目前比 90 天均價小漲 ${pct.toFixed(1)}%，賣方正開心，想買的話可以試著掛低一點慢慢收。` });
        } else {
          result.push({ mood: "calm", tag: "價格公道", text: `現價 ${m48.avg}p 跟 90 天長期均價 ${m90.avg}p 幾乎貼齊，沒被炒作，買賣雙方都不吃虧。` });
        }
      }

      // E. Prime 整套 vs 散件分析
      if (cmp && cmp.hasCompletePrice) {
        if (cmp.diff >= 10) {
          result.push({ mood: "praise", tag: "省錢精算", text: `精算完畢！這套分開收散件可以現省 ${cmp.diff} 白金，下方直接幫你列好所有部件，點一下就能傳送！` });
        } else if (cmp.diff > 0) {
          result.push({ mood: "calm", tag: "微幅價差", text: `分開收散件能省 ${cmp.diff}p，如果懶得密好幾個人交易，直接買整套省時間也很合理。` });
        } else if (cmp.diff < 0) {
          result.push({ mood: "praise", tag: "整套更划算", text: `竟然是買整套比散件便宜 ${Math.abs(cmp.diff)}p！別自己慢慢湊零件了，直接拉整套最省事。` });
        }
      }

      // F. Mod 升滿 / 遺物精煉 / 杜卡德
      if (item.category === "mod" && item.has_rank) {
        const sp = getModSpread(item, "48h");
        if (sp && sp.complete) {
          if (sp.diff >= 80) {
            result.push({ mood: "praise", tag: "內融核心變現", text: `0 等升到滿等價差高達 +${sp.diff}p！倉庫內融核心多到發霉的話，升滿來賣超級賺！` });
          } else if (sp.diff <= 10) {
            result.push({ mood: "warn", tag: "升滿不划算", text: `0 等跟滿等才差 ${sp.diff}p……自己花核心跟現金升反而虧本，要自用直接拉滿等的就對了！` });
          }
        }
      }

      if (item.has_subtype) {
        const sp = getRelicSpread(item, "48h");
        if (sp && sp.complete && sp.diff > 0) {
          result.push({ mood: "calm", tag: "虛空光體換算", text: `精煉成光輝可以多賣 +${sp.diff}p，平均 100 虛空光體換 ${sp.diff} 白金，指揮官算算看划不划算。` });
        }
      }

      if (item.ducats > 0) {
        const ratio = getDucatsRatio(item, "48h");
        if (ratio >= 12) {
          result.push({ mood: "praise", tag: "頂級虛空飼料", text: `每 1 白金可換 ${ratio} 杜卡德（價值 ${item.ducats} 杜）！Baro 看到這價格都要流口水，看到便宜直接掃！` });
        } else if (ratio > 0 && ratio < 8) {
          result.push({ mood: "warn", tag: "別融杜卡德", text: `才 ${ratio} 杜/p！拿這件去換杜卡德簡直暴殄天物，直接賣白金再買垃圾零件換能賺更多！` });
        }
      }

      // G. 近 1 週趨勢與收藏提示
      if (trends.w1.state === "up") {
        result.push({ mood: "calm", tag: "7日漲勢", text: `近 1 週悄悄漲了 +${trends.w1.pct.toFixed(1)}%，買氣升溫中，手上有存貨的話可以掛高一點試水溫。` });
      } else if (trends.w1.state === "down") {
        result.push({ mood: "calm", tag: "7日回檔", text: `近 1 週跌了 ${trends.w1.pct.toFixed(1)}%，市場正在冷靜降溫，對買家來說算是好兆頭。` });
      }

      if (isSaved(item.slug)) {
        result.push({ mood: "praise", tag: "星號追蹤", text: `「${item.name}」已經收在你的收藏清單裡囉，指揮官眼光真專一，隨時回來盯盤超方便！` });
      }

      if (result.length < 2) {
        result.push({ mood: "calm", tag: "快捷小撇步", text: "直接點標題的中文或英文名稱就能一鍵複製，貼去遊戲聊天室或 WFM 超順手喔！" });
      }
      return result;
    }

    // ==================== 2. 各分類排行榜頁 ====================
    if (path.endsWith("ranking.html")) {
      const cat = params.get("cat") || "all";

      const catScripts = {
        profit: [
          { mood: "praise", tag: "全站印鈔雷達", text: "全站品項（Prime 散件、套組、賦能、Mod）都納入 CP 值評比囉！排在前面的就是又肥又好脫手的狠角色！" },
          { mood: "calm", tag: "跑商心法", text: "不想等太久就挑「🔥 極推搶手」或「⚡ 薄利快銷」；「⏳ 高價慢賣」雖然賺很多，但考驗你的掛單耐性喔。" },
          { mood: "praise", tag: "自由分類", text: "想專攻開核桃賺 Prime 散件，還是刷賦能？用上方「分類篩選」切過去就能專心看那一區！" },
          { mood: "warn", tag: "溫馨提醒", text: "切到賦能或 Mod 時把「價格等級基準」換成 0 級，能看出哪些不升級直接散賣最省事！" }
        ],
        ducats: [
          { mood: "praise", tag: "虛空商人掃貨", text: "Baro Ki'Teer 隨時準備掏空你的錢包！這裡幫你算出每 1 白金能換多少杜卡德，超過 10 杜/p 都是頂級飼料！" },
          { mood: "calm", tag: "避雷教學", text: "掃貨前記得把「最低成交量」調成 ≥ 3 筆，不然排在最上面的可能是根本沒人賣的幽靈低價件喔。" },
          { mood: "warn", tag: "Baro 吐槽", text: "每次虛空商人來之前兩天，高 CP 垃圾零件都會偷偷漲價，聰明的指揮官都是平常就先屯好！" }
        ],
        watchlist: (() => {
          const savedCount = Object.keys(watchlist).length;
          if (savedCount === 0) {
            return [
              { mood: "calm", tag: "空空如也", text: "你的收藏清單還空著呢！去各個分類按下「☆」就能把心儀的物品收進來集中盯盤。" },
              { mood: "praise", tag: "快速上手", text: "點進任何商品頁也可以按「☆ 加入收藏」，下次打開瀏覽器清單還會乖乖留著喔。" }
            ];
          }
          return [
            { mood: "praise", tag: "專屬盯盤", text: `目前幫你盯著 ${savedCount} 件寶貝！所有清單都存在你的瀏覽器裡，不用登入帳號也能隨時回來看。` },
            { mood: "calm", tag: "整理建議", text: "已經買到手或不想蹲的物品，再點一下黃色「★」就能立刻移出清單，保持版面乾淨！" }
          ];
        })(),
        all: [
          { mood: "calm", tag: "全站總覽", text: "全站將近四千件商品都在這了！不知道刷什麼賺白金時，把排序切成「成交量：由高到低」就能看到大家都在搶什麼。" },
          { mood: "praise", tag: "防洗錢護盾", text: "我已經預設幫你開著「智慧防洗錢」，把那些 1 筆成交 2000p 的神秘高價怪東西通通擋在門外囉！" },
          { mood: "calm", tag: "快速篩選", text: "右上角的小搜尋框可以在這個分類裡即時過濾中英文名稱，找系列裝備超快。" }
        ],
        arcane: [
          { mood: "praise", tag: "賦能市場", text: "賦能是後期最香的白金來源！滿級要吃 21 顆（少數 10 顆），買 0 級自己合還是直接拉滿，點進去一眼就能算清楚。" },
          { mood: "warn", tag: "版本波動", text: "每次 DE 推出新活動（像是獸群之腹或深層科研），熱門賦能價格都會大跳水，買之前記得看 90 天曲線別被套牢！" },
          { mood: "calm", tag: "挑貨技巧", text: "可以用「賦能稀有度」單獨把傳說與稀有篩出來，高價肥肉幾乎都藏在那裡。" }
        ],
        warframe: [
          { mood: "praise", tag: "Prime 戰甲", text: "新出的 Prime 戰甲剛上市都貴得要命，過兩週價格就會像溜滑梯一樣掉下來；反之剛入庫的戰甲只會越放越香！" },
          { mood: "calm", tag: "整套 vs 散件", text: "注意中間那欄「散件 vs 整套比價」，點開「明細 ▾」直接看四個部件加起來省多少，完全不用自己按計算機！" },
          { mood: "warn", tag: "老玩家忠告", text: "收戰甲整套前記得檢查自己段位夠不夠，別像某位指揮官一樣收完才發現還差一段不能交易喔（笑）。" }
        ],
        weapon: [
          { mood: "praise", tag: "Prime 武器", text: "有些雙持武器要吃兩份槍管或機匣，別擔心，系統已經自動幫你乘以 ×2 算進散件總價裡了！" },
          { mood: "calm", tag: "比價排序", text: "把排序切換成「比價：分開收省最多」，有時可以挖出散件比整套便宜二三十白金的撿漏價！" },
          { mood: "warn", tag: "靈化炒作警告", text: "每當靈化之源輪替到某把神武，它的 Prime 版本就會突然暴漲，看 1 週趨勢就能馬上抓到苗頭。" }
        ],
        companion: [
          { mood: "praise", tag: "守護俱樂部", text: "Prime 同伴區是我最喜歡的分類！順帶一提，裡面最強、最會幫指揮官修銳捷號的就是我——鸚鵡螺 Prime！" },
          { mood: "calm", tag: "段位經驗寶庫", text: "一個守護 Prime 連同專屬武器能直接提供海量段位經驗，卡段位時來這邊撿便宜整套最划算！" },
          { mood: "praise", tag: "買套技巧", text: "同伴套組配件少，常常分開收散件會比直接拉整套便宜一點點，點開明細看一眼準沒錯。" }
        ],
        prime_part: [
          { mood: "calm", tag: "散件挖寶區", text: "缺哪個金部件就來這裡找！這裡也可以直接切換「杜卡德 CP 值」排序，順便檢查哪些散件其實值錢別亂融掉。" },
          { mood: "warn", tag: "金部件防呆", text: "開核桃開到重複金件先別急著丟虛空商人，查一下如果能賣 20p 以上，賣掉換白金再收垃圾件能換更多杜卡德！" },
          { mood: "praise", tag: "連帶查整套", text: "點開任何散件的「明細 ▾」，就能順便看到它整套的其他零件賣多少，整理倉庫超好用。" }
        ],
        mod: [
          { mood: "praise", tag: "Mod 交易所", text: "未開裂罅 Mod 已經默默收編在這裡了！把排序切到「成交量：由高到低」就能馬上看到它們有多搶手。" },
          { mood: "calm", tag: "升滿賺價差", text: "內融核心溢出嗎？把排序改成「價差：升滿賺最多」，立刻找出哪些 Prime Mod 升到 R10 賣最賺！" },
          { mood: "warn", tag: "現金稅提醒", text: "交易傳奇（Prime）Mod 一張要抽 100 萬現金交易稅！去道場前先確定口袋現金夠，別在交易機前尷尬取消喔。" }
        ],
        relic: [
          { mood: "praise", tag: "核桃批發市場", text: "遺物已經分好完整、優良、無瑕、光輝四階行情囉！點開「明細 ▾」就能一眼看穿精煉到底有沒有多賺。" },
          { mood: "calm", tag: "入庫遺物", text: "老入庫的後紀（Axi）核桃常常一顆就值好幾十白金，清倉庫前用「遺物紀元」篩一下說不定能挖出傳家寶！" },
          { mood: "warn", tag: "開核桃玄學", text: "四個人全塞光輝結果開出四個銅件……這就是始源星系的真實機率，有時候直接賣核桃還比較穩賺。" }
        ],
        weapon_other: [
          { mood: "calm", tag: "特殊武器區", text: "亡魂、破壞者、稜晶、集團武器都在這裡！像是斯特朗亡魂這類有靈化的老武器，價格常常比 Prime 還驚人。" },
          { mood: "warn", tag: "交易條件提醒", text: "非 Prime 的特殊武器必須是「0 等、沒裝馬鈴薯、沒極化」才能交易，買賣前雙方記得確認清楚喔！" },
          { mood: "praise", tag: "入侵任務外快", text: "平常打入侵任務存下來的武器零件湊成一套賣，累積起來也是一筆很可觀的零用錢。" }
        ],
        misc: [
          { mood: "warn", tag: "古董珍品區", text: "這裡藏著上古秘奧頭盔、道場場景跟一堆稀有收藏品！單價高但成交很慢，標準的「有緣人市場」。" },
          { mood: "calm", tag: "收藏家天堂", text: "如果看到標價上千白金的奇特物品，記得把防洗錢切去看看 90 天成交天數，確認是不是真的有市場行情。" },
          { mood: "praise", tag: "冷門撿漏", text: "有時候外觀場景或魚類、寶石在這裡也能查到行情，偶爾來逛逛能發現意想不到的冷知識。" }
        ]
      };

      if (cat === "ducats" && !items.some(i => i.ducats > 0)) {
        return [{ mood: "warn", tag: "尚待同步", text: "還沒偵測到杜卡德數值喔！去終端機跑一次 python fetch_data.py --meta（只要 3 秒）就能馬上解鎖！" }];
      }

      return catScripts[cat] || catScripts.all;
    }

    // ==================== 3. 首頁 ====================
    const valid = items.filter(it => {
      const m = getMetric(it, "48h", it.has_subtype ? "r0" : "max");
      return m.vol >= 10 && m.avg >= 10 && !evaluatePriceSanity(it, it.has_subtype ? "r0" : "max", "48h").suspect;
    });
    const topVol = [...valid].sort((a, b) =>
      getMetric(b, "48h", b.has_subtype ? "r0" : "max").vol - getMetric(a, "48h", a.has_subtype ? "r0" : "max").vol
    )[0];
    const topProfit = items
      .filter(it => !evaluatePriceSanity(it, it.has_subtype ? "r0" : "max", "48h").suspect)
      .sort((a, b) => calcProfitMetrics(b, "48h", b.has_subtype ? "r0" : "max").score - calcProfitMetrics(a, "48h", a.has_subtype ? "r0" : "max").score)[0];

    if (topVol) {
      const mv = getMetric(topVol, "48h", topVol.has_subtype ? "r0" : "max");
      result.push({ mood: "calm", tag: "今日人氣王", text: `指揮官歡迎回來！近 48h 交易最火爆的是「${topVol.name}」，狂賣了 ${mv.vol} 筆（均價 ${mv.avg}p）！` });
    }
    if (topProfit) {
      const pm = calcProfitMetrics(topProfit, "48h", topProfit.has_subtype ? "r0" : "max");
      result.push({ mood: "praise", tag: "賺錢快報", text: `偷偷跟你說：現在全站賺錢 CP 榜第一名是「${topProfit.name}」（CP ${pm.score}），不知道刷什麼可以去 💰 賺錢 CP 榜瞧瞧！` });
    }
    result.push({ mood: "calm", tag: "固定哨站", text: "我會穩穩守在這裡自動輪播情報，滑鼠移上來會暫停讓你慢慢看，點我頭像可隨時展開或收合。" });
    result.push({ mood: "praise", tag: "鸚鵡螺 Prime", text: pickOne([
      "軌道飛行器系統一切正常，今日的白金運勢看起來非常旺盛！",
      "隨時點進任何戰甲或賦能頁面，我都會幫你把價格和八卦分析一遍喔。"
    ]) });
    return result;
  }

  function applyLine(triggerPulse, withFade) {
    if (!lines.length || !textEl || !tagEl || !rootEl) return;
    const idx = lineIdx % lines.length;
    const cur = lines[idx];
    tagEl.textContent = cur.tag;
    textEl.textContent = cur.text;
    if (countEl) {
      countEl.textContent = lines.length > 1 ? `${idx + 1} / ${lines.length}` : "";
    }

    if (withFade) {
      textEl.classList.remove("naut-text-swap");
      void textEl.offsetWidth;
      textEl.classList.add("naut-text-swap");
    }

    rootEl.classList.remove("mood-calm", "mood-praise", "mood-warn");
    rootEl.classList.add(`mood-${cur.mood || "calm"}`);

    if (triggerPulse && cur.mood === "warn") {
      rootEl.classList.remove("naut-glitch");
      void rootEl.offsetWidth;
      rootEl.classList.add("naut-glitch");
    }
  }

  function stopAutoRotate() {
    if (rotateTimer) {
      clearInterval(rotateTimer);
      rotateTimer = null;
    }
  }

  function startAutoRotate() {
    stopAutoRotate();
    if (!state.open || lines.length <= 1) return;
    rotateTimer = setInterval(() => {
      if (!state.open || isHovering || lines.length <= 1) return;
      lineIdx = (lineIdx + 1) % lines.length;
      applyLine(false, true);
    }, AUTO_ROTATE_MS);
  }

  function mountNautilus() {
    if (document.getElementById("nautilusWidget")) return;
    const thumb = findNautilusThumb();

    rootEl = document.createElement("div");
    rootEl.id = "nautilusWidget";
    rootEl.className = "naut-widget mood-calm";

    const fallbackSvg = `<svg viewBox="0 0 40 40" class="naut-fallback"><polygon points="20,4 35,20 20,36 5,20" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="20" cy="20" r="5" fill="currentColor"/></svg>`;
    const imgHtml = thumb
      ? `<img class="naut-avatar" src="${thumb}" alt="Nautilus Prime" draggable="false" />`
      : fallbackSvg;

    rootEl.innerHTML = `
      <div class="naut-bubble ${state.open ? "" : "hidden"}" id="nautBubble">
        <div class="naut-bubble-head">
          <span class="naut-title">鸚鵡螺 Prime</span>
          <span class="naut-tag" id="nautTag">掃描中</span>
        </div>
        <div class="naut-text" id="nautText"></div>
        <div class="naut-bubble-foot">
          <span class="naut-count" id="nautCount"></span>
          <div class="naut-foot-btns">
            <button class="naut-mini-btn" id="nautNextBtn">換一句 ↻</button>
            <button class="naut-mini-btn" id="nautHideBtn">收合</button>
          </div>
        </div>
      </div>
      <button class="naut-orb" id="nautOrb" title="點按展開／收合鸚鵡螺 Prime">
        <span class="naut-ring"></span>
        ${imgHtml}
      </button>
    `;

    document.body.appendChild(rootEl);

    orbEl = document.getElementById("nautOrb");
    bubbleEl = document.getElementById("nautBubble");
    textEl = document.getElementById("nautText");
    tagEl = document.getElementById("nautTag");
    countEl = document.getElementById("nautCount");

    const avatarImg = orbEl.querySelector(".naut-avatar");
    if (avatarImg) {
      avatarImg.addEventListener("error", () => {
        avatarImg.outerHTML = fallbackSvg;
      });
    }

    rootEl.addEventListener("mouseenter", () => { isHovering = true; });
    rootEl.addEventListener("mouseleave", () => { isHovering = false; });

    orbEl.addEventListener("click", () => {
      state.open = !state.open;
      bubbleEl.classList.toggle("hidden", !state.open);
      saveState();
      if (state.open) startAutoRotate();
      else stopAutoRotate();
    });

    document.getElementById("nautNextBtn").addEventListener("click", () => {
      lineIdx = (lineIdx + 1) % Math.max(1, lines.length);
      applyLine(true, true);
      startAutoRotate();
    });

    document.getElementById("nautHideBtn").addEventListener("click", () => {
      state.open = false;
      bubbleEl.classList.add("hidden");
      saveState();
      stopAutoRotate();
    });

    lines = buildLinesForPage();
    lineIdx = 0;
    applyLine(true, false);
    startAutoRotate();
  }

  window.refreshNautilus = function () {
    lines = buildLinesForPage();
    lineIdx = 0;
    applyLine(true, true);
    startAutoRotate();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountNautilus);
  } else {
    mountNautilus();
  }
})();
