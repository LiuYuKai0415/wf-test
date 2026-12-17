import json
import lzma
import os
import re
import sys
import time
from datetime import datetime
import requests

# 指令模式：
#   python fetch_data.py           -> 預設 --smart（中高流動 >= 3 筆每日更新、低流動假日更新、自動補齊遺物精煉分層）
#   python fetch_data.py --meta    -> 約 10~15 秒！不重抓價格，立刻更新 DE 官方繁中描述、遺物金銀銅排序、Prime 零件圖與交易稅
#   python fetch_data.py --relics  -> 只更新所有遺物的 4 階精煉價格（完整/優良/無瑕/光輝，約 4 分鐘）
#   python fetch_data.py --all     -> 全站全部強制重抓
#   python fetch_data.py --resume  -> 只補未抓過的新物品
MODE = sys.argv[1] if len(sys.argv) > 1 else "--smart"

ACTIVE_VOL_THRESHOLD = 3
ACTIVE_VOL_HOURS = 18
LOW_VOL_HOURS = 168
WEEKEND_MIN_HOURS = 24
AUTOSAVE_EVERY = 50

WFM_ASSET_BASE = "https://warframe.market/static/assets/"
WFCD_IMG_BASE = "https://cdn.warframestat.us/img/"
DE_INDEX_URLS = [
    "https://origin.warframe.com/PublicExport/index_tc.txt.lzma",
    "https://content.warframe.com/PublicExport/index_tc.txt.lzma",
]
DE_MANIFEST_BASE = "https://content.warframe.com/PublicExport/Manifest/"
DESC_CACHE_FILE = ".desc_zh_cache.json"

# 依 Warframe.market API 規範使用專屬識別 User-Agent，不偽裝一般瀏覽器
HEADERS = {
    "Accept": "application/json",
    "Platform": "pc",
    "Language": "zh-hant",
    "User-Agent": "NautilusCodex/1.0 (+https://github.com/LiuYuKai0415/wf-test)",
}

RARITY_SET = {"common", "uncommon", "rare", "legendary"}
RELIC_ENTRY_RE = re.compile(r"^(.*?)\s+(Intact|Exceptional|Flawless|Radiant)$", re.IGNORECASE)
RELIC_DROP_RE = re.compile(r"^((?:Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+[A-Z0-9]+)\s+Relic(?:\s*\((Intact|Exceptional|Flawless|Radiant)\))?$", re.IGNORECASE)

ERA_ZH = {
    "lith": "古紀",
    "meso": "前紀",
    "neo": "中紀",
    "axi": "後紀",
    "requiem": "安魂",
    "vanguard": "先鋒",
}

ERA_ORDER = {"lith": 1, "meso": 2, "neo": 3, "axi": 4, "requiem": 5, "vanguard": 6}
REWARD_TIER_ORDER = {"gold": 1, "silver": 2, "bronze": 3, "": 9}

PART_ICON_SUFFIXES = [
    "neuroptics_blueprint",
    "chassis_blueprint",
    "systems_blueprint",
    "harness_blueprint",
    "wings_blueprint",
    "upper_limb",
    "lower_limb",
    "left_gauntlet",
    "right_gauntlet",
    "neuroptics",
    "chassis",
    "systems",
    "harness",
    "wings",
    "cerebrum",
    "carapace",
    "receiver",
    "barrel",
    "stock",
    "blade",
    "handle",
    "hilt",
    "guard",
    "gauntlet",
    "grip",
    "string",
    "link",
    "pouch",
    "stars",
    "head",
    "ornament",
    "disc",
    "buckle",
    "band",
    "chain",
    "boot",
    "motor",
    "rivet",
    "blueprint",
]

LOC_PHRASES = [
    ("Temporal Archimedea", "時光科研"),
    ("Deep Archimedea", "深層科研"),
    ("Elite Sanctuary Onslaught", "菁英聖殿突襲"),
    ("Sanctuary Onslaught", "聖殿突襲"),
    ("Sanctum Anatomica", "解剖聖所"),
    ("Kuva Fortress", "赤毒要塞"),
    ("Cambion Drift", "魔胎之境"),
    ("Orb Vallis", "奧布山谷"),
    ("Plains of Eidolon", "夜靈平野"),
    ("Zariman Ten Zero", "扎日曼號"),
    ("The Circuit", "無盡迴廊"),
    ("Steel Path", "鋼鐵之路"),
    ("Mobile Defense", "移動防禦"),
    ("Mirror Defense", "鏡像防禦"),
    ("Stage Defense", "舞台防禦"),
    ("Shrine Defense", "祭壇防禦"),
    ("Conjunction Survival", "聯結生存"),
    ("Infested Salvage", "資源回收"),
    ("Void Cascade", "虛空覆湧"),
    ("Void Flood", "虛空洪流"),
    ("Void Armageddon", "虛空決戰"),
    ("Legacyte Harvest", "遺屍收割"),
    ("Hell-Scrub", "淨化地獄"),
    ("Legendary Rewards", "傳說獎勵"),
    ("Gold Rewards", "黃金獎勵"),
    ("Silver Rewards", "白銀獎勵"),
    ("Bronze Rewards", "青銅獎勵"),
    ("Veil Proxima", "面紗比鄰星"),
    ("Pluto Proxima", "冥王星比鄰星"),
    ("Neptune Proxima", "海王星比鄰星"),
    ("Saturn Proxima", "土星比鄰星"),
    ("Venus Proxima", "金星比鄰星"),
    ("Earth Proxima", "地球比鄰星"),
    ("Dark Sector", "黑暗星區"),
    ("Nightmare Mode", "惡夢任務"),
    ("Nightmare", "惡夢任務"),
    ("Arbitrations", "仲裁"),
    ("Arbitration", "仲裁"),
    ("Netracells", "網格"),
    ("Netracell", "網格"),
    ("Höllvania", "霍爾瓦尼亞"),
    ("Hollvania", "霍爾瓦尼亞"),
    ("Duviri", "雙衍王境"),
    ("Zariman", "扎日曼"),
    ("Deimos", "火衛二"),
    ("Necralisk", "亡骸殿"),
    ("Fortuna", "福爾圖娜"),
    ("Cetus", "希圖斯"),
    ("Mercury", "水星"),
    ("Venus", "金星"),
    ("Earth", "地球"),
    ("Lua", "月球"),
    ("Mars", "火星"),
    ("Phobos", "火衛一"),
    ("Ceres", "穀神星"),
    ("Jupiter", "木星"),
    ("Europa", "歐羅巴"),
    ("Saturn", "土星"),
    ("Uranus", "天王星"),
    ("Neptune", "海王星"),
    ("Pluto", "冥王星"),
    ("Sedna", "賽德娜"),
    ("Eris", "鬩神星"),
    ("Void", "虛空"),
    ("Survival", "生存"),
    ("Defense", "防禦"),
    ("Interception", "攔截"),
    ("Disruption", "中斷"),
    ("Exterminate", "殲滅"),
    ("Capture", "捕獲"),
    ("Sabotage", "破壞"),
    ("Rescue", "救援"),
    ("Excavation", "挖掘"),
    ("Defection", "叛逃"),
    ("Spy", "間諜"),
    ("Alchemy", "煉金"),
    ("Ascension", "揚升"),
    ("Assassination", "刺殺"),
    ("Hijack", "劫持"),
    ("Skirmish", "前哨戰"),
    ("Volatile", "爆發"),
    ("Orphix", "奧菲斯"),
    ("Bounties", "賞金任務"),
    ("Bounty", "賞金"),
    ("Final", "最終"),
    ("Caches", "儲藏箱"),
    ("Cache", "儲藏箱"),
    ("Rewards", "獎勵"),
    ("Reward", "獎勵"),
    ("Eidolon Hydrolyst", "夜靈水力使"),
    ("Eidolon Gantulyst", "夜靈巨力使"),
    ("Eidolon Teralyst", "夜靈兆力使"),
    ("Profit-Taker", "利潤收割者"),
    ("Exploiter Orb", "剝削者圓蛛"),
    ("Acolyte", "追隨者"),
    ("Demolisher", "爆破使"),
    ("Thumper", "重擊者"),
    ("Ropalolyst", "羅帕洛爾"),
    ("Stalker", "追獵者"),
    ("Syndicate", "集團"),
    ("Relic Pack", "遺物組合包"),
    ("Baro Ki'Teer", "虛空商人"),
    ("Operational Supply", "行動補給"),
    ("Plague Star", "瘟疫之星"),
]

