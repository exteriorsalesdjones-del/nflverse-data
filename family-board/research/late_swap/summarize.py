# Pools the late swap replay files: python3 summarize.py r_*.json > late_swap_results.json
import json, sys, statistics as st
files = sys.argv[1:]; R = [json.load(open(f)) for f in files]
arms = ["none", "fix", "one", "reopt", "chase", "ceiling"]
out = {"slates": [], "real": {}, "sim": {}}
def q(a, p): a = sorted(a); return a[min(len(a) - 1, int(p * len(a)))]
for o in R:
    out["slates"].append({"sid": o["sid"], "label": o["label"], "week": o["week"], "swap_at": o["now"], "late_games": o["lateGames"], "news": o["news"], "best_possible": o["best"]})
for a in arms:
    rb, ra, d_b, d_a, win, lose, ch, top, dup = [], [], [], [], 0, 0, [], [], []
    sb, sa, h90, h95, h99 = [], [], [], [], []
    for o in R:
        for x, n in zip(o["real"][a], o["real"]["none"]):
            rb.append(x["bestLineup"]); ra.append(x["avg"]); d_b.append(x["bestLineup"] - n["bestLineup"]); d_a.append(x["avg"] - n["avg"])
            win += x["bestLineup"] > n["bestLineup"] + 1e-6; lose += x["bestLineup"] < n["bestLineup"] - 1e-6; ch.append(x["changed"]); top.append(x["topLate"]); dup.append(x["dupes"])
        for x, n in zip(o["sim"][a], o["sim"]["none"]):
            sb.append(x["best"]); sa.append(x["avg"]); nb = n["bests"]; t90, t95, t99 = q(nb, .90), q(nb, .95), q(nb, .99)
            h90.append(sum(b >= t90 for b in x["bests"]) / len(x["bests"])); h95.append(sum(b >= t95 for b in x["bests"]) / len(x["bests"])); h99.append(sum(b >= t99 for b in x["bests"]) / len(x["bests"]))
    out["real"][a] = {"runs": len(rb), "best_lineup": round(st.mean(rb), 2), "avg_lineup": round(st.mean(ra), 2), "best_vs_none": round(st.mean(d_b), 2), "avg_vs_none": round(st.mean(d_a), 2),
                      "best_higher": win, "best_lower": lose, "lineups_changed": round(st.mean(ch), 1), "top_late_share": round(st.mean(top), 2), "duplicates": sum(dup)}
    out["sim"][a] = {"runs": len(sb), "best_lineup": round(st.mean(sb), 2), "avg_lineup": round(st.mean(sa), 2), "reach_none_p90": round(st.mean(h90), 3), "reach_none_p95": round(st.mean(h95), 3), "reach_none_p99": round(st.mean(h99), 3)}
print(json.dumps(out, indent=1))
