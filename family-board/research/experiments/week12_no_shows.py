import json, os, sys
sys.path.insert(0, "refresh")
import pandas as pd, dfs
S = os.environ["S"]; p = json.load(open(S + "/live_v163/data/dfs.json")); w = pd.read_parquet(S + "/gcache/stats_player_week_2026.parquet"); w = w[w.season_type == "REG"]
played = set(w[w.week == 12].player_id); inj = pd.read_parquet(S + "/pcache_inj/injuries_2026.parquet"); ro = pd.read_parquet(S + "/pcache_inj/roster_weekly_2026.parquet")
i12 = inj[inj.week == 12].drop_duplicates("gsis_id", keep="last").set_index("gsis_id"); r12 = ro[ro.week == 12].drop_duplicates("gsis_id", keep="last").set_index("gsis_id").status; r11 = ro[ro.week == 11].drop_duplicates("gsis_id", keep="last").set_index("gsis_id").status
dk = json.load(open(S + "/arc_chk/dk18.json")); st = {}
for s in dk["slates"]:
    for r in s["players"]:
        if r[3] != "CPT": st.setdefault(dfs.norm_name(r[1]) + "|" + dfs.DK_TEAM.get(r[5], r[5]), (r[7], r[4], s["format"]))
rows = []; tot = 0; n = 0
for pid, x in p["players"].items():
    pts = dfs.points(x["c"], "dk"); n += 1; tot += pts
    if pid in played or pts < 5: continue
    k = st.get(dfs.norm_name(x["n"]) + "|" + x["t"]); rep = i12.report_status.get(pid) if pid in i12.index else "not listed"; prac = i12.practice_status.get(pid) if pid in i12.index else None
    rows.append((round(pts, 1), x["n"], x["p"], x["t"], "app inj: " + str(x["inj"]), "report wk12: " + str(rep), "practice: " + str(prac), "roster wk12: " + str(r12.get(pid)), "wk11: " + str(r11.get(pid)), "DraftKings status/salary: " + (repr(k[0]) + " $" + str(k[1]) + " " + k[2] if k else "not on a slate")))
rows.sort(reverse=True); print("projected players:", n, "| projected 5+ and no statistics in Week 12:", len(rows), "| their projected points:", round(sum(r[0] for r in rows), 1), "of", round(tot, 1))
for r in rows: print("  ", " | ".join(map(str, r)))
ew = w[(w.player_display_name == "Emanuel Wilson")][["week", "team", "carries", "targets", "fantasy_points_ppr"]]; print(ew.tail(6).to_string(index=False))
print("teams already played before the DraftKings file (not priced):", sorted(set(x["t"] for x in p["players"].values()) - set(k.split("|")[1] for k in st)))
