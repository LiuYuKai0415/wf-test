import json
import os
import re
import sys
import time
from datetime import datetime
import requests

# 指令模式：
#   python fetch_data.py           -> 預設 --smart（中高流動 >= 3 筆每日更新、低流動假日更新、自動補齊遺物精煉分層）
#   python fetch_data.py --meta    -> 只花 3 秒！不重抓價格，立刻補齊全部 Mod 稀有度與遺物紀元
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

def norm_key(text):
    return re.sub(r"[^a-z0-9]+", "_", (text or "").lower().replace("&", "and")).strip("_")

def fetch_wfcd_metadata():
    """從 WFCD 讀取賦能稀有度、Mod 稀有度與 Prime 雙部件 (x2) 數量"""
    arcane_by_ref, arcane_by_name = {}, {}
    mod_by_ref, mod_by_name = {}, {}
    part_qty_map = {}

    base = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json"

    print("  - 正在讀取賦能稀有度對照表...")
    try:
        r = requests.get(f"{base}/Arcanes.json", timeout=15)
        if r.ok:
            for a in r.json():
                rar = (a.get("rarity") or "").lower()
                if rar in RARITY_SET:
                    if a.get("uniqueName"):
                        arcane_by_ref[a["uniqueName"]] = rar
                    if a.get("name"):
                        arcane_by_name[a["name"].strip().lower()] = rar
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD 賦能表：{e}")

    print("  - 正在讀取全站 Mod 稀有度對照表...")
    try:
        r = requests.get(f"{base}/Mods.json", timeout=20)
        if r.ok:
            for m in r.json():
                rar = (m.get("rarity") or "").lower()
                if rar in RARITY_SET:
                    if m.get("uniqueName"):
                        mod_by_ref[m["uniqueName"]] = rar
                    if m.get("name"):
                        mod_by_name[m["name"].strip().lower()] = rar
    except Exception as e:
        print(f"    [提示] 無法連線 WFCD Mod 表：{e}")

    print("  - 正在讀取 Prime 裝備部件數量表 (含 x2 雙持/雙刃)...")
    for fname in ["Primary.json", "Secondary.json", "Melee.json", "Arch-Gun.json", "Arch-Melee.json"]:
        try:
            r = requests.get(f"{base}/{fname}", timeout=15)
            if not r.ok:
                continue
            for w in r.json():
                w_name = w.get("name", "")
                if "Prime" not in w_name:
                    continue
                w_key = norm_key(w_name)
                for comp in w.get("components", []):
                    c_name = comp.get("name", "")
                    qty = comp.get("itemCount", 1)
                    if c_name and isinstance(qty, int) and qty > 0:
                        part_qty_map[(w_key, norm_key(c_name))] = qty
        except Exception:
            pass

    return arcane_by_ref, arcane_by_name, mod_by_ref, mod_by_name, part_qty_map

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

def resolve_rarity(item, cat, arcane_by_ref, arcane_by_name, mod_by_ref, mod_by_name):
    ref = item.get("gameRef", "")
    en_name = (item.get("i18n", {}).get("en", {}).get("name") or "").strip().lower()

    if cat == "arcane":
        if ref in arcane_by_ref:
            return arcane_by_ref[ref]
        if en_name in arcane_by_name:
            return arcane_by_name[en_name]

    if cat == "mod":
        if ref in mod_by_ref:
            return mod_by_ref[ref]
        if en_name in mod_by_name:
            return mod_by_name[en_name]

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

def resolve_prime_meta(slug, cat, all_set_slugs, part_qty_map):
    if cat != "prime_part":
        return "", 1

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
    if prefix and suffix:
        candidates = [suffix]
        if suffix.endswith("_blueprint") and suffix != "blueprint":
            candidates.append(suffix[:-len("_blueprint")])
        for c in list(candidates):
            candidates.append(c + "s")
            candidates.append(c.rstrip("s"))
        for c in candidates:
            if (prefix, c) in part_qty_map:
                qty = part_qty_map[(prefix, c)]
                break

    return set_slug, qty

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
    # 遺物若尚未升級為 4 階精煉分層，優先納入更新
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

    arcane_by_ref, arcane_by_name, mod_by_ref, mod_by_name, part_qty_map = fetch_wfcd_metadata()
    all_set_slugs = {
        it.get("slug", "")
        for it in all_items
        if it.get("slug", "").endswith("_set") and "prime" in it.get("tags", [])
    }

    existing_map = load_existing()
    results_map = {}
    todo_list = []
    tier_counts = {"new": 0, "relic_upgrade": 0, "active": 0, "low": 0, "skipped": 0}

    for item in all_items:
        cat = classify_item(item)
        if not cat:
            continue
        slug = item.get("slug", "")
        rarity = resolve_rarity(item, cat, arcane_by_ref, arcane_by_name, mod_by_ref, mod_by_name)
        relic_era = resolve_relic_era(slug, cat)
        set_slug, qty_in_set = resolve_prime_meta(slug, cat, all_set_slugs, part_qty_map)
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
                cached["category"] = cat
                cached["rarity"] = rarity
                if relic_era:
                    cached["relic_era"] = relic_era
                if set_slug:
                    cached["set_slug"] = set_slug
                    cached["qty_in_set"] = qty_in_set
                results_map[slug] = cached
            tier_counts["skipped"] += 1
        else:
            if cached:
                cached["category"] = cat
                cached["rarity"] = rarity
                if relic_era:
                    cached["relic_era"] = relic_era
                results_map[slug] = cached
            todo_list.append((priority_vol, cat, item, rarity, relic_era, set_slug, qty_in_set))
            tier_counts[tier] += 1

    todo_list.sort(key=lambda x: x[0], reverse=True)
    todo_count = len(todo_list)

    print(
        f"\n2. 排程統計：本次需抓取 {todo_count} 筆"
        f"（新物品 {tier_counts['new']} / 遺物精煉補抓 {tier_counts['relic_upgrade']} / 中高流動 {tier_counts['active']} / 低流動 {tier_counts['low']}）"
        f"，保留既有 {tier_counts['skipped']} 筆。"
    )

    if todo_count == 0:
        save_data(results_map)
        print("完成！已更新所有物品的稀有度與分類屬性到 data.js。")
        return

    est_min = round(todo_count * 0.38 / 60, 1)
    print(f"預估耗時約 {est_min} 分鐘（依成交量由高到低執行，每 {AUTOSAVE_EVERY} 筆自動存檔）...\n")

    try:
        for idx, (_, cat, item, rarity, relic_era, set_slug, qty_in_set) in enumerate(todo_list, start=1):
            slug = item.get("slug", "")
            max_rank = item.get("maxRank") or 0
            has_rank = max_rank > 0
            has_subtype = False

            i18n = item.get("i18n", {})
            zh_info = i18n.get("zh-hant") or i18n.get("en") or {}
            name = zh_info.get("name", slug)
            thumb = zh_info.get("thumb") or i18n.get("en", {}).get("thumb", "")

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

                    # 遺物對應：r0 = 完整(Intact), max = 光輝(Radiant)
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
                entry["relic_era"] = relic_era
            if set_slug:
                entry["set_slug"] = set_slug
                entry["qty_in_set"] = qty_in_set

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