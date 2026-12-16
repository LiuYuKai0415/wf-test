import json
import os
import re
import sys
import time
from datetime import datetime
import requests

# 指令模式：
#   python fetch_data.py           -> 預設 --smart（中高流動 >= 3 筆每日更新、低流動假日更新、自動補齊遺物精煉分層）
#   python fetch_data.py --meta    -> 約 5~10 秒！不重抓價格，立刻補齊交易稅、掉落表、描述、稀有度、遺物紀元與杜卡德金幣
#   python fetch_data.py --relics  -> 只更新所有遺物的 4 階精煉價格（完整/優良/無瑕/光輝，約 4 分鐘）
#   python fetch_data.py --all     -> 全站全部強制重抓
#   python fetch_data.py --resume  -> 只補未抓過的新物品
MODE = sys.argv[1] if len(sys.argv) > 1 else "--smart"

ACTIVE_VOL_THRESHOLD = 3   # >= 3 筆/48h：中高流動（合併為同一組）
ACTIVE_VOL_HOURS = 18      # 中高流動超過 18 小時就更新
LOW_VOL_HOURS = 168        # 低流動平日超過 7 天更新
WEEKEND_MIN_HOURS = 24     # 假日（週六/週日）滿 24 小時即納入低流動更新

AUTOSAVE_EVERY = 50

HEADERS = {
    "Accept": "application/json",
    "Platform": "pc",
    "Language": "zh-hant",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
}

RARITY_SET = {"common", "uncommon", "rare", "legendary"}
RELIC_TIER_RE = re.compile(r"^(.*?Relic)\s*\((Intact|Exceptional|Flawless|Radiant)\)$", re.IGNORECASE)

def norm_key(text):
    return re.sub(r"[^a-z0-9]+", "_", (text or "").lower().replace("&", "and")).strip("_")

def clean_wf_text(text):
    if not text:
        return ""
    s = re.sub(r"<[^>]+>", "", str(text))
    s = s.replace("\r\n", "\n").replace("\r", "\n")
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()

def fmt_pct(val):
    if not isinstance(val, (int, float)) or val <= 0:
        return ""
    pct = val * 100.0 if val <= 1.0 else float(val)
    return f"{pct:.2f}".rstrip("0").rstrip(".") + "%"

def extract_wfcd_desc(obj):
    level_stats = obj.get("levelStats")
    if isinstance(level_stats, list) and level_stats:
        last = level_stats[-1]
        if isinstance(last, dict) and isinstance(last.get("stats"), list):
            lines = [clean_wf_text(s) for s in last["stats"] if clean_wf_text(s)]
            if lines:
                return "\n".join(lines)
    return clean_wf_text(obj.get("description") or "")

def pack_drops(raw_drops, limit=12):
    """整理掉落表：合併同遺物四階精煉機率、去重、依機率由高到低取前 N 筆"""
    if not isinstance(raw_drops, list) or not raw_drops:
        return []

    relic_groups = {}   # base_relic -> [min_pct, max_pct]
    normal_groups = {}  # location -> [max_pct, fallback_text]

    for d in raw_drops:
        if not isinstance(d, dict):
            continue
        loc = clean_wf_text(d.get("location") or "")
        if not loc:
            continue
        raw_ch = d.get("chance")
        pct = 0.0
        if isinstance(raw_ch, (int, float)) and raw_ch > 0:
            pct = raw_ch * 100.0 if raw_ch <= 1.0 else float(raw_ch)

        m = RELIC_TIER_RE.match(loc)
        if m:
            base = m.group(1).strip()
            if base not in relic_groups:
                relic_groups[base] = [pct, pct]
            else:
                if pct > 0 and (relic_groups[base][0] == 0 or pct < relic_groups[base][0]):
                    relic_groups[base][0] = pct
                if pct > relic_groups[base][1]:
                    relic_groups[base][1] = pct
        else:
            fallback = d.get("rarity") or ""
            if loc not in normal_groups or pct > normal_groups[loc][0]:
                normal_groups[loc] = [pct, fallback]

    rows = []
    for base, (min_p, max_p) in relic_groups.items():
        if max_p > 0:
            if min_p > 0 and abs(max_p - min_p) >= 0.05:
                ch_str = f"{fmt_pct(min_p)} ~ {fmt_pct(max_p)}"
            else:
                ch_str = fmt_pct(max_p)
        else:
            ch_str = ""
        rows.append((max_p, base, ch_str))

    for loc, (max_p, fallback) in normal_groups.items():
        ch_str = fmt_pct(max_p) if max_p > 0 else fallback
        rows.append((max_p, loc, ch_str))

    rows.sort(key=lambda x: (-x[0], x[1]))
    return [[loc, ch_str] for _, loc, ch_str in rows[:limit]]