PART_SUFFIX_ZH = [
    ("Neuroptics Blueprint", "頭部神經光元 藍圖"),
    ("Chassis Blueprint", "機體 藍圖"),
    ("Systems Blueprint", "系統 藍圖"),
    ("Harness Blueprint", "外甲 藍圖"),
    ("Wings Blueprint", "機翼 藍圖"),
    ("Neuroptics", "頭部神經光元"),
    ("Chassis", "機體"),
    ("Systems", "系統"),
    ("Blueprint", "藍圖"),
    ("Receiver", "槍機"),
    ("Barrel", "槍管"),
    ("Stock", "槍托"),
    ("Link", "連接器"),
    ("Blade", "刀刃"),
    ("Handle", "握柄"),
    ("Hilt", "握柄"),
    ("Gauntlet", "拳套"),
    ("Guard", "護手"),
    ("Upper Limb", "上弓臂"),
    ("Lower Limb", "下弓臂"),
    ("Grip", "弓身"),
    ("String", "弓弦"),
    ("Pouch", "鏢袋"),
    ("Stars", "飛鏢"),
    ("Head", "錘頭"),
    ("Ornament", "飾物"),
    ("Disc", "圓盤"),
    ("Carapace", "外殼"),
    ("Cerebrum", "頭部"),
    ("Buckle", "項圈扣"),
    ("Band", "項圈帶"),
]

def norm_key(text):
    return re.sub(r"[^a-z0-9]+", "_", (text or "").lower().replace("&", "and")).strip("_")

def norm_zh_name(text):
    s = re.sub(r"<[^>]+>", "", str(text or ""))
    s = re.sub(r"\s+", "", s).lower()
    return s

def clean_wf_text(text):
    if not text:
        return ""
    s = str(text).replace("<LINE_SEPARATOR>", "\n")
    s = re.sub(r"<[^>]+>", "", s)
    s = s.replace("\\r\\n", "\n").replace("\\n", "\n")
    s = s.replace("\r\n", "\n").replace("\r", "\n")
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()

def is_mostly_english(text):
    if not text:
        return False
    zh_cnt = len(re.findall(r"[\u4e00-\u9fff]", text))
    en_cnt = len(re.findall(r"[A-Za-z]", text))
    return en_cnt >= 16 and zh_cnt < 3

def to_pct(val):
    if not isinstance(val, (int, float)) or val <= 0:
        return 0.0
    return val * 100.0 if val <= 1.0 else float(val)

def fmt_pct(pct):
    if not isinstance(pct, (int, float)) or pct <= 0:
        return ""
    return f"{pct:.2f}".rstrip("0").rstrip(".") + "%"

def classify_relic_reward_tier(intact_pct, rad_pct):
    if intact_pct > 0:
        if intact_pct <= 5.0:
            return "gold"
        if intact_pct <= 15.0:
            return "silver"
        return "bronze"
    if rad_pct > 0:
        if rad_pct <= 12.0:
            return "gold"
        if rad_pct <= 22.0:
            return "silver"
        return "bronze"
    return ""

def full_asset_url(path):
    if not path:
        return ""
    if path.startswith("http://") or path.startswith("https://"):
        return path
    return WFM_ASSET_BASE + path.lstrip("/")

def get_wfm_field(item, field):
    i18n = item.get("i18n") or {}
    zh = i18n.get("zh-hant") or {}
    en = i18n.get("en") or {}
    for src in (zh, en, item):
        val = src.get(field)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""

def detect_part_icon_key(slug):
    for suf in PART_ICON_SUFFIXES:
        if slug.endswith("_" + suf) or slug == suf:
            return suf
    return ""

def fmt_relic_name_zh(base_name, relic_slug, slug_to_zh):
    if relic_slug and relic_slug in slug_to_zh:
        return slug_to_zh[relic_slug]
    parts = (base_name or "").strip().split()
    if len(parts) >= 2:
        era_zh = ERA_ZH.get(parts[0].lower(), parts[0])
        return f"{era_zh} {parts[1]} 遺物"
    return base_name

def translate_location_zh(loc, slug_to_zh, all_relic_slugs):
    loc = clean_wf_text(loc)
    m = RELIC_DROP_RE.match(loc)
    if m:
        base_name = m.group(1).strip()
        cand_slug = norm_key(base_name) + "_relic"
        valid_slug = cand_slug if cand_slug in all_relic_slugs else ""
        return fmt_relic_name_zh(base_name, valid_slug, slug_to_zh), valid_slug

    s = loc
    s = re.sub(r"\bRotation\s+([A-C])\b", r"\1 輪", s, flags=re.IGNORECASE)
    s = re.sub(r"\bStage\s+(\d+)\b", r"第 \1 階段", s, flags=re.IGNORECASE)
    s = re.sub(r"\bTier\s+(\d+)\b", r"第 \1 階", s, flags=re.IGNORECASE)
    for en, zh in LOC_PHRASES:
        s = re.sub(re.escape(en), zh, s, flags=re.IGNORECASE)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s, ""

def translate_reward_item_zh(en_item_name, en_to_zh):
    raw = clean_wf_text(en_item_name)
    if not raw:
        return ""
    k = norm_key(raw)
    if k in en_to_zh:
        return en_to_zh[k]
    if k.endswith("_blueprint") and k[:-len("_blueprint")] in en_to_zh:
        return en_to_zh[k[:-len("_blueprint")]]
    s = raw
    for en_suf, zh_suf in PART_SUFFIX_ZH:
        if s.lower().endswith(" " + en_suf.lower()):
            s = s[:-(len(en_suf) + 1)] + " " + zh_suf
            break
    return s

