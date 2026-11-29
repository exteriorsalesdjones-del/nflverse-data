"""Which free data predicts the main player-prop stats?  (Nov 29 2026)

THIS IS A TEST OF PREDICTING THE STAT, NOT A BETTING BACKTEST. No sportsbook line or price is used anywhere, so nothing
here says a bet would have won money. It answers a narrower question that has to be settled first: starting from a
player's own usage, does each extra level of research (the defense against his position, his role, the full matchup)
make the forecast of his receptions / yards / attempts / touchdown measurably better on games the model has not seen?

Data: free nflverse files (weekly player stats 2020-2026, play-by-play, snap counts, participation 2021-2025, schedule
with closing game lines and weather). 2021 is warm-up history, models are fitted from 2022.
Walk-forward: each test season is predicted by a model fitted only on earlier seasons. 2023-2025 are the development
seasons; 2026 (through the latest finished week) is the final holdout, run with the same frozen settings.
Every feature of a game is built only from games before it (plus what is public before kickoff: the game line, who is
inactive, the starting quarterback). Uncertainty: games are resampled (players in one game move together).

  PROP_CACHE=<dir with the nflverse files> python3 research/prop_factors.py            # writes prop_factors_results.json
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("PROP_CACHE", ROOT / ".data" / "prop_cache"))
OUT = Path(__file__).with_name("prop_factors_results.json")
WARM, TRAIN0, DEV, HOLD = 2021, 2022, [2023, 2024, 2025], 2026
CONST_TO = 2022                     # league constants (shrink targets) come from seasons up to here only
SKILL = ["QB", "RB", "WR", "TE"]
rng = np.random.default_rng(20261129)


# ------------------------------------------------------------------------------------------------------------- helpers
def prev_ewm(df, key, col, hl):
    return df.groupby(key, sort=False)[col].transform(lambda x: x.shift(1).ewm(halflife=hl, min_periods=1).mean())


def prev_roll(df, key, col, n):
    return df.groupby(key, sort=False)[col].transform(lambda x: x.shift(1).rolling(n, min_periods=1).mean())


def prev_sum(df, key, col):
    return df.groupby(key, sort=False)[col].transform(lambda x: x.shift(1).fillna(0).cumsum())


def vacated(df, share_col, key="pid"):
    """Per (team, season, week): the trailing share held by players who played for this team in one of its last three
    games and are not playing today. Known before kickoff once inactives are announced."""
    out = {}
    for (team, season), g in df.groupby(["team", "season"], sort=False):
        last = {}; wks = sorted(g.week.unique())
        for i, w in enumerate(wks):
            cur = g[g.week == w]; here = set(cur[key]); lo = wks[max(0, i - 3)]
            out[(team, season, w)] = float(sum(s for p, (lw, s) in last.items() if lw >= lo and p not in here)) if i else 0.0
            for p, s in zip(cur[key], cur[share_col]):
                if s == s:
                    last[p] = (w, s)
    return out


# ---------------------------------------------------------------------------------------------------------- data build
def build() -> pd.DataFrame:
    games = pd.read_csv(CACHE / "games.csv")
    games = games[(games.game_type == "REG") & games.season.between(2020, HOLD) & games.result.notna()]
    h = games.assign(team=games.home_team, opp=games.away_team, home=1, spread_t=games.spread_line, rest=games.home_rest)
    a = games.assign(team=games.away_team, opp=games.home_team, home=0, spread_t=-games.spread_line, rest=games.away_rest)
    tg = pd.concat([h, a])[["game_id", "season", "week", "team", "opp", "home", "spread_t", "total_line", "roof", "temp", "wind", "rest"]].copy()
    tg["implied"] = tg.total_line / 2 + tg.spread_t / 2
    tg["dome"] = tg.roof.isin(["dome", "closed"]).astype(int)
    tg["wind_miss"] = ((tg.dome == 0) & tg.wind.isna()).astype(int)
    tg["wind_f"] = np.where(tg.dome == 1, 0.0, tg.wind); tg["wind_f"] = tg.wind_f.fillna(tg.wind_f.median())
    tg["temp_f"] = np.where(tg.dome == 1, 70.0, tg.temp); tg["temp_f"] = tg.temp_f.fillna(tg.temp_f.median())

    # ---- weekly player stats (official), skill positions
    keep = {"player_id": "pid", "player_display_name": "name", "position": "pos", "season": "season", "week": "week", "team": "team",
            "attempts": "att", "passing_yards": "pass_yds", "carries": "car", "rushing_yards": "rush_yds", "rushing_tds": "rtd",
            "receptions": "rec", "targets": "tgt", "receiving_yards": "rec_yds", "receiving_tds": "ctd", "receiving_air_yards": "air"}
    st = []
    for y in range(2020, HOLD + 1):
        d = pd.read_parquet(CACHE / f"stats_player_week_{y}.parquet")
        d = d[(d.season_type == "REG") & d.position.isin(SKILL)]
        st.append(d[list(keep)].rename(columns=keep))
    st = pd.concat(st, ignore_index=True)
    num = ["att", "pass_yds", "car", "rush_yds", "rtd", "rec", "tgt", "rec_yds", "ctd", "air"]
    st[num] = st[num].apply(pd.to_numeric, errors="coerce").fillna(0.0)

    # ---- snap counts: snap share, and players who played without a stat line (zeros, not missing)
    players = pd.read_parquet(CACHE / "players.parquet")
    pmap = players.dropna(subset=["pfr_id", "gsis_id"]).drop_duplicates("pfr_id").set_index("pfr_id")["gsis_id"]
    sn = pd.concat([pd.read_parquet(CACHE / f"snap_counts_{y}.parquet") for y in range(WARM, HOLD + 1)], ignore_index=True)
    sn = sn[sn.game_type == "REG"].copy(); sn["pid"] = sn.pfr_player_id.map(pmap)
    off = sn[(sn.offense_snaps.fillna(0) > 0) & sn.pid.notna() & sn.position.isin(SKILL)]
    have = set(zip(st.pid, st.season, st.week))
    add = off[[k not in have for k in zip(off.pid, off.season, off.week)]]
    add = pd.DataFrame({"pid": add.pid, "name": add.player, "pos": add.position, "season": add.season, "week": add.week, "team": add.team})
    st = pd.concat([st, add], ignore_index=True); st[num] = st[num].fillna(0.0)
    st = st.merge(off[["pid", "season", "week", "offense_pct"]].drop_duplicates(["pid", "season", "week"]), on=["pid", "season", "week"], how="left")
    st = st.rename(columns={"offense_pct": "snap"})
    st = st.merge(tg, on=["season", "week", "team"], how="inner").drop_duplicates(["pid", "season", "week"])
    st["td"] = st.rtd + st.ctd; st["td1"] = (st.td >= 1).astype(float); st["touch"] = st.tgt + st.car

    # ---- play-by-play: team volume, pass rush, starters, target depth, red zone
    cols = ["game_id", "play_id", "season", "week", "season_type", "posteam", "defteam", "play_type", "rush_attempt", "qb_dropback", "sack", "qb_hit",
            "complete_pass", "incomplete_pass", "interception", "air_yards", "receiving_yards", "receiver_player_id", "rusher_player_id",
            "passer_player_id", "pass_oe", "two_point_attempt", "yardline_100"]
    pbp = pd.concat([pd.read_parquet(CACHE / f"play_by_play_{y}.parquet", columns=cols) for y in range(WARM, HOLD + 1)], ignore_index=True)
    pl = pbp[(pbp.season_type == "REG") & pbp.play_type.isin(["pass", "run"]) & (pbp.two_point_attempt != 1)].copy()
    pl["patt"] = pl[["complete_pass", "incomplete_pass", "interception"]].fillna(0).sum(axis=1).clip(0, 1)
    pl["press"] = ((pl.sack.fillna(0) + pl.qb_hit.fillna(0)) > 0).astype(float)
    tm = pl.groupby(["season", "week", "posteam", "defteam"]).agg(plays=("play_id", "size"), dropbacks=("qb_dropback", "sum"), rushes=("rush_attempt", "sum"),
                                                                   patt=("patt", "sum"), press=("press", "sum"), proe=("pass_oe", "mean")).reset_index()
    tm["press_rate"] = tm.press / tm.dropbacks.clip(lower=1); tm["proe"] = tm.proe.fillna(0) / 100
    tm = tm.rename(columns={"posteam": "team", "defteam": "opp"})
    tm = tm.sort_values(["team", "season", "week"])
    for c in ["plays", "patt", "rushes", "proe", "press_rate"]:
        tm[f"t_{c}"] = prev_ewm(tm, "team", c, 6)
    dm = tm.sort_values(["opp", "season", "week"]).copy()
    for c in ["plays", "patt", "rushes", "proe", "press_rate"]:
        dm[f"d_{c}"] = prev_ewm(dm, "opp", c, 6)
    st = st.merge(tm[["season", "week", "team", "t_plays", "t_patt", "t_rushes", "t_proe", "t_press_rate", "rushes", "patt"]].rename(columns={"rushes": "team_rushes", "patt": "team_patt"}),
                  on=["season", "week", "team"], how="left")
    st = st.merge(dm[["season", "week", "opp", "d_plays", "d_patt", "d_rushes", "d_proe", "d_press_rate"]], on=["season", "week", "opp"], how="left")
    # the opponent's own offense (pace of the other side)
    st = st.merge(tm[["season", "week", "team", "t_plays"]].rename(columns={"team": "opp", "t_plays": "o_plays"}), on=["season", "week", "opp"], how="left")
    # starting quarterback: the first passer of the game for each team (public before kickoff)
    db = pl[(pl.qb_dropback == 1) & pl.passer_player_id.notna()].sort_values(["game_id", "play_id"])
    starter = db.groupby(["season", "week", "posteam"]).passer_player_id.first().reset_index().rename(columns={"posteam": "team", "passer_player_id": "qb"})
    starter = starter.sort_values(["team", "season", "week"]); starter["qb_change"] = (starter.groupby("team").qb.shift(1) != starter.qb).astype(float)
    starter.loc[starter.groupby("team").cumcount() == 0, "qb_change"] = 0.0
    st = st.merge(starter, on=["season", "week", "team"], how="left"); st["is_starter"] = (st.pid == st.qb).astype(int)
    # target depth (air yards): short under 10, middle 10-19, deep 20+
    tgts = pl[(pl.play_type == "pass") & pl.receiver_player_id.notna() & (pl.sack.fillna(0) != 1)].copy()
    tgts["b"] = np.where(tgts.air_yards.fillna(0) < 10, "s", np.where(tgts.air_yards < 20, "m", "d")); tgts["ry"] = tgts.receiving_yards.fillna(0)
    pb = tgts.groupby(["season", "week", "receiver_player_id", "b"]).size().unstack(fill_value=0).reset_index().rename(columns={"receiver_player_id": "pid", "s": "tb_s", "m": "tb_m", "d": "tb_d"})
    st = st.merge(pb, on=["season", "week", "pid"], how="left"); st[["tb_s", "tb_m", "tb_d"]] = st[["tb_s", "tb_m", "tb_d"]].fillna(0)
    defb = tgts.groupby(["season", "week", "defteam", "b"]).agg(t=("ry", "size"), y=("ry", "sum")).unstack(fill_value=0)
    defb.columns = [f"{a}_{b}" for a, b in defb.columns]; defb = defb.reset_index().rename(columns={"defteam": "opp"}).sort_values(["opp", "season", "week"])
    base = defb[defb.season <= CONST_TO]; K = 3
    for b in "smd":
        et = prev_ewm(defb, "opp", f"t_{b}", 8); ey = prev_ewm(defb, "opp", f"y_{b}", 8); Lt, Ly = base[f"t_{b}"].mean(), base[f"y_{b}"].mean()
        defb[f"dypt_{b}"] = np.log(((ey.fillna(Ly) * 8 + K * Ly) / (et.fillna(Lt) * 8 + K * Lt)) / (Ly / Lt)); defb[f"et_{b}"] = et.fillna(Lt) * 8 + K * Lt
    tot = defb[["et_s", "et_m", "et_d"]].sum(axis=1); Ltot = sum(base[f"t_{b}"].mean() for b in "smd")
    for b in "smd":
        defb[f"dtsh_{b}"] = np.log((defb[f"et_{b}"] / tot) / (base[f"t_{b}"].mean() / Ltot))
    st = st.merge(defb[["season", "week", "opp"] + [f"dypt_{b}" for b in "smd"] + [f"dtsh_{b}" for b in "smd"]], on=["season", "week", "opp"], how="left")
    # red zone and goal line
    rz = tgts.assign(t20=(tgts.yardline_100 <= 20).astype(int), t10=(tgts.yardline_100 <= 10).astype(int)).groupby(["season", "week", "receiver_player_id"])[["t20", "t10"]].sum().reset_index().rename(columns={"receiver_player_id": "pid"})
    ru = pl[(pl.rush_attempt == 1) & pl.rusher_player_id.notna()]
    rr = ru.assign(c20=(ru.yardline_100 <= 20).astype(int), c5=(ru.yardline_100 <= 5).astype(int)).groupby(["season", "week", "rusher_player_id"])[["c20", "c5"]].sum().reset_index().rename(columns={"rusher_player_id": "pid"})
    st = st.merge(rz, on=["season", "week", "pid"], how="left").merge(rr, on=["season", "week", "pid"], how="left")
    st[["t20", "t10", "c20", "c5"]] = st[["t20", "t10", "c20", "c5"]].fillna(0); st["rz"] = st.t20 + st.c20; st["gl"] = st.t10 + st.c5

    # ---- participation (2021-2025 only; not published during a season): routes and man / zone coverage
    part_rows, man_rows = [], []
    for y in range(WARM, HOLD):
        f = CACHE / f"pbp_participation_{y}.parquet"
        if not f.exists():
            continue
        pt = pd.read_parquet(f, columns=["nflverse_game_id", "play_id", "offense_players", "defense_man_zone_type"])
        d = pl[(pl.season == y) & (pl.qb_dropback == 1)][["game_id", "play_id", "season", "week", "posteam", "defteam", "receiver_player_id", "receiving_yards"]]
        m = d.merge(pt, left_on=["game_id", "play_id"], right_on=["nflverse_game_id", "play_id"]); m = m[m.offense_players.fillna("") != ""]
        m["man"] = (m.defense_man_zone_type == "MAN_COVERAGE").astype(int); m["zone"] = (m.defense_man_zone_type == "ZONE_COVERAGE").astype(int)
        man_rows.append(m.groupby(["season", "week", "defteam"]).agg(man=("man", "sum"), zone=("zone", "sum")).reset_index())
        tdb = m.groupby(["season", "week", "posteam"]).size().rename("team_db").reset_index()
        ex = m.assign(pid=m.offense_players.str.split(";")).explode("pid")
        ex["tg"] = (ex.pid == ex.receiver_player_id).astype(int); ex["yd"] = np.where(ex.tg == 1, ex.receiving_yards.fillna(0), 0.0)
        for k in ("man", "zone"):
            ex[f"r_{k}"] = ex[k]; ex[f"t_{k}"] = ex[k] * ex.tg; ex[f"y_{k}"] = ex[k] * ex.yd
        g = ex.groupby(["season", "week", "posteam", "pid"]).agg(routes=("tg", "size"), r_man=("r_man", "sum"), r_zone=("r_zone", "sum"), t_man=("t_man", "sum"),
                                                                 t_zone=("t_zone", "sum"), y_man=("y_man", "sum"), y_zone=("y_zone", "sum")).reset_index()
        g = g.merge(tdb, on=["season", "week", "posteam"]); g["route_part"] = g.routes / g.team_db
        part_rows.append(g.drop(columns=["posteam", "team_db"]))
    part = pd.concat(part_rows, ignore_index=True)
    st = st.merge(part, on=["season", "week", "pid"], how="left")
    mz = pd.concat(man_rows, ignore_index=True).rename(columns={"defteam": "opp"}).sort_values(["opp", "season", "week"])
    mz["man_rate"] = mz.man / (mz.man + mz.zone).clip(lower=1); mz["d_man"] = prev_ewm(mz, "opp", "man_rate", 6)
    mz["d_man"] = mz.d_man - mz[mz.season <= CONST_TO].man_rate.mean()
    st = st.merge(mz[["season", "week", "opp", "d_man"]], on=["season", "week", "opp"], how="left")

    # ---- the player's own trailing usage and production (games before this one only)
    st = st.sort_values(["pid", "season", "week"]).reset_index(drop=True)
    st["n_prev"] = st.groupby("pid").cumcount(); st["n_prev_c"] = st.n_prev.clip(upper=16) / 16
    st["team_changed"] = ((st.groupby("pid").team.shift(1) != st.team) & (st.n_prev > 0)).astype(float)
    team_tgt = st.groupby(["season", "week", "team"]).tgt.transform("sum")
    st["tshare"] = st.tgt / team_tgt.clip(lower=1); st["cshare"] = st.car / st.team_rushes.clip(lower=1)
    for c in ["tgt", "rec", "rec_yds", "car", "rush_yds", "att", "pass_yds", "touch", "tshare", "cshare", "snap", "air"]:
        st[f"ew4_{c}"] = prev_ewm(st, "pid", c, 4)
    for c in ["tgt", "rec", "rec_yds", "car", "rush_yds", "att", "pass_yds", "tshare", "cshare", "td1", "td", "rz", "gl", "air", "tb_s", "tb_m", "tb_d"]:
        st[f"ew10_{c}"] = prev_ewm(st, "pid", c, 10)
    for c in ["tgt", "car", "att"]:
        st[f"l3_{c}"] = prev_roll(st, "pid", c, 3)
    for c in ["route_part"]:
        st[f"ew4_{c}"] = prev_ewm(st, "pid", c, 4)
    # efficiency, shrunk toward the position's rate (the less he has done, the closer to the position average)
    con = st[st.season <= CONST_TO]
    def shrunk(numc, denc, k, name):
        mu = (con.groupby("pos")[numc].sum() / con.groupby("pos")[denc].sum().clip(lower=1)).to_dict()
        n = st[f"ew10_{denc}"] * st.n_prev.clip(upper=20); r = st[f"ew10_{numc}"] / st[f"ew10_{denc}"].where(st[f"ew10_{denc}"] > 0)
        w = (n / (n + k)).fillna(0); st[name] = w * r.fillna(0) + (1 - w) * st.pos.map(mu).fillna(0)
    shrunk("rec", "tgt", 30, "catch_s"); shrunk("rec_yds", "tgt", 40, "ypt_s"); shrunk("rush_yds", "car", 60, "ypc_s"); shrunk("pass_yds", "att", 150, "ypa_s")
    st["adot"] = (st.ew10_air / st.ew10_tgt.where(st.ew10_tgt > 0)).clip(-5, 25)
    st["pos_TE"] = (st.pos == "TE").astype(float); st["pos_RB"] = (st.pos == "RB").astype(float)
    # the starting quarterback's trailing efficiency, for his receivers
    qb = st[st.pos == "QB"][["pid", "season", "week", "ypa_s"]].rename(columns={"pid": "qb", "ypa_s": "qb_ypa"})
    st = st.merge(qb, on=["qb", "season", "week"], how="left"); st["qb_ypa"] = st.qb_ypa.fillna(con[con.pos == "QB"].pass_yds.sum() / con[con.pos == "QB"].att.sum())

    # ---- who is missing: teammates' vacated target and carry share, defenders' and linemen's vacated snaps
    st["tshare_post"] = st.groupby("pid").tshare.transform(lambda x: x.ewm(halflife=4, min_periods=1).mean())
    st["cshare_post"] = st.groupby("pid").cshare.transform(lambda x: x.ewm(halflife=4, min_periods=1).mean())
    vt = vacated(st, "tshare_post"); vc = vacated(st, "cshare_post"); key = list(zip(st.team, st.season, st.week))
    st["vac_tgt"] = [vt.get(k, 0.0) for k in key]; st["vac_car"] = [vc.get(k, 0.0) for k in key]
    dsn = sn[sn.defense_snaps.fillna(0) > 0][["pfr_player_id", "team", "season", "week", "defense_pct"]].sort_values(["pfr_player_id", "season", "week"])
    dsn["post"] = dsn.groupby("pfr_player_id").defense_pct.transform(lambda x: x.ewm(halflife=4, min_periods=1).mean())
    vd = vacated(dsn, "post", key="pfr_player_id")
    osn = sn[(sn.offense_snaps.fillna(0) > 0) & sn.position.isin(["T", "G", "C", "OL", "OT", "OG"])][["pfr_player_id", "team", "season", "week", "offense_pct"]].sort_values(["pfr_player_id", "season", "week"])
    osn["post"] = osn.groupby("pfr_player_id").offense_pct.transform(lambda x: x.ewm(halflife=4, min_periods=1).mean())
    vo = vacated(osn, "post", key="pfr_player_id")
    st["def_vac"] = [vd.get(k, np.nan) for k in zip(st.opp, st.season, st.week)]; st["ol_vac"] = [vo.get(k, np.nan) for k in key]

    # ---- roles (from trailing usage, so known before the game)
    wr = st[st.pos == "WR"]; st["wr1"] = 0.0
    st.loc[wr.index, "wr1"] = (wr.groupby(["season", "week", "team"]).ew4_tshare.rank(ascending=False, method="first") == 1).astype(float)
    rb = st[st.pos == "RB"]; st["rb1"] = 0.0
    st.loc[rb.index, "rb1"] = (rb.groupby(["season", "week", "team"]).ew4_cshare.rank(ascending=False, method="first") == 1).astype(float)
    st["deep"] = ((st.pos == "WR") & (st.adot >= 11)).astype(float); st["rb_recv"] = ((st.pos == "RB") & (st.ew4_tshare >= 0.10)).astype(float)

    # ---- defense against the position: raw (allowed per game) and opponent-adjusted (allowed vs what those players usually get)
    def dvp(mask, stat, name, raw=True):
        d = st[mask]
        e = d[d[f"ew4_{stat}"].notna()].groupby(["season", "week", "opp"]).agg(A=(stat, "sum"), E=(f"ew4_{stat}", "sum"))
        r = d.groupby(["season", "week", "opp"]).agg(R=(stat, "sum"))
        allg = tg[tg.season >= WARM][["season", "week", "opp"]].drop_duplicates().set_index(["season", "week", "opp"])
        t = allg.join(e).join(r).fillna(0).reset_index().sort_values(["opp", "season", "week"])
        m = t[t.season <= CONST_TO].E.mean(); n = t.groupby("opp").cumcount().clip(upper=10)
        ea, ee = prev_ewm(t, "opp", "A", 6).fillna(m), prev_ewm(t, "opp", "E", 6).fillna(m)
        t[f"da_{name}"] = np.log((ea * n + 2 * m) / (ee * n + 2 * m))
        if raw:
            er = prev_ewm(t, "opp", "R", 6); lg = er.groupby([t.season, t.week]).transform("mean")
            t[f"dr_{name}"] = np.where(n >= 3, np.log((er + 1e-6) / (lg + 1e-6)), 0.0); t[f"dr_{name}"] = t[f"dr_{name}"].clip(-1.5, 1.5)
        return t[["season", "week", "opp"] + [c for c in t.columns if c.startswith(("da_", "dr_"))]]

    def attach(cls_masks, stat, name, raw=True):
        """cls_masks: {label: row mask}. Each row gets the value computed from the defense's history against its own class."""
        for c in ([f"da_{name}", f"dr_{name}"] if raw else [f"da_{name}"]):
            st[c] = 0.0
        for lab, mk in cls_masks.items():
            t = dvp(mk, stat, name, raw); j = st.loc[mk, ["season", "week", "opp"]].merge(t, on=["season", "week", "opp"], how="left")
            for c in t.columns[3:]:
                st.loc[mk, c] = j[c].fillna(0).values

    P = {p: (st.pos == p) for p in SKILL}
    for s_ in ["tgt", "rec", "rec_yds"]:
        attach({"WR": P["WR"], "TE": P["TE"], "RB": P["RB"]}, s_, s_)
    for s_ in ["car", "rush_yds"]:
        attach({"RB": P["RB"]}, s_, s_)
    for s_ in ["att", "pass_yds"]:
        attach({"QB": P["QB"] & (st.is_starter == 1)}, s_, s_)
    st["ew4_td"] = st.ew10_td
    attach({"WR": P["WR"], "TE": P["TE"], "RB": P["RB"]}, "td", "td")
    # role level: the defense against this kind of player, not the whole position
    for s_ in ["tgt", "rec", "rec_yds", "td"]:
        attach({"WR1": P["WR"] & (st.wr1 == 1), "WRo": P["WR"] & (st.wr1 == 0), "TE": P["TE"], "RBr": P["RB"] & (st.rb_recv == 1), "RBo": P["RB"] & (st.rb_recv == 0)}, s_, f"role_{s_}", raw=False)
        attach({"deep": P["WR"] & (st.deep == 1), "short": P["WR"] & (st.deep == 0)}, s_, f"depth_{s_}", raw=False)
    for s_ in ["car", "rush_yds"]:
        attach({"RB1": P["RB"] & (st.rb1 == 1), "RBo": P["RB"] & (st.rb1 == 0)}, s_, f"role_{s_}", raw=False)
    # his own depth mix against what the defense gives up at each depth
    pm = con[con.pos.isin(["WR", "TE", "RB"])].groupby("pos")[["tb_s", "tb_m", "tb_d"]].sum(); pm = pm.div(pm.sum(axis=1), axis=0)
    mix = {}
    tot = st.ew10_tb_s + st.ew10_tb_m + st.ew10_tb_d
    for b in "smd":
        prior = st.pos.map(pm[f"tb_{b}"].to_dict()).fillna(1 / 3)
        mix[b] = ((st[f"ew10_tb_{b}"].fillna(0) * st.n_prev.clip(upper=10) + 10 * prior) / (tot.fillna(0) * st.n_prev.clip(upper=10) + 10))
    st["mix_eff"] = sum(mix[b] * st[f"dypt_{b}"].fillna(0) for b in "smd"); st["mix_vol"] = sum(mix[b] * st[f"dtsh_{b}"].fillna(0) for b in "smd")
    # man / zone: his trailing targets and yards per route against each, shrunk toward his overall rate (60 routes)
    for c in ["r_man", "r_zone", "t_man", "t_zone", "y_man", "y_zone"]:
        st[f"cs_{c}"] = prev_sum(st, "pid", c)
    rt = (st.cs_r_man + st.cs_r_zone).clip(lower=1); tp_all = (st.cs_t_man + st.cs_t_zone) / rt; yp_all = (st.cs_y_man + st.cs_y_zone) / rt
    for k in ("man", "zone"):
        st[f"tprr_{k}"] = (st[f"cs_t_{k}"] + 60 * tp_all) / (st[f"cs_r_{k}"] + 60); st[f"yprr_{k}"] = (st[f"cs_y_{k}"] + 60 * yp_all) / (st[f"cs_r_{k}"] + 60)
    st["mz_tprr"] = np.log((st.tprr_man + 1e-4) / (st.tprr_zone + 1e-4)) * st.d_man; st["mz_yprr"] = np.log((st.yprr_man + 1e-3) / (st.yprr_zone + 1e-3)) * st.d_man
    st["has_part"] = (st.season < HOLD) & st.d_man.notna() & (rt > 30)
    return st