def build_relic_rewards_desc(rewards):
    if not isinstance(rewards, list) or not rewards:
        return ""
    rare, uncommon, common = [], [], []
    seen = set()
    for r in rewards:
        if not isinstance(r, dict):
            continue
        item_name = clean_wf_text((r.get("item") or {}).get("name") or "")
        if not item_name or item_name in seen:
            continue
        seen.add(item_name)
        ch = r.get("chance") or 0
        pct = ch * 100.0 if (isinstance(ch, (int, float)) and 0 < ch <= 1.0) else float(ch or 0)
        if 0 < pct <= 5.0:
            rare.append(item_name)
        elif 5.0 < pct <= 15.0:
            uncommon.append(item_name)
        else:
            common.append(item_name)

    parts = []
    if rare:
        parts.append("金（稀有）：" + "、".join(rare))
    if uncommon:
        parts.append("銀（罕見）：" + "、".join(uncommon))
    if common:
        parts.append("銅（普通）：" + "、".join(common))
    return "\n".join(parts)

def fetch_wfcd_metadata():
    """從 WFCD 讀取賦能/Mod 稀有度、物品效果描述、掉落表與 Prime 部件數量"""
    meta = {
        "arcane_rarity_ref": {},
        "arcane_rarity_name": {},
        "mod_rarity_ref": {},
        "mod_rarity_name": {},
        "part_qty": {},
        "desc_ref": {},
        "desc_name": {},
        "drops_ref": {},
        "drops_name": {},
        "part_drops": {},
        "set_drops": {},
        "relic_drops": {},
        "relic_desc": {},
    }

    base = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json"

    def record_info(obj, is_arcane=False, is_mod=False):
        ref = obj.get("uniqueName") or ""
        name_l = (obj.get("name") or "").strip().lower()
        rar = (obj.get("rarity") or "").lower()
        desc = extract_wfcd_desc(obj)
        drops = pack_drops(obj.get("drops"), limit=12)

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

    print("  - 正在讀取賦能資料（稀有度 / 效果 / 掉落）...")
    try:
        r = requests.get(f"{base}/Arcanes.json", timeout=20)
        if r.ok:
            for a in r.json():
                record_info(a, is_arcane=True)
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD 賦能表：{e}")

    print("  - 正在讀取全站 Mod 資料（稀有度 / 效果 / 掉落）...")
    try:
        r = requests.get(f"{base}/Mods.json", timeout=25)
        if r.ok:
            for m in r.json():
                record_info(m, is_mod=True)
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD Mod 表：{e}")

    print("  - 正在讀取戰甲 / 武器 / 同伴與 Prime 部件掉落表...")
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
                w_key = norm_key(w_name)
                is_prime = "Prime" in w_name
                set_drop_rows = []

                for comp in w.get("components", []):
                    c_name = comp.get("name", "")
                    c_ref = comp.get("uniqueName") or ""
                    qty = comp.get("itemCount", 1)
                    c_drops = pack_drops(comp.get("drops"), limit=10)

                    if c_ref and c_drops and c_ref not in meta["drops_ref"]:
                        meta["drops_ref"][c_ref] = c_drops

                    if is_prime and c_name:
                        c_key = norm_key(c_name)
                        if isinstance(qty, int) and qty > 0:
                            meta["part_qty"][(w_key, c_key)] = qty
                        if c_drops:
                            meta["part_drops"][(w_key, c_key)] = c_drops
                            for loc, ch_str in c_drops[:2]:
                                set_drop_rows.append([f"[{c_name}] {loc}", ch_str])

                if is_prime and set_drop_rows:
                    meta["set_drops"][w_key] = set_drop_rows[:12]
        except Exception as e:
            print(f"    [提示] 讀取 {fname} 失敗：{e}")

    print("  - 正在讀取遺物掉落與獎勵內容表...")
    try:
        r = requests.get(f"{base}/Relics.json", timeout=35)
        if r.ok:
            for rel in r.json():
                r_name = (rel.get("name") or "").strip()
                if not r_name.endswith(" Intact"):
                    continue
                base_key = norm_key(r_name[:-len(" Intact")])
                r_drops = pack_drops(rel.get("drops"), limit=12)
                if r_drops:
                    meta["relic_drops"][base_key] = r_drops
                r_desc = build_relic_rewards_desc(rel.get("rewards"))
                if r_desc:
                    meta["relic_desc"][base_key] = r_desc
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
    matched_comp_key = ""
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
                matched_comp_key = c
                break
        if not matched_comp_key:
            for c in candidates:
                if (prefix, c) in meta["part_drops"]:
                    matched_comp_key = c
                    break

    return set_slug, qty, prefix, matched_comp_key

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