def load_desc_cache():
    if not os.path.exists(DESC_CACHE_FILE):
        return {}
    try:
        with open(DESC_CACHE_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}

def save_desc_cache(cache):
    try:
        with open(DESC_CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False, indent=2)
    except Exception:
        pass

def translate_fallback_online(session, text, cache, budget_state):
    if not text or not is_mostly_english(text):
        return text
    if text in cache:
        return cache[text]
    if budget_state["left"] <= 0:
        return text
    budget_state["left"] -= 1
    try:
        r = session.get(
            "https://translate.googleapis.com/translate_a/single",
            params={"client": "gtx", "sl": "en", "tl": "zh-TW", "dt": "t", "q": text},
            timeout=6,
        )
        if r.ok:
            arr = r.json()
            if isinstance(arr, list) and arr and isinstance(arr[0], list):
                zh = "".join(seg[0] for seg in arr[0] if isinstance(seg, list) and seg and seg[0])
                zh = clean_wf_text(zh)
                if zh:
                    cache[text] = zh
                    return zh
    except Exception:
        pass
    return text

def fetch_de_public_export_tc(session):
    tc_ref = {}
    tc_name = {}
    print("  - 正在讀取 Warframe 官方繁體中文資料庫 (Public Export TC)...")

    index_lines = []
    for idx_url in DE_INDEX_URLS:
        try:
            r = session.get(idx_url, timeout=20)
            if r.ok:
                raw_txt = lzma.decompress(r.content).decode("utf-8", errors="ignore")
                index_lines = [ln.strip() for ln in raw_txt.splitlines() if ln.strip()]
                if index_lines:
                    break
        except Exception:
            continue

    if not index_lines:
        print("    [提示] 無法連線 DE 官方繁中資料庫，將改用備援翻譯。")
        return tc_ref, tc_name

    wanted_prefixes = (
        "ExportWarframes_tc.json",
        "ExportWeapons_tc.json",
        "ExportUpgrades_tc.json",
        "ExportSentinels_tc.json",
        "ExportResources_tc.json",
        "ExportGear_tc.json",
    )

    def store_tc(ref, name, desc):
        desc = clean_wf_text(desc)
        if not desc:
            return
        if ref and ref not in tc_ref:
            tc_ref[ref] = desc
        nk = norm_zh_name(name)
        if nk and nk not in tc_name:
            tc_name[nk] = desc

    for ln in index_lines:
        if not any(ln.startswith(p) for p in wanted_prefixes):
            continue
        try:
            r = session.get(DE_MANIFEST_BASE + ln, timeout=25)
            if not r.ok:
                continue
            payload = json.loads(r.content.decode("utf-8", errors="ignore"), strict=False)
            if not isinstance(payload, dict):
                continue
            for val in payload.values():
                if not isinstance(val, list):
                    continue
                for obj in val:
                    if not isinstance(obj, dict):
                        continue
                    ref = obj.get("uniqueName") or ""
                    name = obj.get("name") or ""
                    desc = ""
                    lv_stats = obj.get("levelStats")
                    if isinstance(lv_stats, list) and lv_stats:
                        last = lv_stats[-1]
                        if isinstance(last, dict) and isinstance(last.get("stats"), list):
                            lines = [clean_wf_text(x) for x in last["stats"] if clean_wf_text(x)]
                            if lines:
                                desc = "\n".join(lines)
                    if not desc:
                        raw_d = obj.get("description")
                        if isinstance(raw_d, list):
                            lines = [clean_wf_text(x) for x in raw_d if clean_wf_text(x)]
                            desc = "\n".join(lines)
                        elif isinstance(raw_d, str):
                            desc = raw_d
                    store_tc(ref, name, desc)
        except Exception as e:
            print(f"    [提示] 解析 {ln.split('!')[0]} 失敗：{e}")

    print(f"    [完成] 已載入官方繁體中文描述 {len(tc_ref)} 筆。")
    return tc_ref, tc_name

def extract_wfcd_desc(obj):
    level_stats = obj.get("levelStats")
    if isinstance(level_stats, list) and level_stats:
        last = level_stats[-1]
        if isinstance(last, dict) and isinstance(last.get("stats"), list):
            lines = [clean_wf_text(s) for s in last["stats"] if clean_wf_text(s)]
            if lines:
                return "\n".join(lines)
    return clean_wf_text(obj.get("description") or "")

def pack_drops(raw_drops, slug_to_zh, all_relic_slugs, limit=12):
    if not isinstance(raw_drops, list) or not raw_drops:
        return []

    relic_groups = {}
    normal_groups = {}

    for d in raw_drops:
        if not isinstance(d, dict):
            continue
        loc = clean_wf_text(d.get("location") or "")
        if not loc:
            continue
        pct = to_pct(d.get("chance"))

        m = RELIC_DROP_RE.match(loc)
        if m:
            base = m.group(1).strip()
            tier_name = (m.group(2) or "intact").lower()
            cand_slug = norm_key(base) + "_relic"
            valid_slug = cand_slug if cand_slug in all_relic_slugs else ""
            g = relic_groups.setdefault(base, {"intact": 0.0, "rad": 0.0, "max_p": 0.0, "slug": valid_slug})
            if tier_name == "intact":
                g["intact"] = pct
            elif tier_name == "radiant":
                g["rad"] = pct
            if pct > g["max_p"]:
                g["max_p"] = pct
        else:
            zh_loc, _ = translate_location_zh(loc, slug_to_zh, all_relic_slugs)
            fallback = d.get("rarity") or ""
            if zh_loc not in normal_groups or pct > normal_groups[zh_loc][0]:
                normal_groups[zh_loc] = [pct, fallback]

    relic_rows = []
    for base, g in relic_groups.items():
        zh_name = fmt_relic_name_zh(base, g["slug"], slug_to_zh)
        reward_tier = classify_relic_reward_tier(g["intact"], g["rad"])
        era_key = (base.split()[0] if base else "").lower()
        relic_rows.append((REWARD_TIER_ORDER.get(reward_tier, 9), ERA_ORDER.get(era_key, 99), base, zh_name, g["slug"], reward_tier))
    relic_rows.sort()

    normal_rows = []
    for zh_loc, (max_p, fallback) in normal_groups.items():
        ch_str = fmt_pct(max_p) if max_p > 0 else fallback
        normal_rows.append((-max_p, zh_loc, ch_str))
    normal_rows.sort()

    packed = []
    for _, _, _, loc_str, r_slug, reward_tier in relic_rows:
        packed.append([loc_str, "", r_slug, reward_tier])
    for _, loc_str, ch_str in normal_rows:
        packed.append([loc_str, ch_str])
    return packed[:limit]

