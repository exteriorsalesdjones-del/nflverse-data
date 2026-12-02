"""The learning loop (owner's priority item C): what must "several weeks agree" mean before a setting changes?
(research; nothing in the app uses it)

Input: one record per game 2021-2026 from research/showdown_rules.js (PER_GAME=<file>): for four settings whose true
value is known from the whole history, the real-points difference each game (or each affected lineup) would have shown.
  good:  a set spread over the scripts (+3.4 a game); at most one running back per team (+1.2 a lineup)
  bad:   no defense beside the opposing quarterback at captain (-1.4 a lineup); captain by ceiling (-1.3 a game)
The loop is replayed week by week under several decision rules, at two scales:
  every game   - the app replays its settings on every archived single-game slate of the week (about 14 a week)
  one contest  - only one game a week is looked at (the contest the owner recorded)
For each rule: how often it says "adopt" for the good settings (should be often) and for the bad ones (should be
almost never). Also the naive version: change a setting because of what the WINNING lineup looked like.

  python3 research/learning_loop.py <per_game.json>      ->  research/learning_loop_results.json
"""
import json, sys
from pathlib import Path

import numpy as np

rng = np.random.default_rng(20261202)
SETTINGS = {"script set (truly good)": ("set", True), "one back per team (truly good)": ("b2", True), "no defense vs quarterback captain (truly bad)": ("b1", False), "captain by ceiling (truly bad)": ("b3", False)}


def obs(rec, key):
    v = rec.get(key)
    return [] if v is None else (list(v) if isinstance(v, list) else [v])


def rules(weeks):
    """weeks: list (oldest first) of lists of observations. -> {rule: adopt?} or None when a rule has too little to look at."""
    out = {}
    means = [np.mean(w) if len(w) else None for w in weeks]

    def agree(k, m):
        last = [x for x in means[-k:]]
        if len(last) < k or sum(x is not None for x in last) < m:
            return False
        return sum(1 for x in last if x is not None and x > 0) >= m

    def interval(k):
        pool = [x for w in weeks[-k:] for x in w]
        if len(weeks) < k or len(pool) < 8:
            return False
        a = np.array(pool); return a.mean() - 1.645 * a.std(ddof=1) / np.sqrt(len(a)) > 0

    out["3 of the last 4 weeks better"] = agree(4, 3)
    out["4 of the last 4 weeks better"] = agree(4, 4)
    out["5 of the last 6 weeks better"] = agree(6, 5)
    out["last 4 weeks pooled: likely range above zero"] = interval(4)
    out["3 of 4 weeks better AND the 4-week range above zero"] = agree(4, 3) and interval(4)
    out["5 of 6 weeks better AND the 6-week range above zero"] = agree(6, 5) and interval(6)
    out["6 of 8 weeks better AND the 8-week range above zero"] = agree(8, 6) and interval(8)
    return out


def replay(by_week, key, one, draws):
    """Share of week-positions at which each rule says adopt."""
    keys = sorted(by_week); tot = {}; n = 0
    for _ in range(draws):
        series = []
        for k in keys:
            games = by_week[k]
            if one:
                games = [games[rng.integers(len(games))]]
            series.append([x for g in games for x in obs(g, key)])
        for t in range(8, len(series) + 1):
            r = rules(series[:t]); n += 1
            for name, v in r.items():
                tot[name] = tot.get(name, 0) + bool(v)
    return {name: round(v / n, 3) for name, v in tot.items()}


def main(path):
    recs = json.loads(Path(path).read_text()); by_week = {}
    for r in recs:
        by_week.setdefault((r["season"], r["week"]), []).append(r)
    out = {"games": len(recs), "weeks": len(by_week), "truth": {}, "every_game": {}, "one_contest": {}}
    for name, (key, good) in SETTINGS.items():
        allv = np.array([x for r in recs for x in obs(r, key)]); out["truth"][name] = {"mean": round(float(allv.mean()), 2), "n": int(len(allv)), "share_of_weeks_better": round(float(np.mean([np.mean([x for g in gs for x in obs(g, key)] or [0]) > 0 for gs in by_week.values()])), 3)}
        out["every_game"][name] = replay(by_week, key, False, 1); out["one_contest"][name] = replay(by_week, key, True, 60)
    # the naive loop: read the setting off the winning lineup of the one contest recorded each week
    keys = sorted(by_week); two = []; cpt = []
    for _ in range(400):
        pick = [by_week[k][rng.integers(len(by_week[k]))] for k in keys]
        tb = np.array([p["win"]["two_backs"] for p in pick]); rb = np.array([p["win"]["cpt_role"] in ("RB1", "RB2") for p in pick])
        two.append(np.mean([tb[t - 4:t].sum() >= 2 for t in range(4, len(tb) + 1)])); cpt.append(np.mean([rb[t - 4:t].sum() >= 3 for t in range(4, len(rb) + 1)]))
    out["naive_from_winners"] = {"winner_had_two_backs_one_team": round(float(np.mean([r["win"]["two_backs"] for r in recs])), 3),
                                 "would_drop_the_one_back_rule (winner had two backs in 2+ of the last 4 contests)": round(float(np.mean(two)), 3),
                                 "winner_captain_was_a_running_back": round(float(np.mean([r["win"]["cpt_role"] in ("RB1", "RB2") for r in recs])), 3),
                                 "would_force_a_running_back_captain (3+ of the last 4 winners)": round(float(np.mean(cpt)), 3)}
    out["winner_vs_ours"] = {"our_best_of_five_share_of_the_best_possible": round(float(np.mean([r["our_best"] / r["best"] for r in recs])), 3)}
    Path(__file__).with_name("learning_loop_results.json").write_text(json.dumps(out, indent=1))
    print(len(recs), "games,", len(by_week), "weeks"); print("truth:", json.dumps(out["truth"]))
    for scale in ("every_game", "one_contest"):
        print(f"\n{scale}: share of weeks at which the rule says ADOPT"); names = list(next(iter(out[scale].values())))
        print("  " + "rule".ljust(52) + "".join(n.split(" (")[0][:22].rjust(24) for n in SETTINGS))
        for rn in names:
            print("  " + rn.ljust(52) + "".join(f"{100 * out[scale][s][rn]:.0f}%".rjust(24) for s in SETTINGS))
    print("\nnaive loop:", json.dumps(out["naive_from_winners"], indent=1)); print(out["winner_vs_ours"])


if __name__ == "__main__":
    main(sys.argv[1])
