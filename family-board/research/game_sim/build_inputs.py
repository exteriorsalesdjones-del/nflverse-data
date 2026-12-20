"""Build the 2026 backtest inputs for the game simulation: one row per finished 2026 game with the closing market
lines and prices, each player's usage shares from earlier games only (2026 weeks before the game, 2025 at half weight,
as the app does), the app's own pregame touchdown chance (data/predictions.json), and what actually happened.

Run: python3 build_inputs.py <data dir> <predictions.json> <out.json>
Data dir holds pbp_2025.pkl, pbp_2026.pkl, roster_2026.pkl, stats_2026.csv.gz, games.csv (all nflverse, public).
A player counts as active if he has a stat line that week (nflverse weekly stats); others are left out, the same as a
void leg. That uses who played, which the app only knows from inactive lists about 90 minutes before kickoff.
"""
import json, sys
import numpy as np, pandas as pd

D, PRED, OUT = sys.argv[1:4]
pred = json.load(open(PRED))
pbp = pd.concat([pd.read_pickle(f"{D}/pbp_2025.pkl"), pd.read_pickle(f"{D}/pbp_2026.pkl")], ignore_index=True)
pbp = pbp[pbp.season_type == "REG"]
ro = pd.read_pickle(f"{D}/roster_2026.pkl"); pos_of = dict(zip(ro.gsis_id, ro.position))
ro25 = pd.read_pickle(f"{D}/roster_2025.pkl")
for k, v in zip(ro25.gsis_id, ro25.position): pos_of.setdefault(k, v)
st = pd.read_csv(f"{D}/stats_2026.csv.gz", low_memory=False); st = st[st.season_type == "REG"]
games = pd.read_csv(f"{D}/games.csv"); games = games[(games.season == 2026) & (games.game_type == "REG") & games.home_score.notna()]

pl = pbp[pbp.play_type.isin(["run", "pass"]) & (pbp.qb_kneel != 1) & (pbp.qb_spike != 1)].copy()
pl["w"] = np.where(pl.season == 2026, 1.0, 0.5)
pl["key"] = pl.season * 100 + pl.week
des = pl[(pl.play_type == "run") & (pl.qb_scramble != 1) & pl.rusher_player_id.notna()]
tgt = pl[(pl.pass_attempt == 1) & (pl.sack != 1) & pl.receiver_player_id.notna()]
drop = pl[(pl.qb_dropback == 1) & pl.passer_player_id.notna()]
def counts(df, col, flag=None):
    d = df if flag is None else df[flag(df)]
    return d.groupby(["key", "posteam", col]).size().rename("n").reset_index()
C = {"carry": counts(des, "rusher_player_id"), "i5": counts(des, "rusher_player_id", lambda d: d.yardline_100 <= 5),
     "target": counts(tgt, "receiver_player_id"), "ez": counts(tgt, "receiver_player_id", lambda d: d.air_yards >= d.yardline_100),
     "pass": counts(drop, "passer_player_id")}
TT = {"carry": des.groupby(["key", "posteam"]).size(), "i5": des[des.yardline_100 <= 5].groupby(["key", "posteam"]).size(),
      "target": tgt.groupby(["key", "posteam"]).size(), "ez": tgt[tgt.air_yards >= tgt.yardline_100].groupby(["key", "posteam"]).size(),
      "pass": drop.groupby(["key", "posteam"]).size()}
for k in C: C[k].columns = ["key", "team", "pid", "n"]
# games each player took part in, per team (any carry, target or dropback)
inv = pd.concat([C[k][["key", "team", "pid"]] for k in ("carry", "target", "pass")]).drop_duplicates()

def shares(pid, team, before_key):
    g = inv[(inv.pid == pid) & (inv.team == team) & (inv.key < before_key)].key.unique()
    if not len(g): return None
    out = {"games": int(len(g))}
    wts = np.where(g >= 202600, 1.0, 0.5)
    for k in C:
        c = C[k]; mine = c[(c.pid == pid) & (c.team == team) & c.key.isin(g)].set_index("key").n
        tot = TT[k].reindex([(x, team) for x in g]).fillna(0).to_numpy()
        num = float(sum(mine.get(x, 0) * w for x, w in zip(g, wts))); den = float((tot * wts).sum())
        out[k] = round(num / den, 4) if den > 0 else 0.0
    return out

def fair2(a, b):
    def imp(o): return 100 / (o + 100) if o > 0 else -o / (-o + 100)
    if pd.isna(a) or pd.isna(b): return None
    x, y = imp(a), imp(b); return round(x / (x + y), 4)

rows = []
for _, g in games.iterrows():
    gid = g.game_id
    if gid not in pred: continue
    wk = int(g.week); key = 202600 + wk
    sw = st[st.week == wk]
    teams = {}
    for side, team in (("home", g.home_team), ("away", g.away_team)):
        ts = sw[sw.team == team].set_index("player_id")
        plist = []
        for pid, rec in pred[gid].items():
            if pid not in ts.index: continue  # did not play: leg would be void
            r = ts.loc[pid]
            if isinstance(r, pd.DataFrame): r = r.iloc[0]
            sh = shares(pid, team, key) or {"games": 0, "carry": 0, "i5": 0, "target": 0, "ez": 0, "pass": 0}
            plist.append({"id": pid, "name": r.player_display_name, "pos": pos_of.get(pid, r.position), "p_app": rec.get("p"), **sh,
                          "td": int((r.rushing_tds or 0) + (r.receiving_tds or 0) > 0), "td2": int((r.rushing_tds or 0) + (r.receiving_tds or 0) > 1),
                          "rush_yds": float(r.rushing_yards or 0), "rec_yds": float(r.receiving_yards or 0), "rec": float(r.receptions or 0),
                          "pass_yds": float(r.passing_yards or 0)})
        qb_id = g[f"{side}_qb_id"]
        if not any(p["id"] == qb_id for p in plist) and isinstance(qb_id, str):
            sh = shares(qb_id, team, key) or {"games": 0, "carry": 0.1, "i5": 0.05, "target": 0, "ez": 0, "pass": 1}
            plist.append({"id": qb_id, "name": g[f"{side}_qb_name"], "pos": "QB", "p_app": None, **sh, "td": None, "td2": None,
                          "rush_yds": None, "rec_yds": None, "rec": None, "pass_yds": None})
        for p in plist:
            if p["id"] == qb_id: p["pos"] = "QB"; p["pass"] = max(p.get("pass", 0), 0.9)
        teams[side] = {"team": team, "players": plist}
    rows.append({"game_id": gid, "week": wk, "home": teams["home"], "away": teams["away"],
                 "spread_line": float(g.spread_line), "total_line": float(g.total_line),
                 "p_over": fair2(g.over_odds, g.under_odds), "p_home_cover": fair2(g.home_spread_odds, g.away_spread_odds),
                 "p_home_win": fair2(g.home_moneyline, g.away_moneyline),
                 "home_score": int(g.home_score), "away_score": int(g.away_score)})
    print(gid, len(teams["home"]["players"]), len(teams["away"]["players"]), flush=True)
json.dump(rows, open(OUT, "w"))
print("games", len(rows))