def resolve_desc_and_drops(item, cat, prefix, comp_key, meta):
    slug = item.get("slug", "")
    ref = item.get("gameRef", "")
    i18n = item.get("i18n") or {}
    en_info = i18n.get("en") or {}
    zh_info = i18n.get("zh-hant") or {}
    en_name = (en_info.get("name") or "").strip()
    en_l = en_name.lower()

    # 1. 描述（優先中文，否則取 WFCD 效果／獎勵內容）
    desc = clean_wf_text(zh_info.get("description") or "")
    if not desc and cat == "relic":
        r_key = slug[:-len("_relic")] if slug.endswith("_relic") else slug
        desc = meta["relic_desc"].get(r_key, "")
    if not desc and ref in meta["desc_ref"]:
        desc = meta["desc_ref"][ref]
    if not desc and en_l in meta["desc_name"]:
        desc = meta["desc_name"][en_l]
    if not desc and en_l.endswith(" set"):
        desc = meta["desc_name"].get(en_l[:-4].strip(), "")
    if not desc:
        desc = clean_wf_text(en_info.get("description") or "")

    # 2. 掉落來源
    drops = []
    if cat == "relic":
        r_key = slug[:-len("_relic")] if slug.endswith("_relic") else slug
        drops = meta["relic_drops"].get(r_key, [])
    elif cat == "prime_part":
        if ref in meta["drops_ref"]:
            drops = meta["drops_ref"][ref]
        elif prefix and comp_key and (prefix, comp_key) in meta["part_drops"]:
            drops = meta["part_drops"][(prefix, comp_key)]
    elif cat in ("warframe", "weapon", "companion"):
        base_key = slug[:-len("_set")] if slug.endswith("_set") else slug
        drops = meta["set_drops"].get(base_key, [])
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

