"""Fit the league-level play tables the game simulation uses, from nflverse play-by-play.

Run: python3 fit_params.py <dir with pbp_YYYY.pkl> <seasons, e.g. 2023,2024,2025> <out params.json>
Only regular-season plays of the given seasons are used, so a 2026 backtest never sees 2026 plays here.
Everything is league-wide; team strength comes from the game's market spread and total, player roles from usage shares.
"""
import json, sys
import numpy as np, pandas as pd

D, SEASONS, OUT = sys.argv[1], [int(s) for s in sys.argv[2].split(",")], sys.argv[3]
p = pd.concat([pd.read_pickle(f"{D}/pbp_{y}.pkl") for y in SEASONS], ignore_index=True)
p = p[p.season_type == "REG"].copy()
rec_pos = {}  # target position comes from a roster file when available
try:
    ro = pd.concat([pd.read_pickle(f"{D}/roster_{y}.pkl") for y in SEASONS])
    rec_pos = dict(zip(ro.gsis_id, ro.position))
except FileNotFoundError:
    pass

Q = np.linspace(0.01, 0.99, 50)
def qs(x):
    x = np.asarray(x, float); x = x[np.isfinite(x)]
    return [round(float(v), 2) for v in np.quantile(x, Q)] if len(x) else []

def logit_fit(X, y, iters=25, ridge=1e-3):
    X = np.column_stack([np.ones(len(X)), X]); b = np.zeros(X.shape[1])
    for _ in range(iters):
        z = X @ b; m = 1 / (1 + np.exp(-z)); W = m * (1 - m)
        H = X.T @ (X * W[:, None]) + ridge * np.eye(len(b)); g = X.T @ (y - m) - ridge * b
        b = b + np.linalg.solve(H, g)
    return [round(float(v), 4) for v in b]

out = {"built_from": f"nflverse play-by-play, regular season {SEASONS[0]}-{SEASONS[-1]}", "seasons": SEASONS}

# ---- 1. pass or run on a normal down (dropbacks include sacks and scrambles)
sc = p[(p.play_type.isin(["pass", "run"])) & (p.qb_kneel != 1) & (p.qb_spike != 1) & p.down.notna()].copy()
sc["is_pass"] = (sc.qb_dropback == 1).astype(float)
half_left = np.where(sc.game_seconds_remaining > 1800, sc.game_seconds_remaining - 1800, sc.game_seconds_remaining)
def pass_X(down, togo, yl, diff, game_left, half_left):
    diffc = np.clip(diff, -21, 21) / 7.0
    late = (game_left < 900).astype(float)
    return np.column_stack([
        (down == 2), (down == 3), (down == 4),
        np.log(np.clip(togo, 1, 30)), yl / 100.0, (yl <= 10),
        diffc, diffc * late, (half_left <= 120), (half_left <= 120) * diffc,
    ]).astype(float)
Xp = pass_X(sc.down.to_numpy(), sc.ydstogo.to_numpy(), sc.yardline_100.to_numpy(), sc.score_differential.fillna(0).to_numpy(),
            sc.game_seconds_remaining.to_numpy(), half_left)
out["pass_logit"] = logit_fit(Xp, sc.is_pass.to_numpy())
out["pass_logit_terms"] = ["intercept", "down2", "down3", "down4", "log_togo", "yl/100", "inside10", "diff/7 (cap 3)", "diff x 4th quarter",
                           "last 2 min of half", "last 2 min x diff"]

# ---- 2. dropback outcomes
db = sc[sc.is_pass == 1]
out["sack_rate"] = round(float(db.sack.mean()), 4)
out["scramble_rate"] = round(float(db.qb_scramble.mean()), 4)
out["sack_yards_q"] = qs(db[db.sack == 1].yards_gained)
att = db[(db.sack != 1) & (db.qb_scramble != 1) & (db.pass_attempt == 1)]
def zone(yl):
    yl = np.asarray(yl)
    return np.select([yl <= 2, yl <= 5, yl <= 10, yl <= 15, yl <= 20], ["z1_2", "z3_5", "z6_10", "z11_15", "z16_20"], "open")
