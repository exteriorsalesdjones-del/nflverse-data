"""Game scripts (owner's priority item A): how much does the way a game unfolds move each role's fantasy points away
from the projection made before it? (research; nothing in the app uses it)

Every regular-season game 2021-2026 in the research cache. For each team in each game the script is read off the
final score, from that team's side:
  controls     the team won by 10 or more          controlled   it lost by 10 or more
  shootout     margin under 10, 51+ total points   low          margin under 10, 37 or fewer total points
  close        everything else
Roles come from information available before the game (the app's projection): QB1, RB1, RB2, WR1-WR3, TE1, defense,
kicker. For each script and role: DraftKings points scored / projected ("lift"), how often the role beat its ceiling,
and who was the game's top scorer (the natural captain).
Projections are the current model's (fitted on 2023-2025, so those seasons are slightly flattered; 2026 is clean and
is reported separately).

  PROP_CACHE=<research cache> python3 research/game_scripts.py     ->  research/game_scripts_results.json
"""
import json, os, sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "refresh"))
import dfs as D  # noqa: E402

CACHE = Path(os.environ.get("PROP_CACHE", ROOT / ".data" / "research"))
SEASONS = list(range(2020, 2027))          # 2020 only feeds the first projections
WIN, HI, LO = 10, 51, 37


def script(margin, total):
    return "controls" if margin >= WIN else "controlled" if margin <= -WIN else "shootout" if total >= HI else "low" if total <= LO else "close"


def load(deep=False):
    """One row per player-game 2021-2026 with the projection, ceiling, real points, role and the team's score.
    deep=False keeps the named roles only (QB1, RB1-2, WR1-3, TE1, defense, kicker); deep=True also keeps the players
    behind them, under the last role's name and flagged `deep`."""
    model = json.loads(D.MODEL_FILE.read_text()); cv = model["yard_cv"]; dist = model["dist"]["dk"]
    games = pd.read_csv(os.environ.get("GAMES_CSV", CACHE / "games.csv")); weekly = D.read_weekly(CACHE, SEASONS)
    snaps = D.read_snaps(CACHE, SEASONS, pd.read_parquet(CACHE / "players.parquet"))
    st, d, k = D.build(weekly, games, snaps, consts=model.get("consts"))
    st = st[(st.played == 1) & (st.season >= 2021)].copy(); rows = []
    for grp in ("QB", "RB", "WRTE"):
        e = st[D.eligible(st, grp)]; pr = D.apply(model, grp, e)
        proj = [D.mean_points({c: float(v) for c, v in r.items() if c in D.COMPONENTS}, "dk", cv) for r in pr.to_dict("records")]
        rows.append(pd.DataFrame({"season": e.season.values, "week": e.week.values, "game_id": e.game_id.values, "team": e.team.values, "pid": e.pid.values, "name": e["name"].values, "pos": e.pos.values,
                                  "proj": proj, "act": e.dk.values, "touch": e.ew4_touch.fillna(0).values, "tgt": e.ew4_tgt.fillna(0).values, "starter": e.starter.values, "pf": e.pf.values, "pa": e.pa.values, "home": e.home.values}))
    sk = pd.concat(rows, ignore_index=True); sk = sk[sk.proj.notna() & sk.act.notna()]
    sk["rk"] = sk.groupby(["game_id", "team", "pos"]).proj.rank(ascending=False, method="first")
    top = sk.pos.map({"QB": 1, "RB": 2, "WR": 3, "TE": 1}); sk["deep"] = sk.rk > top
    sk["role"] = sk.pos + np.minimum(sk.rk, top).astype(int).astype(str)
    sk = sk[~((sk.pos == "QB") & sk.deep)]          # a second quarterback projected for the same game is a data quirk
    if not deep:
        sk = sk[~sk.deep]
    dd = d[(d.played == 1) & (d.season >= 2021)].copy(); dd = dd[dd.d_dst.notna()]; dd["proj"] = D.apply(model, "DST", dd)["dst"].values
    ds = pd.DataFrame({"season": dd.season, "week": dd.week, "game_id": dd.game_id, "team": dd.team, "pid": "DST:" + dd.team, "name": dd.team, "pos": "DST", "proj": dd.proj, "act": dd.dst, "pf": dd.pf, "pa": dd.pa, "home": dd.home, "role": "DST"})
    kk = k[(k.played == 1) & (k.season >= 2021) & k.k_ew.notna()].copy(); kk["proj"] = D.apply(model, "K", kk)["kpts"].values
    ks = pd.DataFrame({"season": kk.season, "week": kk.week, "game_id": kk.game_id, "team": kk.team, "pid": kk.pid, "name": kk["name"], "pos": "K", "proj": kk.proj, "act": kk.kpts, "pf": kk.pf, "pa": kk.pa, "home": kk.home, "role": "K"})
    ks = ks.sort_values("proj", ascending=False).drop_duplicates(["game_id", "team"])
    a = pd.concat([sk, ds, ks], ignore_index=True); a["margin"] = a.pf - a.pa; a["total"] = a.pf + a.pa
    a["script"] = [script(m, t) for m, t in zip(a.margin, a.total)]
    a["ceil"] = [D.curve(dist[p], max(x, 0.01))[9] if p in dist else np.nan for p, x in zip(a.pos, a.proj)]
    a["deep"] = a.deep.fillna(False).astype(bool) if "deep" in a else False
    return a, games