def build_relic_rewards_desc(rewards, en_to_zh):
    if not isinstance(rewards, list) or not rewards:
        return ""
    rare, uncommon, common = [], [], []
    seen = set()
    for r in rewards:
        if not isinstance(r, dict):
            continue
        raw_name = clean_wf_text((r.get("item") or {}).get("name") or "")
        if not raw_name or raw_name in seen:
            continue
        seen.add(raw_name)
        zh_name = translate_reward_item_zh(raw_name, en_to_zh)
        pct = to_pct(r.get("chance"))
        if 0 < pct <= 5.0:
            rare.append(zh_name)
        elif 5.0 < pct <= 15.0:
            uncommon.append(zh_name)
        else:
            common.append(zh_name)

    parts = []
    if rare:
        parts.append("金賞（稀有）：" + "、".join(rare))
    if uncommon:
        parts.append("銀賞（罕見）：" + "、".join(uncommon))
    if common:
        parts.append("銅賞（普通）：" + "、".join(common))
    return "\n".join(parts)

def fetch_wfcd_metadata(session, en_to_zh, slug_to_zh, all_relic_slugs):
    tc_ref, tc_name = fetch_de_public_export_tc(session)
    meta = {
        "tc_desc_ref": tc_ref,
        "tc_desc_name": tc_name,
        "arcane_rarity_ref": {},
        "arcane_rarity_name": {},
        "mod_rarity_ref": {},
        "mod_rarity_name": {},
        "part_qty": {},
        "desc_ref": {},
        "desc_name": {},
        "drops_ref": {},
        "drops_name": {},
        "img_ref": {},
        "img_name": {},
        "comp_img": {},
        "part_relics": {},
        "relic_drops": {},
        "relic_desc": {},
    }

    base = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json"

    def record_info(obj, is_arcane=False, is_mod=False):
        ref = obj.get("uniqueName") or ""
        name_l = (obj.get("name") or "").strip().lower()
        rar = (obj.get("rarity") or "").lower()
        desc = extract_wfcd_desc(obj)
        drops = pack_drops(obj.get("drops"), slug_to_zh, all_relic_slugs, limit=12)
        img_name = (obj.get("imageName") or "").strip()

        if img_name:
            img_url = WFCD_IMG_BASE + img_name
            if ref and ref not in meta["img_ref"]:
                meta["img_ref"][ref] = img_url
            if name_l and name_l not in meta["img_name"]:
                meta["img_name"][name_l] = img_url

        if rar in RARITY_SET:
            if is_arcane:
                if ref:
                    meta["arcane_rarity_ref"][ref] = rar
                if name_l:
                    meta["arcane_rarity_name"][name_l] = rar
            elif is_mod:
                if ref:
                    meta["mod_rarity_ref"][ref] = rar
                if name_l:
                    meta["mod_rarity_name"][name_l] = rar

        if desc:
            if ref and ref not in meta["desc_ref"]:
                meta["desc_ref"][ref] = desc
            if name_l and name_l not in meta["desc_name"]:
                meta["desc_name"][name_l] = desc

        if drops:
            if ref and ref not in meta["drops_ref"]:
                meta["drops_ref"][ref] = drops
            if name_l and name_l not in meta["drops_name"]:
                meta["drops_name"][name_l] = drops

    print("  - 正在讀取賦能資料（稀有度 / 掉落 / 圖庫）...")
    try:
        r = requests.get(f"{base}/Arcanes.json", timeout=20)
        if r.ok:
            for a in r.json():
                record_info(a, is_arcane=True)
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD 賦能表：{e}")

    print("  - 正在讀取全站 Mod 資料（稀有度 / 掉落 / 圖庫）...")
    try:
        r = requests.get(f"{base}/Mods.json", timeout=25)
        if r.ok:
            for m in r.json():
                record_info(m, is_mod=True)
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD Mod 表：{e}")

    print("  - 正在讀取戰甲 / 武器 / 同伴與 Prime 部件數量與零件圖庫...")
    equip_files = [
        "Warframes.json",
        "Primary.json",
        "Secondary.json",
        "Melee.json",
        "Arch-Gun.json",
        "Arch-Melee.json",
        "Sentinels.json",
        "Archwing.json",
    ]
    for fname in equip_files:
        try:
            r = requests.get(f"{base}/{fname}", timeout=20)
            if not r.ok:
                continue
            for w in r.json():
                record_info(w)
                w_name = w.get("name", "")
                if "Prime" not in w_name:
                    continue
                w_key = norm_key(w_name)
                for comp in w.get("components", []):
                    c_name = comp.get("name", "")
                    qty = comp.get("itemCount", 1)
                    c_img = (comp.get("imageName") or "").strip()
                    if c_name:
                        c_key = norm_key(c_name)
                        if isinstance(qty, int) and qty > 0:
                            meta["part_qty"][(w_key, c_key)] = qty
                        if c_img:
                            meta["comp_img"][(w_key, c_key)] = WFCD_IMG_BASE + c_img
        except Exception as e:
            print(f"    [提示] 讀取 {fname} 失敗：{e}")

    print("  - 正在讀取全站遺物表並反向建立 Prime 部件遺物（依金銀銅排序）索引...")
    try:
        r = requests.get(f"{base}/Relics.json", timeout=40)
        if r.ok:
            for rel in r.json():
                r_name = (rel.get("name") or "").strip()
                m = RELIC_ENTRY_RE.match(r_name)
                if not m:
                    continue
                base_name = m.group(1).strip()
                tier = m.group(2).lower()
                base_key = norm_key(base_name)
                cand_slug = base_key + "_relic"
                valid_slug = cand_slug if cand_slug in all_relic_slugs else ""

                if tier == "intact":
                    img_name = (rel.get("imageName") or "").strip()
                    if img_name:
                        meta["img_name"][base_key] = WFCD_IMG_BASE + img_name
                    r_drops = pack_drops(rel.get("drops"), slug_to_zh, all_relic_slugs, limit=12)
                    if r_drops:
                        meta["relic_drops"][base_key] = r_drops
                    r_desc = build_relic_rewards_desc(rel.get("rewards"), en_to_zh)
                    if r_desc:
                        meta["relic_desc"][base_key] = r_desc

                for rew in rel.get("rewards") or []:
                    if not isinstance(rew, dict):
                        continue
                    rew_name = clean_wf_text((rew.get("item") or {}).get("name") or "")
                    if not rew_name or "prime" not in rew_name.lower():
                        continue
                    pct = to_pct(rew.get("chance"))
                    p_key = norm_key(rew_name)
                    keys_to_index = [p_key]
                    if p_key.endswith("_blueprint") and not p_key.endswith("_prime_blueprint"):
                        keys_to_index.append(p_key[:-len("_blueprint")])
                    if p_key.startswith("kavasa_prime_kubrow_collar_"):
                        keys_to_index.append("kavasa_prime_" + p_key[len("kavasa_prime_kubrow_collar_"):])

                    rel_id = valid_slug or base_key
                    for k in keys_to_index:
                        rmap = meta["part_relics"].setdefault(k, {})
                        entry = rmap.setdefault(rel_id, {
                            "base": base_name,
                            "slug": valid_slug,
                            "intact": 0.0,
                            "rad": 0.0,
                            "max_p": 0.0,
                        })
                        if tier == "intact":
                            entry["intact"] = pct
                        elif tier == "radiant":
                            entry["rad"] = pct
                        if pct > entry["max_p"]:
                            entry["max_p"] = pct
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD 遺物表：{e}")

    print("  - 正在讀取其他雜項掉落表...")
    try:
        r = requests.get(f"{base}/Misc.json", timeout=25)
        if r.ok:
            for obj in r.json():
                record_info(obj)
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD 雜項表：{e}")

    return meta