# ----------------------------------------------------------------------------------------------------------- modelling
LAMS = [3.0, 30.0, 100.0, 300.0, 1000.0]


class Lin:
    """Ridge regression (logistic for the touchdown market). Features standardised on the training rows."""

    def __init__(self, logistic=False):
        self.logistic = logistic

    def _z(self, X):
        return (np.where(np.isnan(X), self.mu, X) - self.mu) / self.sd

    def fit(self, X, y, lam):
        self.mu = np.nanmean(X, axis=0); self.mu = np.where(np.isnan(self.mu), 0, self.mu)
        self.sd = np.nanstd(X, axis=0); self.sd = np.where((self.sd == 0) | np.isnan(self.sd), 1, self.sd)
        Z = self._z(X); p = Z.shape[1]
        if not self.logistic:
            self.b0 = y.mean(); self.b = np.linalg.solve(Z.T @ Z + lam * np.eye(p), Z.T @ (y - self.b0)); return self
        Z1 = np.column_stack([np.ones(len(Z)), Z]); w = np.zeros(p + 1); w[0] = np.log(y.mean() / (1 - y.mean())); pen = lam * np.eye(p + 1); pen[0, 0] = 0
        for _ in range(25):
            q = 1 / (1 + np.exp(-(Z1 @ w))); g = Z1.T @ (q - y) + pen @ w; H = (Z1 * (q * (1 - q))[:, None]).T @ Z1 + pen
            step = np.linalg.solve(H, g); w -= step
            if np.abs(step).max() < 1e-6:
                break
        self.w = w; return self

    def predict(self, X):
        Z = self._z(X)
        return 1 / (1 + np.exp(-(self.w[0] + Z @ self.w[1:]))) if self.logistic else self.b0 + Z @ self.b