att = att.assign(z=zone(att.yardline_100.to_numpy()))
out["int_rate"] = {z: round(float(g.interception.mean()), 4) for z, g in att.groupby("z")}
att = att.assign(pos=att.receiver_player_id.map(rec_pos).fillna("WR").replace({"FB": "RB", "QB": "WR"}))
att.loc[~att.pos.isin(["RB", "WR", "TE"]), "pos"] = "WR"
out["catch_rate"] = {}; out["rec_open_q"] = {}; out["rec_zone"] = {}
for pos, g in att[att.receiver_player_id.notna()].groupby("pos"):
    out["catch_rate"][pos] = {z: round(float(h.complete_pass.mean()), 4) for z, h in g.groupby("z")}
    comp = g[g.complete_pass == 1]
    out["rec_open_q"][pos] = qs(comp[comp.z == "open"].yards_gained)
    out["rec_zone"][pos] = {}
    for z, h in comp[comp.z != "open"].groupby("z"):
        td = h.pass_touchdown == 1
        out["rec_zone"][pos][z] = {"td": round(float(td.mean()), 4), "frac_q": qs((h[~td].yards_gained / h[~td].yardline_100).clip(-1, 0.99))}
out["fumble_lost_rate"] = {"carry": round(float(sc[sc.is_pass == 0].fumble_lost.mean()), 4),
                           "catch": round(float(att[att.complete_pass == 1].fumble_lost.mean()), 4)}
scr = db[db.qb_scramble == 1]
out["scramble_open_q"] = qs(scr[scr.yardline_100 > 20].yards_gained)
out["scramble_zone"] = {}
for z, h in scr.assign(z=zone(scr.yardline_100.to_numpy())).groupby("z"):
    if z == "open": continue
    td = h.rush_touchdown == 1
    out["scramble_zone"][z] = {"td": round(float(td.mean()), 4), "frac_q": qs((h[~td].yards_gained / h[~td].yardline_100).clip(-1, 0.99))}

# ---- 3. designed runs by carrier position
ru = sc[(sc.is_pass == 0)].copy()
ru["pos"] = ru.rusher_player_id.map(rec_pos).fillna("RB").replace({"FB": "RB", "TE": "WR"})
ru.loc[~ru.pos.isin(["RB", "QB", "WR"]), "pos"] = "RB"
ru["z"] = zone(ru.yardline_100.to_numpy())
out["rush_open_q"] = {}; out["rush_zone"] = {}
for pos, g in ru.groupby("pos"):
    out["rush_open_q"][pos] = qs(g[g.z == "open"].yards_gained)
    out["rush_zone"][pos] = {}
    for z, h in g[g.z != "open"].groupby("z"):
        td = h.rush_touchdown == 1
        out["rush_zone"][pos][z] = {"td": round(float(td.mean()), 4), "n": int(len(h)), "frac_q": qs((h[~td].yards_gained / h[~td].yardline_100).clip(-1, 0.99))}

# ---- 4. seconds a play takes (to the next snap in the same half)
s2 = p[p.play_type.isin(["pass", "run", "punt", "field_goal", "no_play"])].copy().sort_values(["game_id", "play_id"])
s2["half"] = np.where(s2.game_seconds_remaining > 1800, 1, 2)
s2["nxt"] = s2.groupby(["game_id", "half"]).game_seconds_remaining.shift(-1)
s2["dt"] = (s2.game_seconds_remaining - s2.nxt).clip(0, 60)
s2 = s2[s2.dt.notna() & s2.play_type.isin(["pass", "run"])]
s2["two"] = np.where(s2.game_seconds_remaining > 1800, s2.game_seconds_remaining - 1800, s2.game_seconds_remaining) <= 120
s2["cls"] = np.select([s2.sack == 1, s2.qb_scramble == 1, s2.incomplete_pass == 1, s2.complete_pass == 1, s2.interception == 1],
                      ["sack", "scramble", "incomplete", "complete", "int"], "run")
out["seconds"] = {}
for (c, two), g in s2[(s2.touchdown != 1)].groupby(["cls", "two"]):
    out["seconds"][f"{c}{'_2min' if two else ''}"] = round(float(g.dt.mean()), 1)