def lookup_prime_part_relics(slug, en_name, meta, slug_to_zh, limit=12):
    candidates = [norm_key(en_name), slug]
    if slug.endswith("_blueprint") and not slug.endswith("_prime_blueprint"):
        candidates.append(slug[:-len("_blueprint")])
    elif not slug.endswith("_blueprint"):
        candidates.append(slug + "_blueprint")

    rmap = None
    for c in candidates:
        if c and c in meta["part_relics"]:
            rmap = meta["part_relics"][c]
            break
    if not rmap:
        return []

    rows = []
    for info in rmap.values():
        zh_name = fmt_relic_name_zh(info["base"], info["slug"], slug_to_zh)
        era_key = (info["base"].split()[0] if info["base"] else "").lower()
        era_rank = ERA_ORDER.get(era_key, 99)
        reward_tier = classify_relic_reward_tier(info["intact"], info["rad"])
        rows.append((REWARD_TIER_ORDER.get(reward_tier, 9), era_rank, info["base"], zh_name, info["slug"], reward_tier))

    rows.sort()
    packed = []
    for _, _, _, zh_name, r_slug, reward_tier in rows[:limit]:
        packed.append([zh_name, "", r_slug, reward_tier])
    return packed

def classify_item(item):
    tags = set(item.get("tags", []))
    slug = item.get("slug", "")

    if "riven" in tags or "veiled" in tags:
        return None
    if "arcane_enhancement" in tags and "mod" not in tags and not slug.startswith("peculiar_"):
        return "arcane"
    if {"prime", "warframe", "set"}.issubset(tags):
        return "warframe"
    if {"prime", "weapon", "set"}.issubset(tags):
        return "weapon"
    if {"prime", "set"}.issubset(tags):
        return "companion"
    if "relic" in tags:
        return "relic"
    if "mod" in tags:
        return "mod"
    if "prime" in tags:
        return "prime_part"
    if "weapon" in tags:
        return "weapon_other"
    return "misc"

def resolve_relic_era(slug, cat):
    if cat != "relic":
        return ""
    for era in ("lith", "meso", "neo", "axi", "requiem", "vanguard"):
        if slug.startswith(era + "_"):
            return era
    return "other"

def resolve_rarity(item, cat, meta):
    ref = item.get("gameRef", "")
    en_name = ((item.get("i18n") or {}).get("en") or {}).get("name") or ""
    en_l = en_name.strip().lower()

    if cat == "arcane":
        if ref in meta["arcane_rarity_ref"]:
            return meta["arcane_rarity_ref"][ref]
        if en_l in meta["arcane_rarity_name"]:
            return meta["arcane_rarity_name"][en_l]

    if cat == "mod":
        if ref in meta["mod_rarity_ref"]:
            return meta["mod_rarity_ref"][ref]
        if en_l in meta["mod_rarity_name"]:
            return meta["mod_rarity_name"][en_l]

    direct = (item.get("rarity") or "").lower()
    if direct in RARITY_SET:
        return direct

    tags = set(item.get("tags", []))
    for r in ("legendary", "rare", "uncommon", "common"):
        if r in tags:
            return r

    if cat == "mod" and "augment" in tags:
        return "rare"
    if cat == "arcane" and isinstance(item.get("vosfor"), (int, float)) and item["vosfor"] >= 80:
        return "legendary"
    return ""

def resolve_prime_meta(slug, cat, all_set_slugs, meta):
    if cat != "prime_part":
        return "", 1, "", ""

    set_slug, prefix, suffix = "", "", ""
    if slug.startswith("kavasa_prime_"):
        set_slug = "kavasa_prime_kubrow_collar_set"
        prefix = "kavasa_prime_kubrow_collar"
        suffix = slug[len("kavasa_prime_"):]
    elif "_prime_" in slug:
        head, tail = slug.split("_prime_", 1)
        prefix = head + "_prime"
        suffix = tail
        candidate = prefix + "_set"
        if candidate in all_set_slugs:
            set_slug = candidate

    qty = 1
    matched_comp = ""
    if prefix and suffix:
        candidates = [suffix]
        if suffix.endswith("_blueprint") and suffix != "blueprint":
            candidates.append(suffix[:-len("_blueprint")])
        for c in list(candidates):
            candidates.append(c + "s")
            candidates.append(c.rstrip("s"))
        for c in candidates:
            if (prefix, c) in meta["part_qty"]:
                qty = meta["part_qty"][(prefix, c)]
                matched_comp = c
                break
        if not matched_comp:
            for c in candidates:
                if (prefix, c) in meta["comp_img"]:
                    matched_comp = c
                    break

    return set_slug, qty, prefix, matched_comp

def resolve_item_thumb(item, cat, slug, en_name, prefix, comp_key, meta, part_type_subicons, set_thumb_map, set_slug):
    sub_icon = get_wfm_field(item, "subIcon")
    thumb = get_wfm_field(item, "thumb")
    icon = get_wfm_field(item, "icon")
    ref = item.get("gameRef", "")
    en_l = (en_name or "").strip().lower()

    if cat == "prime_part":
        if sub_icon:
            return full_asset_url(sub_icon)
        part_type = detect_part_icon_key(slug)
        if part_type and part_type in part_type_subicons:
            return full_asset_url(part_type_subicons[part_type])
        if prefix and comp_key and (prefix, comp_key) in meta["comp_img"]:
            return meta["comp_img"][(prefix, comp_key)]
        if thumb:
            return full_asset_url(thumb)
        if icon:
            return full_asset_url(icon)
        if set_slug and set_slug in set_thumb_map:
            return set_thumb_map[set_slug]

    if thumb:
        return full_asset_url(thumb)
    if icon:
        return full_asset_url(icon)
    if ref and ref in meta["img_ref"]:
        return meta["img_ref"][ref]
    if en_l and en_l in meta["img_name"]:
        return meta["img_name"][en_l]
    if en_l.endswith(" set") and en_l[:-4].strip() in meta["img_name"]:
        return meta["img_name"][en_l[:-4].strip()]
    if cat == "relic":
        r_key = slug[:-len("_relic")] if slug.endswith("_relic") else slug
        if r_key in meta["img_name"]:
            return meta["img_name"][r_key]
    return ""