def main():
    a, games = load()
    tg = a.drop_duplicates(["game_id", "team"]); n_tg = len(tg)
    out = {"seasons": [2021, 2026], "team_games": int(n_tg), "rules": {"controls": f"won by {WIN}+", "controlled": f"lost by {WIN}+", "shootout": f"margin under {WIN}, {HI}+ points", "low": f"margin under {WIN}, {LO} or fewer points", "close": "the rest"},
           "how_often": {s: round(float((tg.script == s).mean()), 3) for s in ("controls", "controlled", "shootout", "low", "close")}, "lift": {}, "lift_2026": {}, "boom": {}, "n": {}, "top_scorer": {}}
    ROLES = ["QB1", "RB1", "RB2", "WR1", "WR2", "WR3", "TE1", "DST", "K"]
    for s in ("controls", "controlled", "shootout", "low", "close"):
        x = a[a.script == s]; out["lift"][s] = {}; out["lift_2026"][s] = {}; out["boom"][s] = {}; out["n"][s] = {}
        for r in ROLES:
            y = x[x.role == r]; y6 = y[y.season == 2026]
            if len(y) < 30:
                continue
            out["lift"][s][r] = round(float(y.act.mean() / y.proj.mean()), 3); out["n"][s][r] = int(len(y)); out["boom"][s][r] = round(float((y.act > y.ceil).mean()), 3)
            if len(y6) >= 15:
                out["lift_2026"][s][r] = round(float(y6.act.mean() / y6.proj.mean()), 3)
    # the game's top scorer (at captain weight every player is x1.5, so the top scorer is the best captain): role and side
    top = a.sort_values("act", ascending=False).drop_duplicates("game_id")
    g1 = a.drop_duplicates("game_id").assign(gs=lambda z: np.where(z.margin.abs() >= WIN, "one side controls", np.where(z.total >= HI, "shootout", np.where(z.total <= LO, "low", "close"))))[["game_id", "gs"]]
    top = top.merge(g1, on="game_id"); top["side"] = np.where(top.margin > 0, "winner", np.where(top.margin < 0, "loser", "tie"))
    for gs, x in top.groupby("gs"):
        c = (x.role + " (" + x.side + ")").value_counts(normalize=True).head(6)
        out["top_scorer"][gs] = {"games": int(len(x)), "by_role": {i: round(float(v), 3) for i, v in c.items()}, "from_winner": round(float((x.side == "winner").mean()), 3)}
    # how well does the line tell the script in advance? favourite by 3+ controls / is controlled
    tgm = tg.merge(games[["game_id", "spread_line", "total_line", "home_team"]], on="game_id", how="left"); tgm["fav_by"] = np.where(tgm.team == tgm.home_team, tgm.spread_line, -tgm.spread_line)
    out["line"] = {}
    for lab, m in (("favoured by 7+", tgm.fav_by >= 7), ("favoured by 3 to 6.5", (tgm.fav_by >= 3) & (tgm.fav_by < 7)), ("within 2.5 either way", tgm.fav_by.abs() < 3), ("underdog by 3 to 6.5", (tgm.fav_by <= -3) & (tgm.fav_by > -7)), ("underdog by 7+", tgm.fav_by <= -7)):
        x = tgm[m]; out["line"][lab] = {"team_games": int(len(x)), **{s: round(float((x.script == s).mean()), 3) for s in ("controls", "controlled", "shootout", "low", "close")}}
    for lab, m in (("total 48+", tgm.total_line >= 48), ("total 42.5 to 47.5", (tgm.total_line >= 42.5) & (tgm.total_line < 48)), ("total under 42.5", tgm.total_line < 42.5)):
        x = tgm[m]; out["line"][lab] = {"team_games": int(len(x)), **{s: round(float((x.script == s).mean()), 3) for s in ("shootout", "low")}}
    Path(__file__).with_name("game_scripts_results.json").write_text(json.dumps(out, indent=1))
    print("team-games", n_tg, "| how often:", out["how_often"])
    print("lift = scored / projected, by script and role (2021-2026):"); print("  " + "role".ljust(6) + "".join(s.rjust(12) for s in out["lift"]))
    for r in ROLES:
        print("  " + r.ljust(6) + "".join((f"{out['lift'][s].get(r, float('nan')):.2f} ({out['n'][s].get(r, 0)})").rjust(12) for s in out["lift"]))
    print("2026 only:"); [print("  " + r.ljust(6) + "".join((f"{out['lift_2026'][s].get(r, float('nan')):.2f}").rjust(12) for s in out["lift_2026"])) for r in ROLES]
    print("beat the ceiling (target 15%):"); [print("  " + r.ljust(6) + "".join((f"{100 * out['boom'][s].get(r, float('nan')):.0f}%").rjust(12) for s in out["boom"])) for r in ROLES]
    print("top scorer of the game:"); [print("  ", k_, v) for k_, v in out["top_scorer"].items()]
    print("what the line says in advance:"); [print("  ", k_, v) for k_, v in out["line"].items()]
    return out


if __name__ == "__main__":
    main()