def loss(y, p, logistic):
    if logistic:
        p = np.clip(p, 1e-4, 1 - 1e-4); return -(y * np.log(p) + (1 - y) * np.log(1 - p))
    return (y - p) ** 2


def fit_cv(X, y, groups, logistic):
    """Penalty chosen inside the training rows only (five folds of whole games)."""
    fold = pd.factorize(groups)[0] % 5; best, bl = LAMS[0], np.inf
    for lam in LAMS:
        tot = 0.0
        for k in range(5):
            tr, te = fold != k, fold == k
            tot += loss(y[te], Lin(logistic).fit(X[tr], y[tr], lam).predict(X[te]), logistic).sum()
        if tot < bl:
            best, bl = lam, tot
    return Lin(logistic).fit(X, y, best)


def boot(gl, cols, base, B=2000):
    """Share of the baseline's error removed (positive = better), with a 90% interval from resampling games."""
    G = gl.index.values; n = len(G); idx = rng.integers(0, n, size=(B, n)); b = gl[base].values; out = {}
    for c in cols:
        m = gl[c].values; pt = 1 - m.sum() / b.sum(); bs = 1 - m[idx].sum(axis=1) / b[idx].sum(axis=1)
        out[c] = [round(float(pt) * 100, 2), round(float(np.percentile(bs, 5)) * 100, 2), round(float(np.percentile(bs, 95)) * 100, 2)]
    return out


