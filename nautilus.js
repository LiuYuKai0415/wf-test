(function () {
  const STATE_KEY = "wf_nautilus_state_v5";
  const AUTO_ROTATE_MS = 8500;
  const WIDE_BREAKPOINT = 1660;

  let state = { side: "right", wideOpen: true };
  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
    if (saved && typeof saved === "object") {
      if (saved.side === "left" || saved.side === "right") state.side = saved.side;
      if (typeof saved.wideOpen === "boolean") state.wideOpen = saved.wideOpen;
    }
  } catch {}

  let isOpen = window.innerWidth >= WIDE_BREAKPOINT ? state.wideOpen : false;
  let wasWide = window.innerWidth >= WIDE_BREAKPOINT;
  let lines = [];
  let lineIdx = 0;
  let rotateTimer = null;
  let isHovering = false;
  let rootEl, orbEl, bubbleEl, textEl, tagEl, countEl, swapBtnEl;

  // ==================== 1. 全戰甲專屬評語庫（涵蓋全部 60+ 隻戰甲） ====================
  const WARFRAME_LORE = {
    ash: { mood: "calm", tag: "暗影忍者", text: "Ash 隱身加上劍刃風暴的真傷處決，打高甲單體依舊俐落帥氣，低調暗殺系玩家的最愛。" },
    atlas: { mood: "praise", tag: "一拳碎石", text: "Atlas 一記土石坍方下去滿畫面數字炸開！配好近戰疊擊，真的是字面意義的一拳超人。" },
    banshee: { mood: "calm", tag: "弱點增幅", text: "Banshee 的聲納能把傷害疊出天文數字，雖然身板比較脆，但在老手手裡就是核彈製造機。" },
    baruuk: { mood: "praise", tag: "物理超渡", text: "Baruuk 平常講究和平，怒氣條一掉直接拳風隔牆轟爆全場，減傷與爆發雙滿分的反差神甲！" },
    caliban: { mood: "praise", tag: "靈煞指揮", text: "Caliban 重製後召喚小弟、大招全圖扒甲又回盾，強度與排場直接大翻身！" },
    chroma: { mood: "calm", tag: "利潤老兵", text: "Chroma 的怨怒護甲配刷利潤收割者雙倍現金，始源星系現金不夠花時還是得請他出馬！" },
    citrine: { mood: "praise", tag: "水晶輔助", text: "Citrine 全圖發球、幫隊友掛滿異常又給超高減傷，組隊看到她直接覺得穩了。" },
    cyte_09: { mood: "praise", tag: "透視神狙", text: "Cyte-09 穿牆透視一槍爆頭還能自己切元素彈藥，狙擊手感跟爆發力都爽度破表！" },
    dagath: { mood: "calm", tag: "冥馬奔騰", text: "Dagath 掛上厄運標記再放五匹冥馬踏過去，清直線敵人跟切菜一樣乾脆。" },
    dante: { mood: "praise", tag: "超宏書吏", text: "Dante 隨手翻翻書就給全隊刷出幾萬超宏防護，再補一發終章清屏，保命輸出兩不誤！" },
    ember: { mood: "calm", tag: "烈焰女王", text: "Ember 隕石從天而降，配火環減傷跟超宏集團卡，清圖手感跟顏值雙雙在線。" },
    equinox: { mood: "calm", tag: "晝夜雙面", text: "Equinox 畫夜切換玩法多變，配白晝核爆流或睡眠刷專精都很經典，就是一般版部件超難農，收 Prime 最省心！" },
    excalibur: { mood: "praise", tag: "始源招牌", text: "Excalibur 拔出顯赫刀劍斬出劍氣，不管版本怎麼改，永遠是 Tenno 心中最經典的起點。" },
    frost: { mood: "praise", tag: "冰霜霸主", text: "Frost 早就不是只會蓋球守點的冰塊囉！現在大招全扒甲、冰凍疊暴擊又能給全隊上超宏防護！" },
    gara: { mood: "calm", tag: "碎玻璃百萬", text: "Gara 只要把碎裂護盾層數疊起來，走過去用身體撞就能把鋼鐵怪撞到蒸發。" },
    garuda: { mood: "praise", tag: "血之女皇", text: "Garuda 內建無限回藍配無敵大招強制流血，技能循環行雲流水，鋼鐵之路越打越爽。" },
    gauss: { mood: "praise", tag: "貼牆音速", text: "Gauss 跑起來連我的掃描鏡頭都追不上！建議指揮官操作時小心門框，撞牆撞到暈車我可不負責喔。" },
    grendel: { mood: "calm", tag: "貪吃肉球", text: "Grendel 把敵人吞進肚子滾成巨球！而且他的滋養技能堪稱全遊戲最萬用的移植技能之一。" },
    gyre: { mood: "praise", tag: "行走電網", text: "Gyre 一開大招加上集團卡，走到哪裡閃電暴擊就劈到哪裡，清圖快感會上癮！" },
    harrow: { mood: "calm", tag: "爆頭牧師", text: "Harrow 上鏈條、敲香爐、全隊紅爆無限回藍！只要隊友別搶光你的怪，節奏感一流。" },
    hildryn: { mood: "praise", tag: "護盾女武神", text: "Hildryn 渾身都是護盾不用藍條，一邊扒光敵人護甲一邊在天上開砲轟炸超霸氣！" },
    hydroid: { mood: "praise", tag: "深海船長", text: "Hydroid 重製後腐蝕直接把護甲扒到歸零還能疊超高護甲跟武器腐蝕傷，海盜船長徹底翻身！" },
    inaros: { mood: "calm", tag: "沙暴血牛", text: "Inaros 重製後沙塵暴聚怪回血超安逸，幾千上萬血量站著不動讓怪打都不太會痛。" },
    ivara: { mood: "calm", tag: "隱身獵手", text: "Ivara 隱身散步過間諜、釣魚、抓保育動物全部零壓力，休閒玩家倉庫必備的秘密武器。" },
    jade: { mood: "praise", tag: "聖光天使", text: "Jade 浮在空中開砲轟炸還能同步強化隊友武器傷害與護盾，視覺特效華麗到不行。" },
    khora: { mood: "praise", tag: "刷資天后", text: "Khora 是農夫界永遠的神！收回來進鋼鐵生存開大籠子甩長鞭，很快就能連本帶利把白金賺回來！" },
    koumei: { mood: "calm", tag: "命運骰子", text: "Koumei 靠擲骰子跟抽 decree 越打越強，長局生存越玩越像在打雙衍王境，運氣爆發時超歡樂！" },
    kullervo: { mood: "praise", tag: "近戰核彈", text: "Kullervo 一刀瞬移下去滿畫面紅爆數字，還自帶傷害連結跟超宏防護！人氣超高，出價記得看最新 48h 行情。" },
    lavos: { mood: "calm", tag: "煉金艦長", text: "Lavos 不用能量條改吃技能冷卻，開銳捷號當艦長簡直完美！每次他上船我都覺得引擎特別順暢。" },
    limbo: { mood: "warn", tag: "裂隙紳士", text: "Limbo 單人做任務或挖礦開箱超舒服，但組隊放超大裂隙時記得看隊友臉色，不然聊天室可能會熱鬧起來喔。" },
    loki: { mood: "calm", tag: "老牌影帝", text: "Loki 靠著超長隱身、繳械跟交換傳送穩坐經典工具人寶座，跑間諜跟救援依舊輕鬆寫意。" },
    mag: { mood: "praise", tag: "磁力粉碎", text: "Mag 把敵人吸進磁化力場，隨便補一槍穿刺武器直接連環絞肉，越到後期越恐怖的起始三甲！" },
    mesa: { mood: "praise", tag: "西部神槍", text: "Mesa 開 4 技原地轉一圈，視線內的敵人瞬間蒸發！而且造型帥氣度也是始源星系前幾名。" },
    mirage: { mood: "praise", tag: "光影炸場", text: "Mirage 分身配日蝕增傷，不管玩武器爆發還是稜鏡球炸聖殿，傷害面板都誇張到不行。" },
    nekros: { mood: "praise", tag: "摸屍專家", text: "Nekros 開著褻瀆站在角落就能多摸一堆資源和 Mod，跟 Khora 組隊簡直是始源星系的印鈔機！" },
    nezha: { mood: "praise", tag: "風火輪", text: "Nezha 跑得快、火圈免傷又能插矛全場易傷，手感滑順到像在冰上飄移，新手老手都愛不釋手。" },
    nidus: { mood: "calm", tag: "感染之王", text: "Nidus 在長生存裡疊滿層數就幾乎不死，唯一煩惱是短任務還沒疊完層數，隊友已經站在撤離點了……" },
    nova: { mood: "praise", tag: "控場天花板", text: "Nova 現在能隨時點按切換加速跟減速！防禦加速刷怪、攔截減速控場，隊友看到你直接按讚。" },
    nyx: { mood: "praise", tag: "念力女王", text: "Nyx 重製後吸收護罩能開著走、念力箭還能扒光護甲偷屬性，站樁輸出安逸又硬派！" },
    oberon: { mood: "calm", tag: "聖騎奶爸", text: "Oberon 鋪草地免疫異常、幫隊友加護甲又回血，溫柔可靠的團隊守護者。" },
    octavia: { mood: "calm", tag: "掛機舞王", text: "Octavia 只要跟著節拍蹲下站起來，敵人就會聽音樂把自己打死……最強大但也最容易讓人打瞌睡的戰甲。" },
    oraxia: { mood: "praise", tag: "織網獵手", text: "Oraxia 靈活攀牆搭毒素與控制技能，進場節奏獨特，新戰甲剛熱起來時市場波動通常很有看頭！" },
    protea: { mood: "praise", tag: "砲台工匠", text: "Protea 既能無限產彈藥能量球，烈焰火砲輸出又爆炸高，根本是一人軍隊！" },
    qorvex: { mood: "calm", tag: "輻射反應爐", text: "Qorvex 豎起兩根水泥柱再一發胸口雷射連鎖引爆，滿滿輻射混亂加極高護甲，工業風硬派十足！" },
    revenant: { mood: "praise", tag: "無敵代名詞", text: "Revenant 開了催眠皮膚根本不會死！打高波數鋼鐵、執政官或深層科研不想操作時，帶他出門就對了。" },
    rhino: { mood: "calm", tag: "鋼鐵老大哥", text: "Rhino 的戰吼幾乎是全遊戲最泛用的獨立增傷，加上鋼化皮膚免控扛傷，簡單暴力又可靠！" },
    saryn: { mood: "praise", tag: "全圖毒王", text: "Saryn 一開孢子加上毒液劑量跟劇毒鞭笞，還沒看到怪在哪裡傷害就跳滿全圖！武器與技能雙強常勝軍。" },
    sevagoth: { mood: "praise", tag: "暗影收割", text: "Sevagoth 雙集團卡按一按全屏真傷核爆超舒壓！但要先幫指揮官祈禱：本體、暗影加爪子，你的 Forma 庫存撐得住嗎？" },
    styanax: { mood: "praise", tag: "斯巴達長矛", text: "Styanax 靠集團卡邊丟長矛邊刷滿全隊超宏防護，還自帶全隊回藍，進可攻退可守！" },
    temple: { mood: "praise", tag: "搖滾烈焰", text: "Temple 踩著節拍彈出火焰吉他音浪，帥氣跟火焰爆發直接拉滿，演出感十足！" },
    titania: { mood: "praise", tag: "音速妖精", text: "Titania 刷虛空捕獲裂縫 40 秒一場！農核桃效率天花板，買了絕對能幫你省下一大堆時間。" },
    trinity: { mood: "calm", tag: "能量泉源", text: "Trinity 重製後持續時間大幅拉長，瞬間回滿全隊血盾跟能量，組隊當最強後勤超安心。" },
    valkyr: { mood: "praise", tag: "狂暴女武神", text: "Valkyr 開起咆哮與利爪瘋狂撕裂，攻速快到眼花撩亂，純粹近戰爽感代表。" },
    vauban: { mood: "warn", tag: "材料黑洞", text: "Vauban 的黑洞聚怪配軌道打擊超好玩，但 Prime 版組裝要吃一堆奧席金屬跟永凍晶礦，收套前記得先看看倉庫材料夠不夠喔！" },
    volt: { mood: "praise", tag: "全能常青樹", text: "Volt 上可音速跑圖、中可炸聖殿、下可打夜靈三傻，從萌新用到老屁股都不會過氣的全能神甲！" },
    voruna: { mood: "praise", tag: "群狼獵殺", text: "Voruna 四頭狼靈切換自如，滿屏異常狀態擴散加上無限掉血球能量球，近戰爆發超兇狠。" },
    wisp: { mood: "praise", tag: "全隊摯愛", text: "Wisp 只要往地上插三朵花，全隊攻速、跑速、生命恢復直接拉滿！永遠不會退環境的萬金油女神。" },
    wukong: { mood: "calm", tag: "雲霧老友", text: "Wukong 一朵筋斗雲直接穿過所有雷射門，刷間諜、救援和快速通關最省心的好夥伴。" },
    xaku: { mood: "praise", tag: "自動拆箱", text: "Xaku 偷敵人的槍自己浮空瞄準開火，還能開大招全圖震碎箱子，刷集團獎章和稀有資源神速！" },
    yareli: { mood: "calm", tag: "滑板偶像", text: "Yareli 騎浪漪珊瑚（或裝忠誠集團卡）給副武器超高暴擊跟減傷，唯一考驗是指揮官室內轉彎的駕照有沒有過關喔！" },
    zephyr: { mood: "praise", tag: "龍捲風神", text: "Zephyr 只要跳在空中就白嫖超高暴率，子彈射龍捲風全場擴散傷害，低投資也能打出天文數字！" }
  };

  // ==================== 2. 全同伴／守護／曲翼專屬評語庫 ====================
  const COMPANION_LORE = {
    nautilus: { mood: "praise", tag: "本尊登場", text: "哎呀，這不是全始源星系最可靠、最帥氣的鸚鵡螺 Prime 嗎？買我絕對不虧，免費附贈吸怪與自動修船服務！" },
    verglas: { mood: "praise", tag: "我的專屬神槍", text: "這把是我的專屬冰凍雷射！裝滿 Mod 之後我清怪速度有時候比指揮官還快，低調一點別跟別人說。" },
    carrier: { mood: "calm", tag: "彈藥管家", text: "搬運者自帶彈藥轉換，配那些子彈用噴的武器（像是迅發電漿炮）簡直絕配！" },
    sweeper: { mood: "calm", tag: "貼臉霰彈", text: "掃除者近距離幫守護觸發多重與連繫 Mod 相當順手，便宜又好用。" },
    dethcube: { mood: "praise", tag: "產藍方塊", text: "死亡魔方裝上能量產生器，助攻幾隻怪就幫你吐一顆能量球，技能流戰甲的貼心小電池！" },
    helios: { mood: "calm", tag: "圖鑑掃描員", text: "赫利俄斯會幫你自動掃描沒開過的資料庫怪物，懶得手動拿掃描器時帶它出門最省事。" },
    deconstructor: { mood: "calm", tag: "守護近戰", text: "分離是少數能吃近戰 Mod 的守護武器，幫戰甲撐角鬥士套裝效果的經典配法。" },
    shade: { mood: "calm", tag: "隱身保鑣", text: "幽靈專精關鍵時刻幫你隱身保命，搭純技能輸出戰甲能一路隱身到底不破隱！" },
    wyrm: { mood: "praise", tag: "免控神器", text: "蛟龍裝上異常消除，定期幫你擋掉致命異常狀態，高壓場合常常悄悄救你一命。" },
    djinn: { mood: "calm", tag: "不死守護", text: "巨靈自帶自動復活機制，長局任務裡就算爆掉也會乖乖飛回來繼續打工。" },
    diriga: { mood: "praise", tag: "異常掛件神", text: "引靈在同伴改版後成了最強全自動上異常機器，配異況超量與歧管連繫強到不行！" },
    oxylus: { mood: "calm", tag: "釣魚採集王", text: "奧克緒羅斯幫你高亮魚群兼自動掃植物，出門當休閒採集農夫的最佳搭檔。" },
    kavasa: { mood: "calm", tag: "毛孩豪華項圈", text: "喀瓦薩 Prime 項圈是給自家庫狛戴的尊榮升級配件，愛狗人士必收！" },
    odonata: { mood: "calm", tag: "經典曲翼", text: "奧多納塔 Prime 是元老級曲翼，能量護盾增傷在開放世界與空戰都有不錯表現。" }
  };

  // ==================== 3. 武器家族評語庫（同基底如 cedo / cedo_prime 自動共用） ====================
  const WEAPON_LORE = {
    cedo: { mood: "praise", tag: "全自動上異常", text: "席多副射飛盤一丟彈滿全場異常狀態，主射直接吃內建異況超量倍率轟爆！不論原版或 Prime 都是頂級霰彈。" },
    glaive: { mood: "praise", tag: "投擲天花板", text: "戰刃丟出去引爆強制高額切割，多年來價格一直居高不下的傳奇近戰！" },
    acceltra: { mood: "praise", tag: "連發火箭", text: "迅發電漿炮射起來超爽快，記得配個彈藥轉換或帶搬運者，不然子彈噴得比白金還快。" },
    akarius: { mood: "praise", tag: "追蹤飛彈", text: "阿卡瑞斯雙持追蹤火箭一轟一大片，配 Gauss 邊跑邊裝填根本是移動軍火庫！" },
    epitaph: { mood: "praise", tag: "上狀態神副", text: "墓指不管拿來範圍冰凍掛異常還是蓄力爆頭都頂尖，副武器欄的萬年常客！" },
    fulmin: { mood: "calm", tag: "無限彈藥", text: "雷霆自帶充能無限彈藥，消音霰彈與自動步槍隨意切換，開荒推圖最安逸。" },
    burston: { mood: "praise", tag: "靈化神槍", text: "伯斯頓裝上靈化之源後直接化身超高射速火焰雷射機槍，造價親民卻擁有版本頂尖輸出！" },
    latron: { mood: "praise", tag: "彈跳扒甲", text: "拉特昂靈化後子彈四處彈跳還能直接剝光敵人護甲，別因為它便宜就小看它的統治力喔。" },
    strun: { mood: "praise", tag: "靈化霰彈王", text: "斯特朗搭上靈化直接起飛！不管 Prime 還是亡魂版本都是高暴擊爆炸霰彈怪獸。" },
    boar: { mood: "praise", tag: "自動鎖定雷射", text: "野豬靈化後變成會同時鎖定多隻怪的連鎖光束，清怪跟掛異常都超省心！" },
    braton: { mood: "calm", tag: "初心靈化", text: "布萊頓雖然零件便宜到常拿去換杜卡德，但插上靈化之源後可是能輕鬆平推鋼鐵之路的喔！" },
    soma: { mood: "calm", tag: "經典機槍", text: "月神超大彈匣配專屬集團卡和靈化，手感俐落又有濃濃老玩家情懷。" },
    boltor: { mood: "calm", tag: "釘牆名槍", text: "螺釘步槍把敵人釘在牆上的音效永遠經典，加上靈化後輸出也重回一線。" },
    torid: { mood: "praise", tag: "版本核彈", text: "托里德靈化不用爆頭就能充能，射出去連鎖光束直接清光整個房間，懶人輸出天花板。" },
    tigris: { mood: "calm", tag: "雙管暴力", text: "猛虎雙管齊發的純粹爆發力超帶感，曾經稱霸星圖的一代名槍。" },
    corinth: { mood: "praise", tag: "空爆霰彈", text: "科林斯空爆榴彈炸起來手感極佳，打擊音效是全遊戲數一數二爽快的霰彈槍！" },
    phantasma: { mood: "praise", tag: "融甲雷射", text: "幻離子一秒疊出幾十層異常，鋼鐵重甲怪在它面前照樣秒融！" },
    trumna: { mood: "praise", tag: "重型機砲", text: "創痍者擊殺五隻怪就能發射會四處彈跳的大核彈，手感厚重又暴力，Prime 版顏值更是帥炸！" },
    astilla: { mood: "calm", tag: "玻璃榴彈", text: "阿斯提拉射出碎裂玻璃彈片，小範圍爆炸加高異常，清怪相當滑順。" },
    rubico: { mood: "praise", tag: "三傻專武", text: "絕路狙擊槍一直都是打夜靈關節的經典首選，開鏡直接給超高暴擊傷害倍率。" },
    vectis: { mood: "calm", tag: "單發神狙", text: "守望者一發一裝填的俐落節奏，配膛室系或暴擊流手感無可取代。" },
    daikyu: { mood: "praise", tag: "重弓美學", text: "大久和弓單發傷害與異常倍率驚人，Prime 版一出人氣直接衝上天，弓箭控必收！" },
    paris: { mood: "calm", tag: "國民長弓", text: "帕里斯零件便宜常當杜卡德飼料，但裝上靈化後寬幅箭矢穿牆清圖一樣猛。" },
    cernos: { mood: "calm", tag: "多重散射弓", text: "西諾斯一箭射出多支箭矢，橫向散射清走廊怪相當舒爽。" },
    nikana: { mood: "praise", tag: "武士名刀", text: "侍刃顏值與切割傷害雙雙在線，拔刀架勢帥氣又流暢，近戰控倉庫必備。" },
    okina: { mood: "praise", tag: "靈化雙匕", text: "歐奇納裝上靈化後跑速飛快還能召喚浮空冰刃追打敵人，近戰人氣王之一！" },
    kronen: { mood: "praise", tag: "拐刃傳奇", text: "皇家拐刃靠著極致架勢倍率與切割觸發，長年穩坐頂級近戰名冊。" },
    gram: { mood: "calm", tag: "重劍劈斬", text: "格拉姆大劍揮起來沉穩暴力，高暴高異常，配滿攻速砍起來超痛快。" },
    guandao: { mood: "praise", tag: "長柄旋風", text: "關刀攻擊範圍超長又高暴擊，滑砍清圖的俐落手感讓人停不下來。" },
    orthos: { mood: "praise", tag: "國民長柄", text: "歐特魯斯便宜好收、攻擊範圍大又快，新手過渡到鋼鐵之路都能一路帶著打！" },
    reaper: { mood: "praise", tag: "重擊鐮刀", text: "收割者重擊必觸發高額切割，一刀下去讓高甲怪直接流血蒸發。" },
    venka: { mood: "praise", tag: "13x 連擊爪", text: "凱旋之爪獨享最高 13 倍連擊倍率！疊滿血衝跟傷口潰爛後傷害驚人。" },
    dual_zoren: { mood: "praise", tag: "飛天雙斧", text: "佐倫雙斧 Prime 帶回了老玩家懷念的滑行加速情懷，零件親民又好用！" },
    quassus: { mood: "praise", tag: "飛刀摺扇", text: "夸瑟重擊甩出一排強制切割飛刀，打單體跟爆破使傷害誇張到不行。" },
    venato: { mood: "calm", tag: "靈煞鐮刀", text: "威拿托是 Caliban 的專屬鐮刀，Prime 版外觀華麗、重擊手感滑順。" },
    vadarya: { mood: "praise", tag: "新銳狙擊", text: "瓦達雅 Prime 造型修長華麗，作為較新登場的 Prime 武器，市場交易量相當活躍！" },
    rauta: { mood: "praise", tag: "疊連擊神霰", text: "牢鏽每發彈丸命中都能直接幫近戰加連擊數！近戰爆發流（尤其是 Kullervo）的夢幻主武器！" },
    lex: { mood: "praise", tag: "掌心大砲", text: "雷克斯裝上靈化直接發射超大電漿斬波，零件不到十白金就能換到毀天滅地的副武器！" },
    pyrana: { mood: "praise", tag: "幻影雙霰", text: "食人魚連續擊殺會自動變出第二把能量副手瘋狂連射，爽度滿分！" },
    dual_toxocyst: { mood: "praise", tag: "爆頭狂潮", text: "毒囊雙槍靈化後爆頭會自動彈射連鎖，輸出高到像在開外掛一樣恐怖！" },
    kompressa: { mood: "praise", tag: "泡泡上異常", text: "壓縮水槍狂噴爆炸水泡瞬間疊滿異常，配次要賦能跟 Yareli 玩起來既可愛又致命！" },
    knell: { mood: "calm", tag: "爆頭無限子彈", text: "喪鐘只要爆頭就變無限彈匣自動連發，準度好的指揮官拿著它輸出無上限。" },
    pandero: { mood: "calm", tag: "西部左輪", text: "潘德羅右鍵一口氣傾瀉整彈匣，復古左輪手感俐落帥氣。" },
    magnus: { mood: "calm", tag: "靈巧手槍", text: "麥格農高暴擊配機會不耗彈藥被動，開火手感相當清脆。" },
    zylok: { mood: "calm", tag: "雙發手槍", text: "宰洛克搭上靈化蓄力爆炸彈，從冷門武器華麗變身實用副手。" },
    redeemer: { mood: "praise", tag: "槍刃爆破", text: "救贖者重擊一發霰彈爆破就能收掉高血量目標，槍刃派經典代表。" },
    stropha: { mood: "praise", tag: "衝擊波槍刃", text: "斯特羅法近距能量波自帶穿透，破除特殊機制跟打高甲目標一絕。" },
    vastilok: { mood: "praise", tag: "扒甲槍刃", text: "威斯提洛克一槍多發彈丸配碎裂衝擊，兩下就能把 Boss 護甲敲到歸零！" },
    gunsen: { mood: "calm", tag: "優雅鐵扇", text: "軍扇攻速飛快又優雅，切割異常疊得超快。" },
    tatsu: { mood: "calm", tag: "靈魂巨刃", text: "龍辰雙手侍刃修長霸氣，擊殺累積靈魂後滑砍放出追蹤彈超帥氣。" },
    galatine: { mood: "calm", tag: "經典巨劍", text: "迦倫提恩曾經是無數老玩家的近戰青春，大範圍橫掃依舊順手。" },
    fragor: { mood: "calm", tag: "初始連擊重錘", text: "重擊巨錘自帶高額初始連擊，直接玩一槌重擊流省去暖機時間。" },
    masseter: { mood: "calm", tag: "重型大刀", text: "咀嚼金棒重擊時免疫擊倒又有範圍傷害，跟 Grendel 一樣厚實暴力。" },
    nautilus: COMPANION_LORE.nautilus,
    verglas: COMPANION_LORE.verglas
  };

  // ==================== 4. 主流賦能專屬評語庫 ====================
  const ARCANE_LORE = {
    arcane_energize: { mood: "praise", tag: "萬年硬通貨", text: "充沛賦能登場！戰甲界的黃金硬通貨，價格只要稍微回檔就會被缺藍的指揮官們秒光。" },
    arcane_hot_shot: { mood: "praise", tag: "版本寵兒", text: "暴炎賦能熱度爆表！技能掛火直接疊出誇張武器暴率，滿級單價肥又天天爆賣，刷到直接起飛！" },
    arcane_aegis: { mood: "praise", tag: "護盾保險", text: "神盾賦能一觸發直接變相無敵十幾秒，護盾流戰甲保命神器，需求量一直都很穩！" },
    arcane_avenger: { mood: "praise", tag: "加算爆率", text: "復仇者賦能直接給你加算 +45% 暴擊率，連本來不暴擊的武器都能打出黃橘字，高玩最愛！" },
    arcane_fury: { mood: "praise", tag: "近戰增傷", text: "狂怒賦能配暴擊近戰幾乎常駐滿層增傷，市場成交穩定，非常好脫手。" },
    arcane_velocity: { mood: "praise", tag: "Mesa 專武", text: "迅速賦能根本是為 Mesa 和平使者量身打造的，手槍射速直接拉到飛起！" },
    arcane_grace: { mood: "calm", tag: "血牛續航", text: "優雅賦能讓血牛戰甲挨打時自動狂回血，老牌傳說賦能，收藏與站樁流都很愛。" },
    arcane_guardian: { mood: "calm", tag: "萬用加甲", text: "保衛者賦能挨打就給固定護甲，對低甲戰甲的生存提升相當有感。" },
    arcane_strike: { mood: "praise", tag: "近戰攻速", text: "速攻賦能直接補上大量近戰攻速，幫你省下一格武器攻速 Mod 空間！" },
    arcane_steadfast: { mood: "calm", tag: "省藍奇兵", text: "堅決賦能觸發後連放三次技能不耗能量，對愛狂甩大招的指揮官超級友善。" },
    arcane_reaper: { mood: "calm", tag: "近戰續航", text: "收割者賦能兼顧護甲與持續回血，近戰硬扛流的好夥伴。" },
    arcane_crepuscular: { mood: "praise", tag: "隱身紅爆", text: "暮光賦能讓隱身戰甲直接白嫖技能強度與最終暴擊傷害倍率，隱身流起飛核心！" },
    arcane_impetus: { mood: "praise", tag: "多彩異常", text: "動力賦能每用技能掛一種異常就疊強度與效率，多彩技能流戰甲的極品玩具！" },
    arcane_bellicose: { mood: "praise", tag: "血量轉強度", text: "好戰賦能依最大生命值直接換算高額技能強度，血牛法師流超香！" },
    arcane_camisado: { mood: "praise", tag: "召喚增幅", text: "奇襲賦能靠召喚物攻擊疊技能強度，召喚流戰甲（像 Nekros、Caliban）必配！" },
    arcane_ice_storm: { mood: "praise", tag: "冰凍紅利", text: "冰風暴賦能凍結敵人直接疊強度跟持續時間，配 Frost 或冰屬性技能爽到不行。" },
    arcane_battery: { mood: "praise", tag: "護甲轉藍條", text: "蓄能賦能把護甲直接轉成最大能量上限，高甲戰甲連川流不息都能省下來！" },
    arcane_universal_fallout: { mood: "praise", tag: "輻射產球", text: "全境輻射把輻射異常變成滿地萬用能量球，團隊續航新神卡！" },
    arcane_sculptor: { mood: "praise", tag: "熱門新秀", text: "雕塑賦能近期市場成交超火熱，單價與走勢波動大，掛單前記得先瞄一眼 48h 均價！" },
    molt_augmented: { mood: "praise", tag: "強度必備", text: "蛻化效能幾乎每隻吃強度的戰甲都會塞一顆，扎日曼聲望變現最穩的印鈔選擇！" },
    molt_efficiency: { mood: "praise", tag: "省格持續", text: "蛻化效率只要有護盾就送技能持續時間，輕鬆撐長技能秒數。" },
    molt_reconstruct: { mood: "calm", tag: "耗藍回血", text: "蛻化重塑放技能直接幫全隊補血，搭高耗藍戰甲完全不用怕殘血。" },
    melee_influence: { mood: "praise", tag: "近戰版本神", text: "近戰感電一電電全場，直接改寫整個近戰生態的神級賦能！自己一定要先留滿級再賣多餘的。" },
    melee_duplicate: { mood: "praise", tag: "黃爆翻倍", text: "近戰連打只從深層科研或每週網格掉，稀缺度高，價格一直維持在很香的水準！" },
    melee_exposure: { mood: "praise", tag: "免費腐蝕", text: "近戰曝露放技能就給超高額外腐蝕傷害，輕鬆幫近戰補上最強屬性。" },
    melee_crescendo: { mood: "praise", tag: "永久連擊", text: "近戰漸強靠處決把初始連擊永久疊到 12 倍，重擊流與 Ash 的夢幻神品！" },
    secondary_encumber: { mood: "praise", tag: "七彩副武", text: "次要阻礙讓高射速副武器瞬間掛滿全種類異常狀態，配合異況超量爆炸好用。" },
    secondary_fortifier: { mood: "praise", tag: "偷超宏神器", text: "次要強化打卓越者直接幫自己偷一層厚厚的超宏防護，脆皮戰甲救星！" },
    secondary_outburst: { mood: "praise", tag: "連擊爆副武", text: "次要爆發吃掉近戰連擊換海量副武雙暴，搭 Mesa 或核彈副武傷害直接破表！" },
    secondary_enervate: { mood: "praise", tag: "必爆副手", text: "次要削弱讓低暴擊高射速副武也能一路往上堆出紅爆，玩法超級有趣！" },
    primary_frostbite: { mood: "praise", tag: "冰凍雙增", text: "主要凍傷疊出高額多重與暴傷，配冰屬性主武器或靈化神槍超舒爽。" },
    primary_crux: { mood: "praise", tag: "彈藥效率", text: "主要核心命中弱點直接送超高異常率與彈藥效率，掃射不停手！" },
    cascadia_flare: { mood: "praise", tag: "火焰疊傷", text: "瀑流耀斑只要敵人著火就光速疊滿基傷，配火焰副武零暖機超好用。" },
    exodia_contagion: { mood: "praise", tag: "瘟疫傳奇", text: "神威觸染是季節限定活動品，每次活動結束隔幾個月就會慢慢回漲，囤貨黨的最愛！" },
    longbow_sharpshot: { mood: "calm", tag: "弓箭爆頭", text: "長弓銳箭給弓箭獨立超高倍率，就是雙衍王境刷起來挺考驗臉色。" },
    magus_elevate: { mood: "calm", tag: "指揮官補血", text: "魔導昇華切進出指揮官就能瞬間幫戰甲回血，便宜又實用的日常神物。" },
    magus_lockdown: { mood: "praise", tag: "定身神控", text: "魔導封鎖虛空彈射直接鎖死爆破使與一群怪，打中斷任務幾乎人手一顆！" }
  };

  // ==================== 5. 經典 Mod 與系列評語庫 ====================
  const MOD_LORE = {
    hammer_shot: { mood: "calm", tag: "噩夢奇蹟", text: "重錘射擊的掉落率低到令人懷疑人生，與其刷到睡著，不如賺白金直接收還比較護肝！" },
    primed_chamber: { mood: "warn", tag: "土豪傳家寶", text: "膛室 Prime！收藏價值遠大於日常實用度，確定錢包夠厚再來碰這張傳奇老古董喔。" },
    bite: { mood: "praise", tag: "毛孩神卡", text: "咬碎是庫狛與庫娃輸出的核心卡，掉落率極低，開出來或合成出來都值一筆好價錢！" },
    condition_overload: { mood: "praise", tag: "近戰基石", text: "異況超量是近戰必備基石卡，新人需求龐大，平常清倉庫掛單超好賣。" },
    blood_rush: { mood: "praise", tag: "紅爆引擎", text: "急進猛突讓近戰隨連擊數一路衝上紅爆，沒有它近戰配裝幾乎少了一半靈魂！" },
    weeping_wounds: { mood: "praise", tag: "異常引擎", text: "創口潰爛讓近戰隨連擊疊出誇張異常率，搭急進猛突就是鋼鐵近戰雙核心。" },
    adaptation: { mood: "praise", tag: "鋼鐵生存", text: "適應最高給 90% 傷害抗性，仲裁剛性需求卡，新手轉鋼鐵之路必買第一張！" },
    rolling_guard: { mood: "praise", tag: "翻滾無敵", text: "翻滾防護一翻滾就清異常加 3 秒無敵，高波數鋼鐵與盾閘流救命神卡。" },
    brief_respite: { mood: "praise", tag: "盾閘光環", text: "短暫喘息放技能立刻轉護盾，配合護盾保險玩法幾乎是高難度常客。" },
    catalyzing_shields: { mood: "praise", tag: "盾閘專精", text: "催化護盾壓低護盾上限換來固定無敵幀，極限生存流的核心拼圖。" },
    energy_nexus: { mood: "praise", tag: "被動回藍", text: "能量樞紐常駐每秒自動回藍，日常推圖省心到極點，人氣一直都很高！" },
    equilibrium: { mood: "praise", tag: "血藍轉換", text: "均衡點改版後滿血也能撿血球補藍，搭機械狗或產球戰甲直接實現能量自由！" },
    blind_rage: { mood: "praise", tag: "極致強度", text: "盲怒是龍門墮落卡裡的超級大熱門，堆技能強度的第一選擇，成交量長年霸榜！" },
    transient_fortitude: { mood: "praise", tag: "爆發強度", text: "瞬時堅毅犧牲一點持續換高額強度，龍門熱銷金卡之一。" },
    fleeting_expertise: { mood: "praise", tag: "極致效率", text: "彈指瞬技直接給 +60% 技能效率，常跟簡化搭配讓技能藍耗壓到最低。" },
    overextended: { mood: "praise", tag: "超大範圍", text: "過度延展把技能範圍撐到極致，刷圖與控場戰甲倉庫必備！" },
    narrow_minded: { mood: "praise", tag: "超長持續", text: "心智偏狹把技能持續時間直接拉滿，Buff 流戰甲最愛。" },
    primed_sure_footed: { mood: "praise", tag: "免倒神卡", text: "頂天立地 Prime 讓你再也不會被爆炸跟衝擊波絆倒，俗稱「大幅提升 DPS 的終極神卡」！" }
  };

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

  // 把戰甲／武器／部件 slug 剝除 prime、wraith、藍圖、部件字尾，歸回共同家族基底（例：cedo_prime_barrel -> cedo）
  function getEquipmentFamilyKey(slug) {
    let s = (slug || "").toLowerCase();
    if (s.includes("_prime")) {
      s = s.split("_prime")[0];
    }
    s = s.replace(/^(kuva|tenet|coda|prisma|dex|mk1|sancti|secura|rakta|synoid|telos|vaykor)_/, "");
    s = s.replace(/_(set|wraith|vandal|prisma|umbra|blueprint|chassis|neuroptics|systems|barrel|receiver|stock|blade|handle|hilt|guard|gauntlet|grip|string|upper_limb|lower_limb|link|head|disc|pouch|stars|ornament|carapace|cerebrum|buckle|band|harness|wings)$/, "");
    s = s.replace(/_(kubrow_collar|archwing)$/, "");
    return s;
  }

  // 根據物品繁中效果說明，幫所有沒在手寫清單內的 Mod／賦能動態產出專屬點評
  function analyzeEffectComment(item) {
    const desc = (item.description || "").trim();
    if (!desc) return null;

    if (/暴擊機率|暴擊傷害/.test(desc)) {
      return { mood: "praise", tag: "暴擊增幅", text: `「${item.name}」主打強化暴擊輸出，配高暴率武器能明顯放大黃橘紅字傷害，進階配裝很常出場！` };
    }
    if (/多重射擊/.test(desc)) {
      return { mood: "praise", tag: "多重火力", text: `「${item.name}」能堆疊多重射擊，等於同時放大子彈數與異常觸發，始源星系最強乘法屬性之一！` };
    }
    if (/技能強度/.test(desc)) {
      return { mood: "praise", tag: "技能強度", text: `「${item.name}」能直接拉高技能強度，對吃強度倍率或扒甲門檻的戰甲來說非常香。` };
    }
    if (/技能效率|能量恢復|能量/.test(desc)) {
      return { mood: "calm", tag: "能量續航", text: `「${item.name}」專精改善能量循環與續航，不想一直盯著地板找藍球時裝上它就對了！` };
    }
    if (/技能範圍/.test(desc)) {
      return { mood: "calm", tag: "範圍控場", text: `「${item.name}」主打擴大作用範圍，清圖或控場流派特別仰賴這類範圍卡。` };
    }
    if (/超宏防護|護盾|護甲|生命值/.test(desc)) {
      return { mood: "calm", tag: "生存防禦", text: `「${item.name}」提供實用的生存與防禦加成，打鋼鐵之路或高壓任務時能大幅提高容錯率。` };
    }
    if (/異常|火焰|病毒|腐蝕|切割|毒素|冰凍|電擊/.test(desc)) {
      return { mood: "praise", tag: "元素異常", text: `「${item.name}」專注強化元素與異常狀態，配異況超量或異常爆發流能打出很漂亮的連鎖效果！` };
    }
    if (/攻擊速度|射速|裝填速度|施放速度/.test(desc)) {
      return { mood: "calm", tag: "手感優化", text: `「${item.name}」直接提升操作手感與輸出節奏，裝上去之後連刷圖節奏都會跟著變爽快！` };
    }
    if (/衝刺速度|跑酷速度|移動速度/.test(desc)) {
      return { mood: "calm", tag: "疾風跑圖", text: `「${item.name}」主打機動與跑酷提速，趕捕獲、裂縫或開箱跑圖時裝上去超有感！` };
    }
    return null;
  }

  function findItemLore(item) {
    const slug = (item.slug || "").toLowerCase();
    const cat = item.category;

    // 1. 賦能精準比對
    if (cat === "arcane") {
      if (ARCANE_LORE[slug]) return ARCANE_LORE[slug];
      return analyzeEffectComment(item);
    }

    // 2. Mod 精準比對 -> 系列比對 -> 效果自動解讀
    if (cat === "mod") {
      if (MOD_LORE[slug]) return MOD_LORE[slug];
      if (slug.startsWith("galvanized_")) {
        return { mood: "praise", tag: "鍍層系列", text: `「${item.name}」是仲裁兌換的鍍層核心卡！幾乎是進軍鋼鐵之路的標準配備，市場需求常年穩健。` };
      }
      if (slug.startsWith("archon_")) {
        return { mood: "calm", tag: "執政官系列", text: `「${item.name}」出自卡爾駐軍每週商店，升滿 R10 賣出常能賺進不錯的內融核心工錢喔。` };
      }
      if (slug.startsWith("primed_")) {
        return { mood: "warn", tag: "虛空商人限定", text: `「${item.name}」是 Baro 限定的傳奇 Prime Mod！記得交易一張要收 100 萬現金稅，出門前先確認荷包喔。` };
      }
      if (slug.includes("riven")) {
        return { mood: "praise", tag: "未開裂罅", text: "未開裂罅就是始源星系的刮刮樂！賭贏開出神武直接翻十倍，不想看臉的話直接賣未開最穩賺。" };
      }
      const eff = analyzeEffectComment(item);
      if (eff) return eff;
      return { mood: "calm", tag: "Mod 檔案", text: `「${item.name}」屬於特色配裝 Mod，如果是集團強化或冷門金卡，成交雖不算最快但遇到剛需買家價格常很不錯。` };
    }

    // 3. 戰甲／武器／同伴／散件：剝除字尾比對共同基底家族
    const fam = getEquipmentFamilyKey(slug);
    if (WARFRAME_LORE[fam]) return WARFRAME_LORE[fam];
    if (COMPANION_LORE[fam]) return COMPANION_LORE[fam];
    if (WEAPON_LORE[fam]) return WEAPON_LORE[fam];

    // 檢查是否為某武器家族前綴（如 akstiletto / dual_kamas 等）
    for (const key of Object.keys(WEAPON_LORE)) {
      if (fam === key || fam.startsWith(key + "_")) return WEAPON_LORE[key];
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

      const mode = params.get("rank") || ((item.has_rank || item.has_subtype) ? "r0" : "max");
      const m48 = getMetric(item, "48h", mode);
      const m90 = getMetric(item, "90d", mode);
      const sanity = evaluatePriceSanity(item, mode, "48h");
      const trends = getItemTrends(item, mode);
      const cmp = getPrimeCompare(item, "48h");
      const pm = calcProfitMetrics(item, "48h", mode);

      // A. 專屬評語
      const lore = findItemLore(item);
      if (lore) {
        result.push({ mood: lore.mood, tag: lore.tag, text: lore.text });
      } else if (item.category === "relic") {
        const eraName = ERA_LABELS[item.relic_era] || "特殊";
        result.push({
          mood: m48.avg >= 15 ? "praise" : "calm",
          tag: `${eraName}核桃鑑定`,
          text: m48.avg >= 15
            ? `這顆${eraName}遺物單顆就值 ${m48.avg} 白金！大概率是已入庫的老核桃，組滿 4 光輝車再開才不會浪費！`
            : `這顆${eraName}遺物目前親民價 ${m48.avg} 白金，點「掉落與資訊」可以看到它能開出哪些金銀銅獎勵喔。`
        });
      } else if (item.category === "weapon_other") {
        result.push({ mood: "calm", tag: "特殊武器", text: `「${item.name}」屬於特殊可交易武器，買賣時必須保持 0 等、未裝催化劑且未極化才能放上交易機喔！` });
      } else if (item.category === "weapon") {
        result.push({ mood: "calm", tag: "Prime 軍械庫", text: `正在檢視「${item.name}」！目前 48h 均價 ${m48.avg} 白金，下方直接列出全部零件圖，點一下就能比對單價與遺物來源。` });
      } else if (item.category === "companion") {
        result.push({ mood: "praise", tag: "Prime 同伴", text: `「${item.name}」不只陪你作戰，連同專屬武器還能一次賺進超多段位經驗，卡段位時收一套超划算！` });
      }

      // Prime 散件追加「是否為最貴金件」點評
      if (item.category === "prime_part" && cmp) {
        const isMostExp = cmp.parts.every(p => (getMetric(p, "48h", "max").avg * (p.qty_in_set || 1)) <= (m48.avg * (item.qty_in_set || 1)));
        if (isMostExp && m48.avg >= 18) {
          result.push({ mood: "praise", tag: "套組最貴金件", text: `抓到了！「${item.name}」就是這整套裡最值錢的核心卡點（${m48.avg} 白金），點「掉落與資訊」可以直接看哪顆遺物開得到！` });
        } else if (m48.avg > 0 && m48.avg <= 6) {
          result.push({ mood: "calm", tag: "親民散件", text: `「${item.name}」只要 ${m48.avg} 白金，屬於這套裡最好湊的零件，拿來湊套或換杜卡德都無痛。` });
        }
      }

      // B. 異常價提醒
      if (sanity.suspect) {
        result.push({ mood: "warn", tag: "防雷警報", text: `嗶嗶！偵測到可疑報價：${sanity.reason}。味道聞起來像 Corpus 的洗錢陷阱，拜託切去 90 天圖表冷靜一下！` });
      }

      // C. 賺錢 CP 值評價
      if (pm.tier === "s") {
        result.push({ mood: "praise", tag: "暴利首選", text: `賺錢 CP 值高達 ${pm.score}（${pm.label}）！單價漂亮又天天爆賣（日均 ${pm.dailyVol} 筆），根本是始源星系的印鈔機！` });
      } else if (pm.tier === "a") {
        result.push({ mood: "praise", tag: "穩健跑商", text: `CP 值 ${pm.score}（${pm.label}），價量平衡超穩健，掛上去睡一覺起來通常就成交了。` });
      } else if (pm.tier === "fast") {
        result.push({ mood: "calm", tag: "跑量神器", text: `雖然單件只要 ${m48.avg} 白金，但日均成交高達 ${pm.dailyVol} 筆！薄利多銷流的最愛，完全不怕砸在手裡。` });
      } else if (pm.tier === "slow") {
        result.push({ mood: "warn", tag: "考驗耐心", text: `單價雖然看起來很香，但日均不到 3 筆成交，掛上去可能會等到下次 Baro 來才有人密你喔。` });
      }

      // D. 48h vs 90d 價位偏高/偏低分析
      if (m48.avg > 0 && m90.avg > 0) {
        const pct = ((m48.avg - m90.avg) / m90.avg) * 100;
        if (pct <= -12) {
          result.push({ mood: "praise", tag: "抄底良機", text: `好消息！現在 48h 均價比 90 天均價便宜了 ${Math.abs(pct).toFixed(1)}%，像打折清倉一樣，要收的話現在很甜！` });
        } else if (pct >= 18) {
          result.push({ mood: "warn", tag: "溢價吐槽", text: `現在比 90 天均價硬生生貴了 ${pct.toFixed(1)}%！衝進去買根本是在幫莊家抬轎，不急的話忍個幾天吧。` });
        } else {
          result.push({ mood: "calm", tag: "價格公道", text: `現價 ${m48.avg} 白金跟 90 天長期均價 ${m90.avg} 白金貼得很近，沒被炒作，買賣雙方都不吃虧。` });
        }
      }

      // E. Prime 整套 vs 散件分析
      if (cmp && cmp.hasCompletePrice) {
        if (cmp.diff >= 10) {
          result.push({ mood: "praise", tag: "省錢精算", text: `精算完畢！這套分開收散件可以現省 ${cmp.diff} 白金，下方直接幫你列好所有零件圖，點一下就能傳送！` });
        } else if (cmp.diff < 0) {
          result.push({ mood: "praise", tag: "整套更划算", text: `竟然是買整套比散件便宜 ${Math.abs(cmp.diff)} 白金！別自己慢慢湊零件了，直接拉整套最省事。` });
        }
      }

      // F. Mod 升滿 / 遺物精煉 / 杜卡德
      if (item.category === "mod" && item.has_rank) {
        const sp = getModSpread(item, "48h");
        if (sp && sp.complete) {
          if (sp.diff >= 80) {
            result.push({ mood: "praise", tag: "內融核心變現", text: `0 等升到滿等價差高達 +${sp.diff} 白金！倉庫內融核心多到發霉的話，升滿來賣超級賺！` });
          } else if (sp.diff <= 10) {
            result.push({ mood: "warn", tag: "升滿不划算", text: `0 等跟滿等才差 ${sp.diff} 白金……自己花核心跟現金升反而虧本，要自用直接拉滿等的就對了！` });
          }
        }
      }

      if (item.has_subtype) {
        const sp = getRelicSpread(item, "48h");
        if (sp && sp.complete && sp.diff > 0) {
          result.push({ mood: "calm", tag: "虛空光體換算", text: `精煉成光輝可以多賣 +${sp.diff} 白金，平均 100 虛空光體換 ${sp.diff} 白金，指揮官算算看划不划算。` });
        }
      }

      if (item.ducats > 0) {
        const ratio = getDucatsRatio(item, "48h");
        if (ratio >= 12) {
          result.push({ mood: "praise", tag: "頂級虛空飼料", text: `每 1 白金可換 ${ratio} 杜卡德（價值 ${item.ducats} 杜卡德）！Baro 看到這價格都要流口水，看到便宜直接掃！` });
        } else if (ratio > 0 && ratio < 8) {
          result.push({ mood: "warn", tag: "別融杜卡德", text: `每白金才換 ${ratio} 杜卡德！拿這件去換杜卡德簡直暴殄天物，直接賣白金再買垃圾零件換能賺更多！` });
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
        result.push({ mood: "calm", tag: "快捷小撇步", text: "直接點標題的中文或英文名稱就能一鍵複製，貼去遊戲聊天室或購買頁面超順手喔！" });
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
          { mood: "praise", tag: "自由分類", text: "想專攻開核桃賺 Prime 散件，還是刷賦能？用上方「分類篩選」切過去就能專心看那一區！" }
        ],
        ducats: [
          { mood: "praise", tag: "虛空商人掃貨", text: "Baro Ki'Teer 隨時準備掏空你的錢包！這裡幫你算出每 1 白金能換多少杜卡德，超過 10 杜卡德都是頂級飼料！" },
          { mood: "calm", tag: "掃貨小技巧", text: "掃貨時順手瞄一下右邊的 48h 成交量，挑成交筆數較高的零件會更好買到，不怕遇到沒人掛單的幽靈低價喔！" },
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
          { mood: "calm", tag: "全站熱銷榜", text: "現在預設依照「48h 成交量由高到低」排列，排在最上面的就是全始源星系大家正在瘋搶的熱門貨！" },
          { mood: "praise", tag: "異常價標記", text: "遇到可疑的超高洗錢價我會幫你標上紅色警告！如果想眼不見為淨，上方選單也能切去「智慧防洗錢」直接隱藏喔。" },
          { mood: "calm", tag: "不擋字模式", text: "如果我擋到你想看的欄位，點下面「⇄ 換邊」可以瞬間移去另一側，或按「收合」讓我縮成小圓球待命！" }
        ],
        arcane: [
          { mood: "praise", tag: "賦能市場", text: "現在預設顯示 0 級均價，想看升滿 R5 賣多少只要切換上方「價格等級基準」就能瞬間對照！" },
          { mood: "warn", tag: "版本波動", text: "每次 DE 推出新活動（像是獸群之腹或時光科研），熱門賦能價格都會大跳水，買之前記得看 90 天曲線別被套牢！" },
          { mood: "calm", tag: "挑貨技巧", text: "可以用「賦能稀有度」單獨把傳說與稀有篩出來，高價肥肉幾乎都藏在那裡。" }
        ],
        warframe: [
          { mood: "praise", tag: "Prime 戰甲", text: "每一隻 Prime 戰甲我都寫好專屬評語囉！點進去除了看走勢，還能在「掉落與資訊」一鍵跳轉對應遺物！" },
          { mood: "calm", tag: "整套 vs 散件", text: "注意中間那欄「散件 vs 整套比價」，點開「明細 ▾」直接看四個部件加起來省多少白金！" },
          { mood: "warn", tag: "老玩家忠告", text: "收戰甲整套前記得檢查自己段位夠不夠，別收完才發現還差一段不能交易喔（笑）。" }
        ],
        weapon: [
          { mood: "praise", tag: "Prime 武器", text: "有些雙持武器要吃兩份槍管或機匣，別擔心，系統已經自動幫你乘以 ×2 算進散件總價裡了！" },
          { mood: "calm", tag: "比價排序", text: "把排序切換成「比價：分開收省最多」，有時可以挖出散件比整套便宜二三十白金的撿漏價！" },
          { mood: "warn", tag: "靈化炒作警告", text: "每當靈化之源輪替到某把神武，它的 Prime 版本就會突然暴漲，看 1 週趨勢就能馬上抓到苗頭。" }
        ],
        companion: [
          { mood: "praise", tag: "守護俱樂部", text: "Prime 同伴區是我最喜歡的分類！順帶一提，裡面最強、最會幫指揮官修銳捷號的就是我——鸚鵡螺 Prime！" },
          { mood: "calm", tag: "段位經驗寶庫", text: "一個守護 Prime 連同專屬武器能直接提供海量段位經驗，卡段位時來這邊撿便宜整套最划算！" }
        ],
        prime_part: [
          { mood: "calm", tag: "散件挖寶區", text: "每個散件現在都換上專屬的藍圖／機體／槍管圖案了！點進任何一件就能直接看它從哪幾顆遺物開出來。" },
          { mood: "warn", tag: "金部件防呆", text: "開核桃開到重複金件先別急著丟虛空商人，查一下如果能賣 20 白金以上，賣掉換白金再收垃圾件能換更多杜卡德！" }
        ],
        mod: [
          { mood: "praise", tag: "Mod 交易所", text: "Mod 預設看 0 級均價，想把多餘的內融核心變現，把排序切成「價差：升滿賺最多」就能挖出最賺錢的 Prime Mod！" },
          { mood: "warn", tag: "現金稅提醒", text: "交易傳奇（Prime）Mod 一張要抽 100 萬現金交易稅！去道場前先確定口袋現金夠，別在交易機前尷尬取消喔。" }
        ],
        relic: [
          { mood: "praise", tag: "核桃批發市場", text: "點進任何遺物的「掉落與資訊」，可以直接看到繁中版金／銀／銅獎勵表，還能一鍵跳到該 Prime 部件頁！" },
          { mood: "calm", tag: "入庫遺物", text: "老入庫的後紀（Axi）核桃常常一顆就值好幾十白金，清倉庫前用「遺物紀元」篩一下說不定能挖出傳家寶！" }
        ],
        weapon_other: [
          { mood: "calm", tag: "特殊武器區", text: "亡魂、破壞者、稜晶、集團武器都在這裡！像是斯特朗亡魂這類有靈化的老武器，價格常常比 Prime 還驚人。" },
          { mood: "warn", tag: "交易條件提醒", text: "非 Prime 的特殊武器必須是「0 等、沒裝馬鈴薯、沒極化」才能交易，買賣前雙方記得確認清楚喔！" }
        ],
        misc: [
          { mood: "warn", tag: "古董珍品區", text: "這裡藏著上古秘奧頭盔、道場場景跟一堆稀有收藏品！單價高但成交很慢，標準的「有緣人市場」。" },
          { mood: "calm", tag: "收藏家天堂", text: "如果看到標價上千白金的奇特物品，記得點進去看 90 天成交天數，確認是不是真的有市場行情。" }
        ]
      };

      if (cat === "ducats" && !items.some(i => i.ducats > 0)) {
        return [{ mood: "warn", tag: "尚待同步", text: "還沒偵測到杜卡德數值喔！去終端機跑一次 python fetch_data.py --meta（只要 10 秒）就能馬上解鎖！" }];
      }

      return catScripts[cat] || catScripts.all;
    }

    // ==================== 3. 首頁 ====================
    const valid = items.filter(it => {
      const m = getMetric(it, "48h", (it.has_rank || it.has_subtype) ? "r0" : "max");
      return m.vol >= 10 && m.avg >= 10 && !evaluatePriceSanity(it, (it.has_rank || it.has_subtype) ? "r0" : "max", "48h").suspect;
    });
    const topVol = [...valid].sort((a, b) =>
      getMetric(b, "48h", (b.has_rank || b.has_subtype) ? "r0" : "max").vol - getMetric(a, "48h", (a.has_rank || a.has_subtype) ? "r0" : "max").vol
    )[0];
    const topProfit = items
      .filter(it => !evaluatePriceSanity(it, (it.has_rank || it.has_subtype) ? "r0" : "max", "48h").suspect)
      .sort((a, b) => calcProfitMetrics(b, "48h", (b.has_rank || b.has_subtype) ? "r0" : "max").score - calcProfitMetrics(a, "48h", (a.has_rank || a.has_subtype) ? "r0" : "max").score)[0];

    if (topVol) {
      const mv = getMetric(topVol, "48h", (topVol.has_rank || topVol.has_subtype) ? "r0" : "max");
      result.push({ mood: "calm", tag: "今日人氣王", text: `指揮官歡迎回來！近 48h 交易最火爆的是「${topVol.name}」，狂賣了 ${mv.vol} 筆（均價 ${mv.avg} 白金）！` });
    }
    if (topProfit) {
      const pm = calcProfitMetrics(topProfit, "48h", (topProfit.has_rank || topProfit.has_subtype) ? "r0" : "max");
      result.push({ mood: "praise", tag: "賺錢快報", text: `偷偷跟你說：現在全站賺錢 CP 榜第一名是「${topProfit.name}」（CP ${pm.score}），不知道刷什麼可以去 💰 賺錢 CP 榜瞧瞧！` });
    }
    result.push({ mood: "calm", tag: "防擋字守護", text: "我在小螢幕上會自動縮成迷你守護球絕不擋字；展開後按「⇄ 換邊」也能瞬間切到另一側，點氣泡外面或按 Esc 就能馬上收起！" });
    result.push({ mood: "praise", tag: "鸚鵡螺 Prime", text: pickOne([
      "軌道飛行器系統一切正常，今日的白金運勢看起來非常旺盛！",
      "每一隻戰甲、同伴跟熱門武器我都有準備專屬點評，快點進去考考我吧！"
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

  function applyOpenUi() {
    if (!bubbleEl || !rootEl) return;
    bubbleEl.classList.toggle("hidden", !isOpen);
    rootEl.classList.toggle("is-collapsed", !isOpen);
    rootEl.classList.toggle("side-left", state.side === "left");
    if (swapBtnEl) {
      swapBtnEl.title = state.side === "left" ? "移至右側" : "移至左側避開文字";
    }
  }

  function setOpen(nextOpen, persistWide) {
    isOpen = !!nextOpen;
    if (persistWide && window.innerWidth >= WIDE_BREAKPOINT) {
      state.wideOpen = isOpen;
      saveState();
    }
    applyOpenUi();
    if (isOpen) startAutoRotate();
    else stopAutoRotate();
  }

  function stopAutoRotate() {
    if (rotateTimer) {
      clearInterval(rotateTimer);
      rotateTimer = null;
    }
  }

  function startAutoRotate() {
    stopAutoRotate();
    if (!isOpen || lines.length <= 1) return;
    rotateTimer = setInterval(() => {
      if (!isOpen || isHovering || lines.length <= 1) return;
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
      <div class="naut-bubble ${isOpen ? "" : "hidden"}" id="nautBubble">
        <div class="naut-bubble-head">
          <span class="naut-title">鸚鵡螺 Prime</span>
          <span class="naut-tag" id="nautTag">掃描中</span>
        </div>
        <div class="naut-text" id="nautText"></div>
        <div class="naut-bubble-foot">
          <span class="naut-count" id="nautCount"></span>
          <div class="naut-foot-btns">
            <button class="naut-mini-btn" id="nautSwapBtn" title="切換左右停靠側">⇄ 換邊</button>
            <button class="naut-mini-btn" id="nautNextBtn">換一句 ↻</button>
            <button class="naut-mini-btn" id="nautHideBtn">收合</button>
          </div>
        </div>
      </div>
      <button class="naut-orb" id="nautOrb" title="點按展開／收合鸚鵡螺 Prime（小螢幕預設收合不擋字）">
        <span class="naut-ring"></span>
        ${imgHtml}
        <span class="naut-unread-dot" aria-hidden="true"></span>
      </button>
    `;

    document.body.appendChild(rootEl);

    orbEl = document.getElementById("nautOrb");
    bubbleEl = document.getElementById("nautBubble");
    textEl = document.getElementById("nautText");
    tagEl = document.getElementById("nautTag");
    countEl = document.getElementById("nautCount");
    swapBtnEl = document.getElementById("nautSwapBtn");

    const avatarImg = orbEl.querySelector(".naut-avatar");
    if (avatarImg) {
      avatarImg.addEventListener("error", () => {
        avatarImg.outerHTML = fallbackSvg;
      });
    }

    rootEl.addEventListener("mouseenter", () => { isHovering = true; });
    rootEl.addEventListener("mouseleave", () => { isHovering = false; });

    orbEl.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(!isOpen, true);
    });

    swapBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      state.side = state.side === "left" ? "right" : "left";
      saveState();
      applyOpenUi();
    });

    document.getElementById("nautNextBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      lineIdx = (lineIdx + 1) % Math.max(1, lines.length);
      applyLine(true, true);
      startAutoRotate();
    });

    document.getElementById("nautHideBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(false, true);
    });

    // 窄螢幕時，點擊氣泡外部或按 Esc 自動收合，絕不擋住表格操作
    document.addEventListener("click", (e) => {
      if (isOpen && window.innerWidth < WIDE_BREAKPOINT && !rootEl.contains(e.target)) {
        setOpen(false, false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isOpen && window.innerWidth < WIDE_BREAKPOINT) {
        setOpen(false, false);
      }
    });

    window.addEventListener("resize", () => {
      const nowWide = window.innerWidth >= WIDE_BREAKPOINT;
      if (wasWide && !nowWide && isOpen) {
        setOpen(false, false);
      } else if (!wasWide && nowWide && state.wideOpen && !isOpen) {
        setOpen(true, false);
      }
      wasWide = nowWide;
    });

    lines = buildLinesForPage();
    lineIdx = 0;
    applyLine(true, false);
    applyOpenUi();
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