def apply_meta_fields(target, cat, rarity, en_name, relic_era, set_slug, qty_in_set, ducats, trading_tax, bulk_tradable, desc, drops):
    target["category"] = cat
    target["rarity"] = rarity
    if en_name:
        target["en_name"] = en_name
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
    print("1. 正在取得 Warframe Market 全站物品總表與遊戲屬性資料...")
    resp = session.get("https://api.warframe.market/v2/items", timeout=20)
    resp.raise_for_status()
    all_items = resp.json().get("data", [])

    meta = fetch_wfcd_metadata()
    all_set_slugs = {
        it.get("slug", "")
        for it in all_items
        if it.get("slug", "").endswith("_set") and "prime" in it.get("tags", [])
    }

    # 預先計算每個 Prime 套組總部件數（供精準計算整套交易稅）
    set_part_counts = {}
    for it in all_items:
        c = classify_item(it)
        if c == "prime_part":
            s_slug, qty, _, _ = resolve_prime_meta(it.get("slug", ""), c, all_set_slugs, meta)
            if s_slug:
                set_part_counts[s_slug] = set_part_counts.get(s_slug, 0) + qty

    existing_map = load_existing()
    results_map = {}
    todo_list = []
    tier_counts = {"new": 0, "relic_upgrade": 0, "active": 0, "low": 0, "skipped": 0}
    drops_filled = 0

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
        en_name, desc, drops = resolve_desc_and_drops(item, cat, prefix, comp_key, meta)
        if drops:
            drops_filled += 1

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
                    cached, cat, rarity, en_name, relic_era,
                    set_slug, qty_in_set, ducats, trading_tax,
                    bulk_tradable, desc, drops
                )
                results_map[slug] = cached
            tier_counts["skipped"] += 1
        else:
            if cached:
                apply_meta_fields(
                    cached, cat, rarity, en_name, relic_era,
                    set_slug, qty_in_set, ducats, trading_tax,
                    bulk_tradable, desc, drops
                )
                results_map[slug] = cached
            todo_list.append((
                priority_vol, cat, item, rarity, relic_era,
                set_slug, qty_in_set, ducats, trading_tax,
                bulk_tradable, en_name, desc, drops
            ))
            tier_counts[tier] += 1

    todo_list.sort(key=lambda x: x[0], reverse=True)
    todo_count = len(todo_list)

    print(
        f"\n2. 排程統計：本次需抓取 {todo_count} 筆"
        f"（新物品 {tier_counts['new']} / 遺物精煉補抓 {tier_counts['relic_upgrade']} / 中高流動 {tier_counts['active']} / 低流動 {tier_counts['low']}）"
        f"，保留既有 {tier_counts['skipped']} 筆（已比對掉落表 {drops_filled} 件）。"
    )

    if todo_count == 0:
        save_data(results_map)
        print("完成！已將交易稅、掉落表、效果描述與杜卡德全部同步到 data.js。")
        return

    est_min = round(todo_count * 0.38 / 60, 1)
    print(f"預估耗時約 {est_min} 分鐘（依成交量由高到低執行，每 {AUTOSAVE_EVERY} 筆自動存檔）...\n")

    try:
        for idx, (
            _, cat, item, rarity, relic_era,
            set_slug, qty_in_set, ducats, trading_tax,
            bulk_tradable, en_name, desc, drops
        ) in enumerate(todo_list, start=1):
            slug = item.get("slug", "")
            max_rank = item.get("maxRank") or 0
            has_rank = max_rank > 0
            has_subtype = False

            i18n = item.get("i18n") or {}
            zh_info = i18n.get("zh-hant") or i18n.get("en") or {}
            name = zh_info.get("name", slug)
            thumb = zh_info.get("thumb") or (i18n.get("en") or {}).get("thumb", "")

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
                "thumb": f"https://warframe.market/static/assets/{thumb}" if thumb else "",
                "url": f"https://warframe.market/zh-hant/items/{slug}",
                "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "history": history,
            }
            if cat == "relic":
                entry["has_subtype"] = has_subtype
            apply_meta_fields(
                entry, cat, rarity, en_name, relic_era,
                set_slug, qty_in_set, ducats, trading_tax,
                bulk_tradable, desc, drops
            )

            results_map[slug] = entry
            if has_subtype:
                print(f"[{idx}/{todo_count}] ({cat}) {name} | 完整:{price_r0}p(量:{vol_r0}) / 光輝:{price_max}p(量:{vol_max})")
            else:
                print(f"[{idx}/{todo_count}] ({cat}) {name} | 均價: {price_max}p (量:{vol_max})")

            if idx % AUTOSAVE_EVERY == 0:
                save_data(results_map)
                print(f"  >>> 已自動存檔（目前累計 {len(results_map)} 筆）")

            time.sleep(0.35)
    except KeyboardInterrupt:
        print("\n偵測到手動暫停，正在保存目前已更新的資料...")

    save_data(results_map)
    print(f"\n完成！data.js 共保存 {len(results_map)} 筆物品。")

if __name__ == "__main__":
    main()