def market_defs():
    rec_O = ["ew4_tgt", "ew10_tgt", "l3_tgt", "ew4_tshare", "ew10_tshare", "ew4_snap", "ew4_air", "t_patt", "t_proe", "n_prev_c", "team_changed", "pos_TE", "pos_RB", "wr1", "deep", "rb_recv"]
    rush_O = ["ew4_car", "ew10_car", "l3_car", "ew4_cshare", "ew10_cshare", "ew4_snap", "t_rushes", "t_proe", "n_prev_c", "team_changed", "rb1", "rb_recv"]
    pass_O = ["ew4_att", "ew10_att", "l3_att", "t_patt", "t_proe", "t_plays", "n_prev_c", "team_changed"]
    ctx_lines = ["implied", "spread_t", "total_line", "home"]
    ctx_misc = ["d_press_rate", "t_press_rate", "t_plays", "o_plays", "d_proe", "d_plays", "wind_f", "wind_miss", "temp_f", "dome", "rest"]
    M = {
        "receptions": dict(pos=["WR", "TE", "RB"], y="rec", base="ew10_rec", elig="(ew4_tgt >= 3) & (n_prev >= 3)", O=rec_O, E=["ew4_rec", "ew10_rec", "catch_s", "adot"],
                           L1r=["dr_tgt", "dr_rec"], L1a=["da_tgt", "da_rec"], L2=["da_role_tgt", "da_role_rec", "da_depth_tgt", "da_depth_rec", "mix_eff", "mix_vol"],
                           inj=["vac_tgt", "qb_change", "qb_ypa", "def_vac", "ol_vac"], cov=["d_man", "mz_tprr", "mz_yprr"], routes=["ew4_route_part"]),
        "receiving yards": dict(pos=["WR", "TE", "RB"], y="rec_yds", base="ew10_rec_yds", elig="(ew4_tgt >= 3) & (n_prev >= 3)", O=rec_O, E=["ew4_rec_yds", "ew10_rec_yds", "ypt_s", "catch_s", "adot"],
                                L1r=["dr_tgt", "dr_rec_yds"], L1a=["da_tgt", "da_rec_yds"], L2=["da_role_tgt", "da_role_rec_yds", "da_depth_tgt", "da_depth_rec_yds", "mix_eff", "mix_vol"],
                                inj=["vac_tgt", "qb_change", "qb_ypa", "def_vac", "ol_vac"], cov=["d_man", "mz_tprr", "mz_yprr"], routes=["ew4_route_part"]),
        "rushing attempts": dict(pos=["RB"], y="car", base="ew10_car", elig="(ew4_car >= 6) & (n_prev >= 3)", O=rush_O, E=["ypc_s", "ew10_rush_yds"],
                                 L1r=["dr_car"], L1a=["da_car"], L2=["da_role_car"], inj=["vac_car", "qb_change", "def_vac", "ol_vac"]),
        "rushing yards": dict(pos=["RB"], y="rush_yds", base="ew10_rush_yds", elig="(ew4_car >= 6) & (n_prev >= 3)", O=rush_O, E=["ypc_s", "ew4_rush_yds", "ew10_rush_yds"],
                              L1r=["dr_car", "dr_rush_yds"], L1a=["da_car", "da_rush_yds"], L2=["da_role_car", "da_role_rush_yds"], inj=["vac_car", "qb_change", "def_vac", "ol_vac"]),
        "passing attempts": dict(pos=["QB"], y="att", base="ew10_att", elig="(is_starter == 1) & (ew4_att >= 15) & (n_prev >= 3)", O=pass_O, E=["ypa_s", "ew10_pass_yds"],
                                 L1r=["dr_att"], L1a=["da_att"], L2=[], inj=["vac_tgt", "def_vac", "ol_vac"]),
        "passing yards": dict(pos=["QB"], y="pass_yds", base="ew10_pass_yds", elig="(is_starter == 1) & (ew4_att >= 15) & (n_prev >= 3)", O=pass_O, E=["ypa_s", "ew4_pass_yds", "ew10_pass_yds"],
                              L1r=["dr_att", "dr_pass_yds"], L1a=["da_att", "da_pass_yds"], L2=[], inj=["vac_tgt", "def_vac", "ol_vac"]),
        "anytime touchdown": dict(pos=["WR", "TE", "RB"], y="td1", base="ew10_td1", elig="(ew4_touch >= 4) & (n_prev >= 3)", logistic=True,
                                  O=["ew4_tgt", "ew10_tgt", "ew4_car", "ew10_car", "ew4_snap", "ew10_rz", "ew10_gl", "ew4_tshare", "ew4_cshare", "pos_TE", "pos_RB", "n_prev_c", "team_changed", "wr1", "rb1", "deep", "rb_recv"],
                                  E=["ew10_td1", "ew10_rec_yds", "ew10_rush_yds"], L1r=["dr_td"], L1a=["da_td"], L2=["da_role_td", "da_depth_td"],
                                  inj=["vac_tgt", "vac_car", "qb_change", "qb_ypa", "def_vac", "ol_vac"]),
    }
    for m in M.values():
        m["lines"] = ctx_lines; m["misc"] = ctx_misc
    return M