def resolve_trading_tax(item, cat, rarity, set_total_parts):
    api_tax = item.get("tradingTax")
    if isinstance(api_tax, (int, float)) and api_tax >= 0:
        return int(api_tax)

    slug = item.get("slug", "")
    if cat == "mod":
        if rarity == "legendary" or slug.startswith("primed_") or slug.startswith("archon_"):
            return 1000000
        if rarity == "rare":
            return 8000
        if rarity == "uncommon":
            return 4000
        return 2000

    if cat == "arcane":
        if rarity == "legendary":
            return 100000
        if rarity == "rare":
            return 8000
        if rarity == "uncommon":
            return 4000
        return 2000

    if cat in ("warframe", "weapon", "companion"):
        return max(1, set_total_parts) * 2000

    return 2000

def resolve_desc_and_drops(session, item, cat, meta, slug_to_zh, set_drops_map, desc_cache, translate_budget):
    slug = item.get("slug", "")
    ref = item.get("gameRef", "")
    i18n = item.get("i18n") or {}
    en_info = i18n.get("en") or {}
    zh_info = i18n.get("zh-hant") or {}
    en_name = (en_info.get("name") or "").strip()
    zh_name = (zh_info.get("name") or "").strip()
    en_l = en_name.lower()

    desc = clean_wf_text(zh_info.get("description") or "")
    if is_mostly_english(desc):
        desc = ""

    if not desc and cat == "relic":
        r_key = slug[:-len("_relic")] if slug.endswith("_relic") else slug
        desc = meta["relic_desc"].get(r_key, "")

    if not desc and ref and ref in meta["tc_desc_ref"]:
        desc = meta["tc_desc_ref"][ref]

    if not desc:
        zh_base = re.sub(r"\s*一套\s*$", "", zh_name).strip()
        en_base = re.sub(r"\s*set\s*$", "", en_name, flags=re.IGNORECASE).strip()
        for cand in (zh_name, zh_base, en_name, en_base):
            nk = norm_zh_name(cand)
            if nk and nk in meta["tc_desc_name"]:
                desc = meta["tc_desc_name"][nk]
                break

    if not desc:
        raw_en = ""
        if ref in meta["desc_ref"]:
            raw_en = meta["desc_ref"][ref]
        elif en_l in meta["desc_name"]:
            raw_en = meta["desc_name"][en_l]
        elif en_l.endswith(" set") and en_l[:-4].strip() in meta["desc_name"]:
            raw_en = meta["desc_name"][en_l[:-4].strip()]
        else:
            raw_en = clean_wf_text(en_info.get("description") or "")
        if raw_en:
            desc = translate_fallback_online(session, raw_en, desc_cache, translate_budget)

    drops = []
    if cat == "relic":
        r_key = slug[:-len("_relic")] if slug.endswith("_relic") else slug
        drops = meta["relic_drops"].get(r_key, [])
    elif cat == "prime_part":
        drops = lookup_prime_part_relics(slug, en_name, meta, slug_to_zh, limit=12)
    elif cat in ("warframe", "weapon", "companion"):
        drops = set_drops_map.get(slug, [])
    else:
        if ref in meta["drops_ref"]:
            drops = meta["drops_ref"][ref]
        elif en_l in meta["drops_name"]:
            drops = meta["drops_name"][en_l]
        elif en_l.endswith(" set"):
            drops = meta["drops_name"].get(en_l[:-4].strip(), [])

    return en_name, desc, drops

def rd(val):
    return round(val, 1) if isinstance(val, (int, float)) else None

def calc_weighted_avg(rows):
    total_vol = sum(r.get("volume", 0) for r in rows)
    if total_vol == 0:
        return 0, 0
    weighted_sum = sum(r.get("avg_price", 0) * r.get("volume", 0) for r in rows)
    return round(weighted_sum / total_vol, 1), total_vol

def pack_series(rows, mode):
    rows = sorted(rows, key=lambda r: r.get("datetime", ""))
    packed = []
    for r in rows:
        dt_str = r.get("datetime", "")
        try:
            dt = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
            label = f"{dt.month}月{dt.day}日" if mode == "90d" else f"{dt.month}/{dt.day} {dt.hour:02d}:00"
        except Exception:
            label = dt_str[:10]

        packed.append([
            label,
            rd(r.get("median")),
            rd(r.get("avg_price")),
            rd(r.get("moving_avg")),
            rd(r.get("donch_top")),
            rd(r.get("donch_bot")),
            r.get("volume", 0),
        ])
    return packed

def fetch_stats_with_retry(session, slug):
    url = f"https://api.warframe.market/v1/items/{slug}/statistics"
    for attempt in range(3):
        try:
            resp = session.get(url, timeout=15)
            if resp.status_code == 429:
                wait = 2 * (attempt + 1)
                print(f"  [觸發限速] 暫停 {wait} 秒後重試...")
                time.sleep(wait)
                continue
            resp.raise_for_status()
            closed = resp.json().get("payload", {}).get("statistics_closed", {})
            return closed.get("48hours", []), closed.get("90days", [])
        except requests.RequestException:
            if attempt == 2:
                raise
            time.sleep(1.5)
    return [], []

def parse_age_hours(ts_str, now_dt):
    if not ts_str:
        return 9999.0
    try:
        dt = datetime.strptime(ts_str, "%Y-%m-%d %H:%M:%S")
        return max(0.0, (now_dt - dt).total_seconds() / 3600.0)
    except Exception:
        return 9999.0

def should_refresh_smart(cached, cat, now_dt):
    if cat == "relic" and "has_subtype" not in cached:
        return True, "relic_upgrade"

    is_weekend = now_dt.weekday() in (5, 6)
    vol = max(cached.get("vol_max", 0), cached.get("vol_r0", 0))
    age_h = parse_age_hours(cached.get("updated_at", ""), now_dt)

    if vol >= ACTIVE_VOL_THRESHOLD:
        return (age_h >= ACTIVE_VOL_HOURS), "active"
    need = (age_h >= LOW_VOL_HOURS) or (is_weekend and age_h >= WEEKEND_MIN_HOURS)
    return need, "low"

def load_existing():
    if not os.path.exists("data.js"):
        return {}
    try:
        with open("data.js", "r", encoding="utf-8") as f:
            raw = f.read().strip()
        if raw.startswith("window.WF_DATA ="):
            raw = raw[len("window.WF_DATA ="):].strip()
        if raw.endswith(";"):
            raw = raw[:-1].strip()
        data = json.loads(raw)
        fallback_ts = data.get("updated_at", "")
        result = {}
        for it in data.get("items", []):
            if "history" in it:
                if not it.get("updated_at"):
                    it["updated_at"] = fallback_ts
                result[it["slug"]] = it
        return result
    except Exception as e:
        print(f"讀取既有 data.js 失敗，將重新抓取：{e}")
        return {}