# ---- 5. fourth down: go / field goal / punt, by field position and distance (not in the last 5 minutes)
f4 = p[(p.down == 4) & p.play_type.isin(["pass", "run", "punt", "field_goal"]) & (p.game_seconds_remaining > 300)].copy()
f4["act"] = np.select([f4.play_type == "punt", f4.play_type == "field_goal"], ["punt", "fg"], "go")
f4["ylb"] = (np.clip(f4.yardline_100, 1, 99) - 1) // 5
f4["tb"] = np.select([f4.ydstogo <= 1, f4.ydstogo <= 3, f4.ydstogo <= 6], [0, 1, 2], 3)
tab = {}
for (ylb, tb), g in f4.groupby(["ylb", "tb"]):
    c = g.act.value_counts()
    n = len(g) + 3.0  # light smoothing
    tab[f"{int(ylb)}_{int(tb)}"] = [round((c.get("go", 0) + 1) / n, 3), round((c.get("fg", 0) + 1) / n, 3), round((c.get("punt", 0) + 1) / n, 3)]
out["fourth"] = tab

# ---- 6. field goals and extra points
fg = p[(p.play_type == "field_goal") & p.kick_distance.notna()]
out["fg_logit"] = logit_fit(np.column_stack([(fg.kick_distance.to_numpy() - 40) / 10.0]), (fg.field_goal_result == "made").to_numpy(float))
xp = p[p.play_type == "extra_point"]
out["xp_rate"] = round(float((xp.extra_point_result == "good").mean()), 4)

# ---- 7. punts: where the receiving team starts, by where the punt was from
pu = p.sort_values(["game_id", "play_id"]).copy()
pu["nxt_yl"] = pu.groupby("game_id").yardline_100.shift(-1)
pu["nxt_pos"] = pu.groupby("game_id").posteam.shift(-1)
pu = pu[(pu.play_type == "punt") & (pu.nxt_pos != pu.posteam) & pu.nxt_yl.notna() & (pu.return_touchdown != 1)]
pu["ylb"] = (np.clip(pu.yardline_100, 1, 99) - 1) // 10
out["punt_start_q"] = {str(int(b)): qs(g.nxt_yl) for b, g in pu.groupby("ylb")}

# ---- 8. kickoffs: where the receiving team starts (newest season only: kickoff rules changed in 2024-2025)
ko = p[p.season == SEASONS[-1]].sort_values(["game_id", "play_id"]).copy()
ko["nxt_yl"] = ko.groupby("game_id").yardline_100.shift(-1)
ko["nxt_pos"] = ko.groupby("game_id").posteam.shift(-1)
kk = ko[(ko.play_type == "kickoff") & ko.nxt_yl.notna()]
out["kick_start_q"] = qs(kk[(kk.nxt_pos == kk.posteam) & (kk.return_touchdown != 1)].nxt_yl)
out["kick_return_td"] = round(float((p[p.play_type == "kickoff"].return_touchdown == 1).mean()), 4)
out["punt_return_td"] = round(float((p[p.play_type == "punt"].return_touchdown == 1).mean()), 4)
# defensive touchdowns on turnovers
ints = p[p.interception == 1]; fl = p[p.fumble_lost == 1]
out["pick_six"] = round(float((ints.return_touchdown == 1).mean()), 4)
out["fumble_td"] = round(float((fl.return_touchdown == 1).mean()), 4)

# ---- 9. league totals for checking the simulation
g = p.groupby("game_id").agg(home=("total_home_score", "max"), away=("total_away_score", "max"))
out["check"] = {"points_per_team": round(float((g.home.mean() + g.away.mean()) / 2), 2),
                "plays_per_team": round(float(len(sc) / p.game_id.nunique() / 2), 1),
                "pass_rate": round(float(sc.is_pass.mean()), 3),
                "off_td_per_team": round(float(((p.pass_touchdown == 1) | (p.rush_touchdown == 1)).sum() / p.game_id.nunique() / 2), 2)}
json.dump(out, open(OUT, "w"), indent=1)
print(json.dumps(out["check"]), out["sack_rate"], out["scramble_rate"], out["xp_rate"], out["fg_logit"], out["seconds"])