def with_inter(df, cols, base):
    """A matchup can matter more for a busy player: each matchup feature also enters multiplied by his own baseline."""
    X = df[cols].to_numpy(float)
    return np.column_stack([X, X * df[[base]].to_numpy(float)]) if cols else np.zeros((len(df), 0))


def run_market(st, name, d):
    logistic = d.get("logistic", False)
    s = st[st.pos.isin(d["pos"]) & (st.season >= TRAIN0)].query(d["elig"]).copy()
    blocks = {"O": s[d["O"]].to_numpy(float), "E": s[d["E"]].to_numpy(float), "L1r": with_inter(s, d["L1r"], d["base"]), "L1a": with_inter(s, d["L1a"], d["base"]),
              "L2": with_inter(s, d["L2"], d["base"]), "lines": with_inter(s, d["lines"], d["base"]), "inj": with_inter(s, d["inj"], d["base"]),
              "misc": with_inter(s, d["misc"], d["base"])}
    models = {"usage only": ["O"], "player baseline": ["O", "E"], "+ raw defense vs position": ["O", "E", "L1r"], "+ adjusted defense vs position": ["O", "E", "L1a"],
              "+ role-level defense": ["O", "E", "L1a", "L2"], "+ game line (alone)": ["O", "E", "lines"], "+ who is out (alone)": ["O", "E", "inj"],
              "+ pass rush, pace, weather, rest (alone)": ["O", "E", "misc"], "+ role level only (alone)": ["O", "E", "L2"],
              "full matchup (everything)": ["O", "E", "L1a", "L2", "lines", "inj", "misc"],
              "position level + game line + who is out": ["O", "E", "L1a", "lines", "inj"]}
    if not d["L2"]:
        models.pop("+ role-level defense"); models.pop("+ role level only (alone)")
    y = s[d["y"]].to_numpy(float); grp = s.game_id.values; preds = {m: np.full(len(s), np.nan) for m in models}
    NAIVE = "his own 10-game average, no model (reference)"
    for Y in DEV + [HOLD]:
        tr = ((s.season >= TRAIN0) & (s.season < Y)).values; te = (s.season == Y).values
        if te.sum() == 0:
            continue
        for m, bl in models.items():
            X = np.column_stack([blocks[b] for b in bl]); preds[m][te] = fit_cv(X[tr], y[tr], grp[tr], logistic).predict(X[te])
    models[NAIVE] = None; preds[NAIVE] = np.where(np.isnan(preds["player baseline"]), np.nan, s[d["base"]].fillna(s[d["base"]].mean()).clip(0.02 if logistic else None, 0.9 if logistic else None).to_numpy(float))
    res = {"definition": d["elig"], "positions": d["pos"], "metric": "log loss" if logistic else "squared error"}
    s["_y"] = y
    for m in models:
        s[f"L|{m}"] = loss(y, preds[m], logistic); s[f"P|{m}"] = preds[m]
        if not logistic:
            s[f"A|{m}"] = np.abs(y - preds[m])
    others = [m for m in models if m != "player baseline"]
    for label, seas in (("dev 2023-2025", DEV), ("holdout 2026", [HOLD])):
        t = s[s.season.isin(seas)]
        if not len(t):
            continue
        gl = t.groupby("game_id")[[f"L|{m}" for m in models]].sum()
        r = {"player_games": int(len(t)), "games": int(len(gl)), "players": int(t.pid.nunique()),
             "baseline_rmse" if not logistic else "baseline_logloss": round(float(np.sqrt(t["L|player baseline"].mean()) if not logistic else t["L|player baseline"].mean()), 4),
             "mean_actual": round(float(t._y.mean()), 3)}
        if not logistic:
            r["baseline_mae"] = round(float(t["A|player baseline"].mean()), 3); r["median_actual"] = float(t._y.median())
            r["r2_baseline"] = round(float(1 - t["L|player baseline"].sum() / ((t._y - t._y.mean()) ** 2).sum()), 3)
            r["share_over_baseline_mean"] = round(float((t._y > t["P|player baseline"]).mean()), 3)
        b = boot(gl, [f"L|{m}" for m in others], "L|player baseline")
        r["error_removed_vs_baseline_pct"] = {m: b[f"L|{m}"] for m in others}
        if not logistic:
            ga = t.groupby("game_id")[[f"A|{m}" for m in models]].sum(); ba = boot(ga, [f"A|{m}" for m in others], "A|player baseline")
            r["typical_miss_removed_vs_baseline_pct"] = {m: ba[f"A|{m}"] for m in others}
        # early vs late season for the adjusted defense block (does a bigger sample of the defense help?)
        for lab2, mk in (("weeks 1-6", t.week <= 6), ("weeks 7+", t.week >= 7)):
            g2 = t[mk].groupby("game_id")[["L|player baseline", "L|+ adjusted defense vs position"]].sum()
            if len(g2) > 20:
                r.setdefault("adjusted_defense_by_part_of_season", {})[lab2] = boot(g2, ["L|+ adjusted defense vs position"], "L|player baseline")["L|+ adjusted defense vs position"]
        # direction: when a block says "more" or "less", which way did players actually go against their own baseline?
        dirs = {}
        for blk in ["+ adjusted defense vs position", "+ game line (alone)", "+ who is out (alone)", "full matchup (everything)"]:
            delta = t[f"P|{blk}"] - t["P|player baseline"]; resid = t._y - t["P|player baseline"]
            lo, hi = delta.quantile(0.2), delta.quantile(0.8); e = {}
            for side, mk in (("says less (lowest fifth)", delta <= lo), ("says more (highest fifth)", delta >= hi)):
                gg = pd.DataFrame({"g": t.game_id[mk], "r": resid[mk], "d": delta[mk]}).groupby("g").agg(r=("r", "sum"), n=("r", "size"))
                idx = rng.integers(0, len(gg), size=(1000, len(gg))); bs = gg.r.values[idx].sum(axis=1) / gg.n.values[idx].sum(axis=1)
                e[side] = {"n": int(mk.sum()), "avg_shift_predicted": round(float(delta[mk].mean()), 3), "avg_actual_vs_baseline": round(float(resid[mk].mean()), 3),
                           "share_above_own_baseline": round(float((resid[mk] > 0).mean()), 3), "share_above_all_rows": round(float((resid > 0).mean()), 3),
                           "ci90": [round(float(np.percentile(bs, 5)), 3), round(float(np.percentile(bs, 95)), 3)]}
            dirs[blk] = e
        r["direction"] = dirs
        res[label] = r
    # coverage scheme and route participation: 2023-2025 only (the data is not published during a season)
    if d.get("cov"):
        t = s[s.has_part & s.season.isin(DEV)].copy(); tr_all = s[s.has_part].copy()
        Xb = np.column_stack([blocks["O"], blocks["E"]]); sub = s.has_part.values
        extra = {"+ man/zone coverage (alone)": with_inter(s, d["cov"], d["base"]), "+ route participation (alone)": s[d["routes"]].to_numpy(float)}
        pp = {k: np.full(len(s), np.nan) for k in ["base"] + list(extra)}
        for Y in DEV:
            tr = (sub & (s.season >= TRAIN0) & (s.season < Y)).values; te = (sub & (s.season == Y)).values
            pp["base"][te] = fit_cv(Xb[tr], y[tr], grp[tr], logistic).predict(Xb[te])
            for k, Xe in extra.items():
                X = np.column_stack([Xb, Xe]); pp[k][te] = fit_cv(X[tr], y[tr], grp[tr], logistic).predict(X[te])
        te = (sub & s.season.isin(DEV)).values; q = pd.DataFrame({"game_id": grp[te], **{k: loss(y[te], v[te], logistic) for k, v in pp.items()}})
        gl = q.groupby("game_id").sum(); b = boot(gl, list(extra), "base")
        res["participation data 2023-2025"] = {"player_games": int(te.sum()), "games": int(len(gl)), "error_removed_vs_baseline_pct": b}
    return res