def save_data(results_map):
    items = list(results_map.values())
    items.sort(key=lambda x: x.get("price_max", 0), reverse=True)
    output = {
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "items": items,
    }
    with open("data.js", "w", encoding="utf-8") as f:
        f.write("window.WF_DATA = " + json.dumps(output, ensure_ascii=False, separators=(",", ":")) + ";\n")

def apply_meta_fields(target, cat, rarity, en_name, thumb_url, relic_era, set_slug, qty_in_set, ducats, trading_tax, bulk_tradable, desc, drops):
    target["category"] = cat
    target["rarity"] = rarity
    if en_name:
        target["en_name"] = en_name
    if thumb_url:
        target["thumb"] = thumb_url
    if relic_era:
        target["relic_era"] = relic_era
    if set_slug:
        target["set_slug"] = set_slug
        target["qty_in_set"] = qty_in_set
    if ducats:
        target["ducats"] = ducats
    target["trading_tax"] = trading_tax
    if bulk_tradable:
        target["bulk_tradable"] = True
    if desc:
        target["description"] = desc
    target["drops"] = drops

def main():
    now_dt = datetime.now()
    is_weekend = now_dt.weekday() in (5, 6)
    session = requests.Session()
    session.headers.update(HEADERS)

    print(f"執行模式：{MODE}（今天是{'假日' if is_weekend else '平日'}）")
    print("1. 正在取得全站物品總表與遊戲屬性資料...")
    resp = session.get("https://api.warframe.market/v2/items", timeout=20)
    resp.raise_for_status()
    all_items = resp.json().get("data", [])

    en_to_zh = {}
    slug_to_zh = {}
    all_relic_slugs = set()
    all_set_slugs = set()
    part_type_subicons = {}
    set_thumb_map = {}

    for it in all_items:
        s = it.get("slug", "")
        i18n = it.get("i18n") or {}
        zh_n = (i18n.get("zh-hant") or {}).get("name") or ""
        en_n = (i18n.get("en") or {}).get("name") or ""
        if s and zh_n:
            slug_to_zh[s] = zh_n
        if en_n and zh_n:
            en_to_zh[norm_key(en_n)] = zh_n
        tags = set(it.get("tags", []))
        if "relic" in tags:
            all_relic_slugs.add(s)
        if s.endswith("_set") and "prime" in tags:
            all_set_slugs.add(s)
            t = get_wfm_field(it, "thumb") or get_wfm_field(it, "icon")
            if t:
                set_thumb_map[s] = full_asset_url(t)
        elif "prime" in tags and not s.endswith("_set"):
            sub_ic = get_wfm_field(it, "subIcon")
            if sub_ic:
                ptype = detect_part_icon_key(s)
                if ptype and ptype not in part_type_subicons:
                    part_type_subicons[ptype] = sub_ic

    meta = fetch_wfcd_metadata(session, en_to_zh, slug_to_zh, all_relic_slugs)
    desc_cache = load_desc_cache()
    translate_budget = {"left": 80}

    # 預先彙整每個 Prime 套組的總部件數與各部件遺物清單，並強制依 金賞 -> 銀賞 -> 銅賞 排序
    set_part_counts = {}
    set_drops_map = {}
    for it in all_items:
        c = classify_item(it)
        if c != "prime_part":
            continue
        p_slug = it.get("slug", "")
        s_slug, qty, _, _ = resolve_prime_meta(p_slug, c, all_set_slugs, meta)
        if not s_slug:
            continue
        set_part_counts[s_slug] = set_part_counts.get(s_slug, 0) + qty

        i18n = it.get("i18n") or {}
        en_n = (i18n.get("en") or {}).get("name") or ""
        zh_n = (i18n.get("zh-hant") or {}).get("name") or p_slug
        set_zh_base = slug_to_zh.get(s_slug, "").replace("一套", "").strip()
        short_part = zh_n[len(set_zh_base):].strip() if (set_zh_base and zh_n.startswith(set_zh_base)) else zh_n
        if not short_part:
            short_part = zh_n

        part_relics = lookup_prime_part_relics(p_slug, en_n, meta, slug_to_zh, limit=3)
        bucket = set_drops_map.setdefault(s_slug, [])
        for row in part_relics:
            label = f"[{short_part}] {row[0]}"
            r_slug = row[2] if len(row) >= 3 else ""
            r_tier = row[3] if len(row) >= 4 else ""
            bucket.append([label, "", r_slug, r_tier])

    for s_slug in list(set_drops_map.keys()):
        set_drops_map[s_slug].sort(key=lambda r: (REWARD_TIER_ORDER.get(r[3] if len(r) >= 4 else "", 9), r[0]))
        set_drops_map[s_slug] = set_drops_map[s_slug][:16]

    existing_map = load_existing()
    results_map = {}
    todo_list = []
    tier_counts = {"new": 0, "relic_upgrade": 0, "active": 0, "low": 0, "skipped": 0}
    drops_filled = 0
    zh_desc_filled = 0

    for item in all_items:
        cat = classify_item(item)
        if not cat:
            continue
        slug = item.get("slug", "")
        rarity = resolve_rarity(item, cat, meta)
        relic_era = resolve_relic_era(slug, cat)
        set_slug, qty_in_set, prefix, comp_key = resolve_prime_meta(slug, cat, all_set_slugs, meta)
        ducats = item.get("ducats") or 0
        trading_tax = resolve_trading_tax(item, cat, rarity, set_part_counts.get(slug, 4))
        bulk_tradable = bool(item.get("bulkTradable"))
        en_name, desc, drops = resolve_desc_and_drops(
            session, item, cat, meta, slug_to_zh, set_drops_map, desc_cache, translate_budget
        )
        thumb_url = resolve_item_thumb(
            item, cat, slug, en_name, prefix, comp_key,
            meta, part_type_subicons, set_thumb_map, set_slug
        )
        if drops:
            drops_filled += 1
        if desc and not is_mostly_english(desc):
            zh_desc_filled += 1

        cached = existing_map.get(slug)

        if MODE == "--meta":
            need_refresh = False
            tier = "skipped"
            priority_vol = 0
        elif MODE == "--relics":
            need_refresh = (cat == "relic")
            tier = "relic_upgrade" if need_refresh else "skipped"
            priority_vol = max(cached.get("vol_max", 0), cached.get("vol_r0", 0)) if cached else 999999
        elif not cached:
            need_refresh = True
            tier = "new"
            priority_vol = 999999
        elif MODE == "--all":
            need_refresh = True
            priority_vol = max(cached.get("vol_max", 0), cached.get("vol_r0", 0))
            tier = "active" if priority_vol >= ACTIVE_VOL_THRESHOLD else "low"
        elif MODE == "--resume":
            need_refresh = False
            tier = "skipped"
            priority_vol = 0
        else:
            need_refresh, tier = should_refresh_smart(cached, cat, now_dt)
            priority_vol = max(cached.get("vol_max", 0), cached.get("vol_r0", 0))

        if not need_refresh:
            if cached:
                apply_meta_fields(
                    cached, cat, rarity, en_name, thumb_url, relic_era,
                    set_slug, qty_in_set, ducats, trading_tax,
                    bulk_tradable, desc, drops
                )
                results_map[slug] = cached
            tier_counts["skipped"] += 1
        else:
            if cached:
                apply_meta_fields(
                    cached, cat, rarity, en_name, thumb_url, relic_era,
                    set_slug, qty_in_set, ducats, trading_tax,
                    bulk_tradable, desc, drops
                )
                results_map[slug] = cached
            todo_list.append((
                priority_vol, cat, item, rarity, relic_era,
                set_slug, qty_in_set, ducats, trading_tax,
                bulk_tradable, en_name, thumb_url, desc, drops
            ))
            tier_counts[tier] += 1

    save_desc_cache(desc_cache)
    todo_list.sort(key=lambda x: x[0], reverse=True)
    todo_count = len(todo_list)

    print(
        f"\n2. 排程統計：本次需抓取 {todo_count} 筆"
        f"（新物品 {tier_counts['new']} / 遺物精煉補抓 {tier_counts['relic_upgrade']} / 中高流動 {tier_counts['active']} / 低流動 {tier_counts['low']}）"
        f"，保留既有 {tier_counts['skipped']} 筆（繁中描述 {zh_desc_filled} 件、掉落/遺物來源 {drops_filled} 件）。"
    )

    if todo_count == 0:
        save_data(results_map)
        print("完成！已將官方繁中描述、遺物金銀銅排序、Prime 零件圖與交易稅同步到 data.js。")
        return

    est_min = round(todo_count * 0.39 / 60, 1)
    print(f"預估耗時約 {est_min} 分鐘（依成交量由高到低執行，每 {AUTOSAVE_EVERY} 筆自動存檔）...\n")

    try:
        for idx, (
            _, cat, item, rarity, relic_era,
            set_slug, qty_in_set, ducats, trading_tax,
            bulk_tradable, en_name, thumb_url, desc, drops
        ) in enumerate(todo_list, start=1):
            slug = item.get("slug", "")
            max_rank = item.get("maxRank") or 0
            has_rank = max_rank > 0
            has_subtype = False

            i18n = item.get("i18n") or {}
            zh_info = i18n.get("zh-hant") or i18n.get("en") or {}
            name = zh_info.get("name", slug)

            try:
                stats_48h, stats_90d = fetch_stats_with_retry(session, slug)

                if cat == "relic" and (
                    any("subtype" in s for s in stats_48h)
                    or any("subtype" in s for s in stats_90d)
                    or "intact" in (item.get("subtypes") or [])
                ):
                    has_subtype = True
                    intact_48 = [s for s in stats_48h if s.get("subtype") == "intact"]
                    exc_48 = [s for s in stats_48h if s.get("subtype") == "exceptional"]
                    flaw_48 = [s for s in stats_48h if s.get("subtype") == "flawless"]
                    rad_48 = [s for s in stats_48h if s.get("subtype") == "radiant"]

                    intact_90 = [s for s in stats_90d if s.get("subtype") == "intact"]
                    exc_90 = [s for s in stats_90d if s.get("subtype") == "exceptional"]
                    flaw_90 = [s for s in stats_90d if s.get("subtype") == "flawless"]
                    rad_90 = [s for s in stats_90d if s.get("subtype") == "radiant"]

                    price_r0, vol_r0 = calc_weighted_avg(intact_48)
                    price_max, vol_max = calc_weighted_avg(rad_48)
                    history = {
                        "48h": {
                            "r0": pack_series(intact_48, "48h"),
                            "exc": pack_series(exc_48, "48h"),
                            "flaw": pack_series(flaw_48, "48h"),
                            "max": pack_series(rad_48, "48h"),
                        },
                        "90d": {
                            "r0": pack_series(intact_90, "90d"),
                            "exc": pack_series(exc_90, "90d"),
                            "flaw": pack_series(flaw_90, "90d"),
                            "max": pack_series(rad_90, "90d"),
                        },
                    }
                elif has_rank:
                    r0_48 = [s for s in stats_48h if s.get("mod_rank") == 0]
                    max_48 = [s for s in stats_48h if s.get("mod_rank") == max_rank]
                    r0_90 = [s for s in stats_90d if s.get("mod_rank") == 0]
                    max_90 = [s for s in stats_90d if s.get("mod_rank") == max_rank]

                    price_r0, vol_r0 = calc_weighted_avg(r0_48)
                    price_max, vol_max = calc_weighted_avg(max_48)
                    history = {
                        "48h": {"max": pack_series(max_48, "48h"), "r0": pack_series(r0_48, "48h")},
                        "90d": {"max": pack_series(max_90, "90d"), "r0": pack_series(r0_90, "90d")},
                    }
                else:
                    price_set, vol_set = calc_weighted_avg(stats_48h)
                    price_r0, vol_r0 = price_set, vol_set
                    price_max, vol_max = price_set, vol_set
                    history = {
                        "48h": {"max": pack_series(stats_48h, "48h")},
                        "90d": {"max": pack_series(stats_90d, "90d")},
                    }
            except Exception as e:
                print(f"  [略過] {name} 抓取失敗：{e}")
                price_r0, vol_r0, price_max, vol_max = 0, 0, 0, 0
                history = {"48h": {"max": []}, "90d": {"max": []}}

            entry = {
                "name": name,
                "slug": slug,
                "category": cat,
                "rarity": rarity,
                "has_rank": has_rank,
                "max_rank": max_rank,
                "price_r0": price_r0,
                "vol_r0": vol_r0,
                "price_max": price_max,
                "vol_max": vol_max,
                "thumb": thumb_url,
                "url": f"https://warframe.market/zh-hant/items/{slug}",
                "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "history": history,
            }
            if cat == "relic":
                entry["has_subtype"] = has_subtype
            apply_meta_fields(
                entry, cat, rarity, en_name, thumb_url, relic_era,
                set_slug, qty_in_set, ducats, trading_tax,
                bulk_tradable, desc, drops
            )

            results_map[slug] = entry
            if has_subtype:
                print(f"[{idx}/{todo_count}] ({cat}) {name} | 完整:{price_r0}白金(量:{vol_r0}) / 光輝:{price_max}白金(量:{vol_max})")
            else:
                print(f"[{idx}/{todo_count}] ({cat}) {name} | 均價: {price_max}白金 (量:{vol_max})")

            if idx % AUTOSAVE_EVERY == 0:
                save_data(results_map)
                print(f"  >>> 已自動存檔（目前累計 {len(results_map)} 筆）")

            time.sleep(0.36)
    except KeyboardInterrupt:
        print("\n偵測到手動暫停，正在保存目前已更新的資料...")

    save_data(results_map)
    print(f"\n完成！data.js 共保存 {len(results_map)} 筆物品。")

if __name__ == "__main__":
    main()