def main():
    cache = CACHE / "_prop_factors_table.parquet"
    if cache.exists() and "--rebuild" not in sys.argv:
        st = pd.read_parquet(cache)
    else:
        st = build(); st.to_parquet(cache)
    print("player-games", len(st), "seasons", sorted(st.season.unique()), "latest 2026 week", st[st.season == HOLD].week.max())
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = {"note": "Stat prediction only: no sportsbook lines or prices. Not a betting backtest.", "train_from": TRAIN0, "dev": DEV, "holdout": HOLD,
           "holdout_through_week": int(st[st.season == HOLD].week.max()), "markets": {}}
    for name, d in market_defs().items():
        if only and name not in only:
            continue
        r = run_market(st[st.season != HOLD] if "--dev" in sys.argv else st, name, d); out["markets"][name] = r
        for lab in ("dev 2023-2025", "holdout 2026"):
            if lab in r:
                x = r[lab]; print(f"\n== {name} | {lab}: {x['player_games']} player-games, {x['games']} games, baseline {x.get('baseline_rmse', x.get('baseline_logloss'))}, R2 {x.get('r2_baseline')}")
                for m, v in x["error_removed_vs_baseline_pct"].items():
                    print(f"   {m:45s} {v[0]:+6.2f}%  ({v[1]:+.2f} to {v[2]:+.2f})")
                print("   adjusted defense early/late:", x.get("adjusted_defense_by_part_of_season"))
        if "participation data 2023-2025" in r:
            print("   participation:", r["participation data 2023-2025"])
    if "--dev" not in sys.argv and not only:
        OUT.write_text(json.dumps(out, indent=1))
        print("wrote", OUT)


if __name__ == "__main__":
    main()
