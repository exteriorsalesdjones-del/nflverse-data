"""DFS tab data: fantasy-point projections for this week's players, and the DraftKings slate / salary import.

  python3 refresh/dfs.py project     # artifact/data/dfs.json      (run by build_data.py after slate.json is written)
  python3 refresh/dfs.py dk          # artifact/data/dfs_dk.json   (DraftKings slates, salary files and contests)

Projections ("dfs-usage-v2")
* One row per player and game, built ONLY from his earlier games (official weekly stats), the schedule's game line,
  and which teammates are out. The same code builds the history the model was fitted on (research/dfs_model.py) and
  this week's rows, so what is tested is what runs.
* Each stat a fantasy score is made of (pass yards, receptions, rushing TDs, ...) has its own ridge model per position
  group; the coefficients live in dfs_model.json with their test results. The page turns the stat line into
  DraftKings or FanDuel points with the site's scoring, so a rule change needs no refresh.
* Floor and ceiling are the 15th and 85th percentile of a player's outcome distribution (spread fitted to past misses
  by position and projection size, checked on seasons the fit never saw). They are estimates, not promises.
* Nothing here uses a salary or a sportsbook price, and nothing here has been tested against real DFS contests.

DraftKings import
* Uses the DraftKings website's own lobby list and its "export to CSV" salary file (the same file a person downloads).
  DraftKings' separate api host refuses cloud access, so detailed payout tables are not imported. FanDuel has no public
  feed at all: FanDuel slates come from files uploaded in the app.
* A failed fetch keeps the previous file. Nothing here ever logs in, enters a contest or changes a lineup.
"""
from __future__ import annotations

import csv
import io
import json
import math
import re
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("FB_CACHE", ROOT / ".data" / "cache"))
OUT = Path(os.environ.get("FB_OUT", ROOT / "artifact" / "data"))
MODEL_FILE = Path(__file__).with_name("dfs_model.json")
SKILL = ["QB", "RB", "WR", "TE"]
FLOOR_Z, CEIL_Z = -1.0364, 1.0364          # 15th and 85th percentile of a standard normal

# raw weekly-stat column -> short name
RAW = {"attempts": "att", "passing_yards": "pass_yds", "passing_tds": "pass_td", "passing_interceptions": "ints", "carries": "car",
       "rushing_yards": "rush_yds", "rushing_tds": "rush_td", "targets": "tgt", "receptions": "rec", "receiving_yards": "rec_yds",
       "receiving_tds": "rec_td", "sacks_suffered": "sk"}
COMPONENTS = ["pass_yds", "pass_td", "ints", "rush_yds", "rush_td", "rec", "rec_yds", "rec_td", "fum", "two"]
# Scoring used to FIT and TEST the model. The page scores with its own copy (artifact/dfs.js), kept identical by a test.
SCORING = {
    "dk": {"pass_yds": 0.04, "pass_td": 4, "ints": -1, "rush_yds": 0.1, "rush_td": 6, "rec": 1.0, "rec_yds": 0.1, "rec_td": 6, "fum": -1, "two": 2,
           "bonus": {"pass_yds": [300, 3], "rush_yds": [100, 3], "rec_yds": [100, 3]}},
    "fd": {"pass_yds": 0.04, "pass_td": 4, "ints": -1, "rush_yds": 0.1, "rush_td": 6, "rec": 0.5, "rec_yds": 0.1, "rec_td": 6, "fum": -2, "two": 2,
           "bonus": {"pass_yds": [300, 3], "rush_yds": [100, 3], "rec_yds": [100, 3]}},
}
PA_TIERS = [(0, 10), (6, 7), (13, 4), (20, 1), (27, 0), (34, -1), (999, -4)]     # points allowed up to -> defense points


def points(row, site: str) -> float:
    """Fantasy points of an actual stat line (dict-like with the COMPONENTS keys)."""
    s = SCORING[site]; p = sum(s[k] * float(row.get(k, 0) or 0) for k in COMPONENTS)
    return p + sum(b for k, (th, b) in s["bonus"].items() if float(row.get(k, 0) or 0) >= th)


def pa_points(pa: float) -> int:
    return next(v for lim, v in PA_TIERS if pa <= lim)


def kick_points(r) -> float:
    return (3 * (r.get("fg_made_0_19", 0) + r.get("fg_made_20_29", 0) + r.get("fg_made_30_39", 0)) + 4 * r.get("fg_made_40_49", 0)
            + 5 * (r.get("fg_made_50_59", 0) + r.get("fg_made_60_", 0)) + r.get("pat_made", 0))


# -------------------------------------------------------------------------------------------------------------- history
def _ewm(df, key, col, hl):
    return df.groupby(key, sort=False)[col].transform(lambda x: x.shift(1).ewm(halflife=hl, min_periods=1).mean())


def _roll(df, key, col, n):
    return df.groupby(key, sort=False)[col].transform(lambda x: x.shift(1).rolling(n, min_periods=1).mean())


def team_games(games: pd.DataFrame) -> pd.DataFrame:
    """One row per team and game: opponent, home, the team's side of the line, implied points, roof, rest."""
    g = games[games.game_type == "REG"]
    h = g.assign(team=g.home_team, opp=g.away_team, home=1, spread_t=g.spread_line, pf=g.home_score, pa=g.away_score)
    a = g.assign(team=g.away_team, opp=g.home_team, home=0, spread_t=-g.spread_line, pf=g.away_score, pa=g.home_score)
    t = pd.concat([h, a])[["game_id", "season", "week", "team", "opp", "home", "spread_t", "total_line", "roof", "pf", "pa"]].copy()
    t["spread_t"] = t.spread_t.fillna(0.0); t["total_line"] = t.total_line.fillna(t.total_line.median())
    t["implied"] = t.total_line / 2 + t.spread_t / 2; t["dome"] = t.roof.isin(["dome", "closed"]).astype(float)
    return t


def read_weekly(cache: Path, seasons) -> pd.DataFrame:
    fs = []
    for y in seasons:
        f = cache / f"stats_player_week_{y}.parquet"
        if f.exists():
            d = pd.read_parquet(f); fs.append(d[d.season_type == "REG"])
    return pd.concat(fs, ignore_index=True) if fs else pd.DataFrame()


def read_snaps(cache: Path, seasons, players: pd.DataFrame) -> pd.DataFrame:
    fs = [pd.read_parquet(cache / f"snap_counts_{y}.parquet") for y in seasons if (cache / f"snap_counts_{y}.parquet").exists()]
    if not fs:
        return pd.DataFrame(columns=["pid", "season", "week", "snap", "team", "pos", "name"])
    sn = pd.concat(fs, ignore_index=True); sn = sn[sn.game_type == "REG"]
    pmap = players.dropna(subset=["pfr_id", "gsis_id"]).drop_duplicates("pfr_id").set_index("pfr_id")["gsis_id"]
    sn = sn.assign(pid=sn.pfr_player_id.map(pmap)); sn = sn[sn.pid.notna() & (sn.offense_snaps.fillna(0) > 0) & sn.position.isin(SKILL)]
    return sn.rename(columns={"offense_pct": "snap", "position": "pos", "player": "name"})[["pid", "season", "week", "snap", "team", "pos", "name"]].drop_duplicates(["pid", "season", "week"])


def stat_lines(sk: pd.DataFrame) -> pd.DataFrame:
    """Weekly stat rows of skill players -> one stat line per player-game under the model's short names."""
    st = pd.DataFrame({"pid": sk.player_id, "name": sk.player_display_name, "pos": sk.position, "season": sk.season.astype(int), "week": sk.week.astype(int), "team": sk.team})
    for raw, k in RAW.items():
        st[k] = pd.to_numeric(sk[raw], errors="coerce").fillna(0.0).values if raw in sk.columns else 0.0
    f = lambda c: pd.to_numeric(sk[c], errors="coerce").fillna(0.0).values if c in sk.columns else 0.0
    st["fum"] = f("rushing_fumbles_lost") + f("receiving_fumbles_lost") + f("sack_fumbles_lost")
    st["two"] = f("passing_2pt_conversions") + f("rushing_2pt_conversions") + f("receiving_2pt_conversions")
    return st


DST_SUMS = {"sacks": "def_sacks", "dint": "def_interceptions", "frec": "fumble_recovery_opp", "dtd": "def_tds", "sttd": "special_teams_tds", "saf": "def_safeties",
            "b1": "def_punt_blocks", "b2": "def_pat_blocks", "b3": "def_fg_blocks"}
KICKS = ["fg_made_0_19", "fg_made_20_29", "fg_made_30_39", "fg_made_40_49", "fg_made_50_59", "fg_made_60_", "pat_made"]


def dst_lines(w: pd.DataFrame, tg: pd.DataFrame) -> pd.DataFrame:
    """One row per team and game of `tg` with the defense's fantasy points (none until the game has a final score)."""
    num = lambda c: pd.to_numeric(w[c], errors="coerce").fillna(0.0) if c in w.columns else 0.0
    d = pd.DataFrame({"season": w.season.astype(int), "week": w.week.astype(int), "team": w.team, **{k: num(c) for k, c in DST_SUMS.items()}})
    d = d.groupby(["season", "week", "team"]).sum().reset_index()
    d = tg.merge(d, on=["season", "week", "team"], how="left"); d["played"] = d.pa.notna().astype(float)
    d["dst"] = d.sacks + 2 * d.dint + 2 * d.frec + 6 * (d.dtd + d.sttd) + 2 * d.saf + 2 * (d.b1 + d.b2 + d.b3) + d.pa.map(lambda x: pa_points(x) if x == x else np.nan)
    d.loc[d.played == 0, "dst"] = np.nan
    return d


def kicker_lines(w: pd.DataFrame) -> pd.DataFrame:
    kk = w[w.position == "K"]
    k = pd.DataFrame({"pid": kk.player_id, "name": kk.player_display_name, "season": kk.season.astype(int), "week": kk.week.astype(int), "team": kk.team,
                      **{c: (pd.to_numeric(kk[c], errors="coerce").fillna(0.0).values if c in kk.columns else 0.0) for c in KICKS}})
    k["kpts"] = [kick_points(r) for r in k[KICKS].to_dict("records")]
    return k


def build(weekly: pd.DataFrame, games: pd.DataFrame, snaps: pd.DataFrame, upcoming: pd.DataFrame | None = None, out: dict | None = None, consts: dict | None = None):
    """(skill player-games, team defenses, kickers) with every feature taken from EARLIER games only.
    `upcoming`: rows (pid, name, pos, team, season, week) for games not played yet; they get features and no result.
    `out`: {team: set of player ids known to be out} for the upcoming week (vacated share of the ball)."""
    tg = team_games(games)
    w = weekly.copy()
    st = stat_lines(w[w.position.isin(SKILL)]); st["played"] = 1.0
    if len(snaps):   # played without a stat line: zeros, not missing
        have = set(zip(st.pid, st.season, st.week)); add = snaps[[k not in have for k in zip(snaps.pid, snaps.season, snaps.week)]]
        st = pd.concat([st, add[["pid", "name", "pos", "season", "week", "team"]].assign(played=1.0)], ignore_index=True)
        st = st.merge(snaps[["pid", "season", "week", "snap"]], on=["pid", "season", "week"], how="left")
    else:
        st["snap"] = np.nan
    if upcoming is not None and len(upcoming):
        st = pd.concat([st, upcoming.assign(played=0.0)], ignore_index=True)
    stat_cols = list(RAW.values()) + ["fum", "two"]
    st[stat_cols] = st[stat_cols].fillna(0.0)
    st = st.drop_duplicates(["pid", "season", "week"]).merge(tg, on=["season", "week", "team"], how="inner")
    for site in SCORING:
        st[site] = [points(r, site) for r in st[COMPONENTS].to_dict("records")]
    st.loc[st.played == 0, stat_cols + list(SCORING)] = np.nan       # an upcoming game has no result
    st = st.sort_values(["pid", "season", "week"]).reset_index(drop=True)
    st["n_prev"] = st.groupby("pid").cumcount(); st["n_prev_c"] = st.n_prev.clip(upper=16) / 16
    st["team_changed"] = ((st.groupby("pid").team.shift(1) != st.team) & (st.n_prev > 0)).astype(float)
    tt = st.groupby(["season", "week", "team"])[["tgt", "car", "att"]].transform("sum")
    st["tshare"] = st.tgt / tt.tgt.where(tt.tgt > 0); st["cshare"] = st.car / tt.car.where(tt.car > 0)
    # team volume before this game
    tv = st[st.played == 1].groupby(["season", "week", "team"])[["att", "car"]].sum().reset_index()
    tv = tg[["season", "week", "team"]].merge(tv, on=["season", "week", "team"], how="left").sort_values(["team", "season", "week"])
    tv["t_att"] = _ewm(tv, "team", "att", 6); tv["t_car"] = _ewm(tv, "team", "car", 6)
    st = st.merge(tv[["season", "week", "team", "t_att", "t_car"]], on=["season", "week", "team"], how="left")
    for c in ["att", "pass_yds", "pass_td", "ints", "car", "rush_yds", "rush_td", "tgt", "rec", "rec_yds", "rec_td", "sk", "tshare", "cshare", "snap", "fum", "dk"]:
        st[f"ew4_{c}"] = _ewm(st, "pid", c, 4); st[f"ew10_{c}"] = _ewm(st, "pid", c, 10)
    for c in ["att", "car", "tgt"]:
        st[f"l3_{c}"] = _roll(st, "pid", c, 3)
    st["ew4_touch"] = st.ew4_tgt + st.ew4_car
    eff = lambda a, b, lo, hi: (st[f"ew10_{a}"] / st[f"ew10_{b}"].where(st[f"ew10_{b}"] > 0.5)).clip(lo, hi)
    st["ypt"] = eff("rec_yds", "tgt", 2, 14); st["catch"] = eff("rec", "tgt", 0.3, 0.95); st["ypc"] = eff("rush_yds", "car", 1.5, 7); st["ypa"] = eff("pass_yds", "att", 4, 10)
    st["pos_TE"] = (st.pos == "TE").astype(float)
    # v2 (Nov 29 2026; each tested on seasons the fit never saw, research log run 1c):
    # - the defense against his position: fantasy points it allowed, relative to what those players usually score
    #   (its earlier games only; shrunk toward "average" while it has few games)
    # - the game line multiplied by his own usage: a good game environment helps a busy player more than an idle one
    x = st[st.ew4_dk.notna()].groupby(["season", "week", "opp", "pos"]).agg(A=("dk", "sum"), E=("ew4_dk", "sum"), pl=("played", "max")).reset_index().sort_values(["opp", "pos", "season", "week"])
    x.loc[x.pl == 0, ["A", "E"]] = np.nan; x["k"] = x.opp + "|" + x.pos
    ea = x.groupby("k").A.transform(lambda v: v.shift(1).ewm(halflife=6, min_periods=1).mean()); ee = x.groupby("k").E.transform(lambda v: v.shift(1).ewm(halflife=6, min_periods=1).mean())
    ng = x.groupby("k").pl.transform(lambda v: v.shift(1).fillna(0).cumsum()).clip(upper=10)
    dm = (consts or {}).get("dvp_m") or x[x.pl == 1].groupby("pos").E.mean().round(3).to_dict(); mm = x.pos.map(dm).fillna(10.0)
    x["dvp"] = np.log((ea.fillna(mm) * ng + 2 * mm) / (ee.fillna(mm) * ng + 2 * mm))
    st = st.merge(x[["season", "week", "opp", "pos", "dvp"]], on=["season", "week", "opp", "pos"], how="left"); st["dvp"] = st.dvp.fillna(0.0)
    st["dvp_x"] = st.dvp * st.ew10_dk.fillna(0); st.attrs["consts"] = {"dvp_m": dm}
    st["i_imp_touch"] = st.implied * st.ew4_touch.fillna(0); st["i_imp_tgt"] = st.implied * st.ew4_tgt.fillna(0); st["i_imp_att"] = st.implied * st.ew4_att.fillna(0); st["i_spread_car"] = st.spread_t * st.ew4_car.fillna(0)
    # who is out: the trailing share of the ball held by teammates who played in one of the team's last three games and
    # are not in this one (for a played game: did not play; for an upcoming game: the ids in `out`)
    st["ts_post"] = st.groupby("pid").tshare.transform(lambda x: x.ewm(halflife=4, min_periods=1).mean())
    st["cs_post"] = st.groupby("pid").cshare.transform(lambda x: x.ewm(halflife=4, min_periods=1).mean())
    vt, vc = {}, {}
    for (team, season), g in st.groupby(["team", "season"], sort=False):
        last = {}; wks = sorted(g.week.unique())
        for i, wk in enumerate(wks):
            cur = g[g.week == wk]; up = bool((cur.played == 0).any()); lo = wks[max(0, i - 3)]
            gone = set((out or {}).get(team, ())) if up else None
            miss = [v for p, v in last.items() if v[0] >= lo and ((p in gone) if up else (p not in set(cur.pid)))]
            vt[(team, season, wk)] = float(sum(v[1] for v in miss)) if i else 0.0; vc[(team, season, wk)] = float(sum(v[2] for v in miss)) if i else 0.0
            for p, a, b, pl in zip(cur.pid, cur.ts_post, cur.cs_post, cur.played):
                if pl == 1:
                    last[p] = (wk, a if a == a else 0.0, b if b == b else 0.0)
    key = list(zip(st.team, st.season, st.week)); st["vac_tgt"] = [vt.get(k, 0.0) for k in key]; st["vac_car"] = [vc.get(k, 0.0) for k in key]
    # the game's expected starter at quarterback: most attempts in a played game; highest recent attempts for an upcoming one
    q = st[st.pos == "QB"]; named = set((upcoming.attrs.get("starters") or [])) if upcoming is not None else set()
    pl = st[st.played == 1]; team_last = pl.groupby(["season", "team"]).week.max().to_dict()      # each team's most recent played week
    last_att = {(r.pid, r.season, r.team): r.att for r in pl[pl.pos == "QB"].itertuples() if team_last.get((r.season, r.team)) == r.week}
    recent = np.array([last_att.get((p, s_, t), 0.0) for p, s_, t in zip(q.pid, q.season, q.team)])
    gone = np.array([p in (out or {}).get(t, ()) for p, t in zip(q.pid, q.team)])
    v = np.where(q.played == 1, q.att, np.where(gone, -1.0, q.ew4_att.fillna(0) / 100 + recent + np.where(q.pid.isin(named), 1000.0, 0.0)))
    rk = q.assign(v=v).groupby(["season", "week", "team"]).v.rank(ascending=False, method="first")
    st["starter"] = 0.0; st.loc[q.index, "starter"] = (rk == 1).astype(float)
    st["named"] = st.pid.isin(named).astype(float)

    # ---- team defenses: fantasy points, and what the defense and the opposing offense usually produce
    d = dst_lines(w, tg)
    d["tk"] = d.dint + d.frec
    d = d.sort_values(["team", "season", "week"])
    for c in ["dst", "sacks", "tk", "pa"]:
        d[f"d_{c}"] = _ewm(d, "team", c, 6)
    o = d[["season", "week", "team", "opp", "sacks", "tk", "pf"]].rename(columns={"team": "x", "opp": "team"}).sort_values(["team", "season", "week"])   # what the OFFENSE gives up
    for c in ["sacks", "tk"]:
        o[f"o_{c}"] = _ewm(o, "team", c, 6)
    d = d.merge(o[["season", "week", "team", "o_sacks", "o_tk"]].rename(columns={"team": "opp"}), on=["season", "week", "opp"], how="left")
    d["opp_implied"] = d.total_line / 2 - d.spread_t / 2

    # ---- kickers
    k = kicker_lines(w); k["played"] = 1.0
    if upcoming is not None and "kickers" in upcoming.attrs:
        k = pd.concat([k, upcoming.attrs["kickers"].assign(played=0.0)], ignore_index=True)
    k = k.drop_duplicates(["pid", "season", "week"]).merge(tg, on=["season", "week", "team"], how="inner").sort_values(["pid", "season", "week"])
    k.loc[k.played == 0, "kpts"] = np.nan
    k["k_ew"] = _ewm(k, "pid", "kpts", 8); k["k_n"] = k.groupby("pid").cumcount().clip(upper=16) / 16
    # a kicker new to his team this week (signed or promoted, no kicks on file) gets the team's recent kicking as the estimate
    new_k = (k.played == 0) & k.k_ew.isna()
    if new_k.any():
        kd = k[k.played == 1].sort_values(["season", "week"])
        team_ew = kd.groupby("team").kpts.agg(lambda v: v.ewm(halflife=8, min_periods=1).mean().iloc[-1]) if len(kd) else pd.Series(dtype=float)
        k.loc[new_k, "k_ew"] = k.loc[new_k, "team"].map(team_ew); k.loc[new_k, "k_n"] = 0.0
    k["k_new"] = new_k & k.k_ew.notna()
    return st, d, k


# Features per model group. The same lists are stored in dfs_model.json; apply() reads them from there.
FEATS = {
    "QB": ["ew4_att", "ew10_att", "l3_att", "ew4_pass_yds", "ew10_pass_yds", "ew10_pass_td", "ew10_ints", "ew4_car", "ew10_car", "ew10_rush_yds", "ew10_rush_td", "ypa", "ypc",
           "ew10_sk", "ew10_fum", "t_att", "t_car", "implied", "spread_t", "total_line", "home", "dome", "vac_tgt", "n_prev_c", "team_changed", "dvp", "dvp_x", "i_imp_att"],
    "RB": ["ew4_car", "ew10_car", "l3_car", "ew4_cshare", "ew10_cshare", "ew4_rush_yds", "ew10_rush_yds", "ew10_rush_td", "ypc", "ew4_tgt", "ew10_tgt", "l3_tgt", "ew4_tshare",
           "ew10_rec", "ew10_rec_yds", "ew10_rec_td", "catch", "ypt", "ew4_snap", "ew10_fum", "t_att", "t_car", "implied", "spread_t", "total_line", "home", "vac_car", "vac_tgt",
           "n_prev_c", "team_changed", "dvp", "dvp_x", "i_imp_touch", "i_spread_car"],
    "WRTE": ["ew4_tgt", "ew10_tgt", "l3_tgt", "ew4_tshare", "ew10_tshare", "ew4_rec", "ew10_rec", "ew4_rec_yds", "ew10_rec_yds", "ew10_rec_td", "catch", "ypt", "ew4_snap",
             "ew10_car", "ew10_rush_yds", "ew10_fum", "t_att", "implied", "spread_t", "total_line", "home", "dome", "vac_tgt", "pos_TE", "n_prev_c", "team_changed", "dvp", "dvp_x", "i_imp_tgt"],
    "DST": ["d_dst", "d_sacks", "d_tk", "d_pa", "o_sacks", "o_tk", "opp_implied", "spread_t", "total_line", "home"],
    "K": ["k_ew", "k_n", "implied", "spread_t", "total_line", "dome", "home"],
}
TARGETS = {"QB": ["pass_yds", "pass_td", "ints", "rush_yds", "rush_td", "fum", "two", "att", "car"],
           "RB": ["rush_yds", "rush_td", "rec", "rec_yds", "rec_td", "fum", "two", "car", "tgt"],
           "WRTE": ["rec", "rec_yds", "rec_td", "rush_yds", "rush_td", "fum", "two", "tgt", "car"],
           "DST": ["dst"], "K": ["kpts"]}
GROUP = {"QB": "QB", "RB": "RB", "WR": "WRTE", "TE": "WRTE"}


def eligible(st: pd.DataFrame, grp: str) -> pd.Series:
    """Rows a model is fitted on and applied to: a player with some history and a real role."""
    if grp == "QB":
        return (st.pos == "QB") & (st.starter == 1) & (st.n_prev >= 1) & ((st.ew4_att.fillna(0) >= 8) | (st.get("named", 0) == 1))
    if grp == "RB":
        return (st.pos == "RB") & (st.n_prev >= 1) & (st.ew4_touch.fillna(0) >= 1.5)
    return st.pos.isin(["WR", "TE"]) & (st.n_prev >= 1) & (st.ew4_tgt.fillna(0) >= 1.0)


def apply(model: dict, grp: str, df: pd.DataFrame) -> pd.DataFrame:
    """Predicted value of each of the group's targets, floored at zero (yards may not go below -5)."""
    m = model["models"][grp]; X = df[m["features"]].to_numpy(float); mu = np.array(m["mu"]); sd = np.array(m["sd"])
    Z = (np.where(np.isnan(X), mu, X) - mu) / sd; outp = {}
    for t, c in m["targets"].items():
        outp[t] = np.maximum(c["b0"] + Z @ np.array(c["b"]), -5.0 if t in ("rush_yds",) else 0.0)
    return pd.DataFrame(outp, index=df.index)


# --------------------------------------------------------------------------------------------------- this week's file
DK_TEAM = {"LAR": "LA", "JAC": "JAX", "WSH": "WAS", "LVR": "LV"}


def norm_name(s: str) -> str:
    import re
    import unicodedata
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", re.sub(r"\b(jr|sr|ii|iii|iv|v)\b\.?", " ", s))


def site_starters(dk_doc: dict | None, max_age_h: float = 96, now: datetime | None = None) -> dict:
    """{team: normalised name of the quarterback DraftKings prices as the starter}: on each team, the dearest
    quarterback who is not listed out. The site's salaries are the freshest public word on who starts; a depth chart
    or last week's box score can be a week behind (a starter back from injury, a mid-season trade)."""
    if not dk_doc or not dk_doc.get("slates"):
        return {}
    try:
        age = ((now or datetime.now(timezone.utc)) - datetime.fromisoformat(dk_doc["fetched_at"])).total_seconds() / 3600
    except (KeyError, ValueError):
        return {}
    if age > max_age_h:
        return {}
    best = {}
    for s in sorted(dk_doc["slates"], key=lambda s: (s.get("format") != "classic", -(s.get("games") or 0))):   # classic slates first, biggest first
        seen = {}
        for r in s["players"]:
            _id, name, pos, roster, salary, team, _game, status = r[:8]
            if pos != "QB" or roster == "CPT" or str(status).upper() in ("O", "OUT", "IR", "D", "PUP", "SUSP", "NA"):
                continue
            team = DK_TEAM.get(team, team)
            if team not in seen or salary > seen[team][0]:
                seen[team] = (salary, norm_name(name))
        for team, (sal, nm) in seen.items():
            best.setdefault(team, nm)
    return best


MISS_MIN_AVG = 8.0      # the group that was measured: averaged 8+ DraftKings points over his last four games


def missed_games(weekly: pd.DataFrame, snaps: pd.DataFrame, games: pd.DataFrame, teams: dict, season: int, week: int) -> dict:
    """Players coming back from missed games (research log, run 10). `teams` is {player id: the team he is on this week}.
    For each running back, receiver or tight end whose last four games (two at least) averaged MISS_MIN_AVG or more
    DraftKings points: how many of that team's finished games this season he has sat out since he last played.
    Returns {player id: {"n": games missed, "last": the last week he played, "avg": that average}} for those who missed
    at least one. A player with no game this season is left out (nothing was measured for him). "Played" means a stat
    line or an offensive snap that week. The page shows this as a flag only: no number is applied."""
    if not len(weekly) or not teams:
        return {}
    w = weekly[weekly.position.isin(["RB", "WR", "TE"]) & weekly.player_id.isin(list(teams))]
    if not len(w):
        return {}
    st = stat_lines(w); st["pts"] = [points(r, "dk") for r in st.to_dict("records")]
    st = st.sort_values(["pid", "season", "week"])
    done = games[(games.game_type == "REG") & (games.season == season) & (games.week < week) & games.home_score.notna() & games.away_score.notna()]
    team_weeks = {}
    for g in done.itertuples():
        team_weeks.setdefault(g.home_team, []).append(int(g.week)); team_weeks.setdefault(g.away_team, []).append(int(g.week))
    sn = snaps[(snaps.season == season) & (snaps.week < week)] if len(snaps) else snaps
    snap_last = sn.groupby("pid").week.max().to_dict() if len(sn) else {}
    out = {}
    for pid, x in st.groupby("pid"):
        last4 = x.pts.tail(4)
        if len(last4) < 2 or float(last4.mean()) < MISS_MIN_AVG:
            continue
        this = x[x.season == season]
        last = max(int(this.week.max()) if len(this) else 0, int(snap_last.get(pid, 0) or 0))
        if not last:
            continue
        n = sum(1 for wk in team_weeks.get(teams[pid], []) if wk > last)
        if n >= 1:
            out[pid] = {"n": int(n), "last": int(last), "avg": round(float(last4.mean()), 1)}
    return out


def kicker_starters(cache: Path, season: int, week: int, teams) -> dict:
    """{team: (gsis_id, name, source)}: the one kicker expected to kick for each team this week. Every kicker whose
    latest game was for the team used to be projected, so an inactive or replaced kicker (Week 13 2026: Harrison
    Butker inactive, Justin Tucker kicking; Joshua Karty on the Rams' roster behind Brandon McManus) looked as good as
    the real one and the builder played him. Best source first: the newest depth chart's top place kicker who is not
    listed inactive or on reserve on this week's roster; then the only active kicker on this week's roster."""
    teams = set(teams); out = {}
    try:
        rw = pd.read_parquet(cache / f"roster_weekly_{season}.parquet", columns=["week", "team", "position", "gsis_id", "full_name", "status"])
        rw = rw[(rw.week == week) & (rw.position == "K")]
    except Exception:
        rw = None
    off = set(rw[rw.status.astype(str).str.upper() != "ACT"].gsis_id) if rw is not None else set()
    try:
        dc = pd.read_parquet(cache / f"depth_charts_{season}.parquet", columns=["dt", "team", "player_name", "gsis_id", "pos_abb", "pos_rank"])
        dc = dc[dc.pos_abb.isin(["PK", "K"]) & dc.team.isin(teams) & dc.gsis_id.notna()]
        dc = dc[dc.dt.astype(str) == dc.groupby("team").dt.transform("max").astype(str)].sort_values(["team", "pos_rank"])
        for t, g in dc.groupby("team"):
            for r in g.itertuples():
                if r.gsis_id not in off:
                    out[t] = (r.gsis_id, r.player_name, "depth chart"); break
    except Exception:
        pass
    if rw is not None:
        for t, g in rw[rw.status.astype(str).str.upper() == "ACT"].groupby("team"):
            if t in teams and t not in out and len(g) == 1:
                out[t] = (g.gsis_id.iloc[0], g.full_name.iloc[0], "roster")
    return out


def project(cache: Path = CACHE, outdir: Path = OUT, model_file: Path = MODEL_FILE) -> dict:
    model = json.loads(model_file.read_text()); slate = json.loads((outdir / "slate.json").read_text()); week = int(slate["week"])
    games = pd.read_csv(cache / "games.csv"); season = int(games[games.game_type == "REG"].season.max()) if "SEASON" not in os.environ else int(os.environ["SEASON"])
    season = int(json.loads((outdir / "meta.json").read_text()).get("season", season)) if (outdir / "meta.json").exists() else season
    weekly = read_weekly(cache, [season - 1, season]); players = pd.read_parquet(cache / "players.parquet")
    snaps = read_snaps(cache, [season - 1, season], players)
    # Every game of the slate week is projected as "not played yet", even once some have finished: the projection a
    # lineup was built on stays the same all week (results never leak into it), and late swap still sees every player.
    weekly = weekly[~((weekly.season == season) & (weekly.week >= week))]
    snaps = snaps[~((snaps.season == season) & (snaps.week >= week))]
    played = weekly[(weekly.season == season)]; through = int(played.week.max()) if len(played) else 0
    # the slate knows who is on each team this week, who is out, and each game's line
    sg = {g["game_id"]: g for g in slate["games"]}; team_game = {}; cand = {}; outs = {}
    for g in slate["games"]:
        for t in g["teams"]:
            team_game[t["team"]] = g
            for c in t.get("candidates", []):
                cand[c["gsis_id"]] = c
                if str(c.get("injury") or "").lower().startswith(("out", "doubt")):
                    outs.setdefault(t["team"], set()).add(c["gsis_id"])
            for r in t.get("removed", []) or []:
                outs.setdefault(t["team"], set()).add(r.get("gsis_id"))
    # the schedule row of each game this week must carry this week's line (the slate's, which is the freshest)
    games = games.copy()
    games.loc[(games.season == season) & (games.week >= week), ["home_score", "away_score", "result"]] = np.nan
    for gid, g in sg.items():
        mk = games.game_id == gid
        if mk.any():
            if g.get("spread_line") is not None:
                games.loc[mk, "spread_line"] = g["spread_line"]
            if g.get("total_line") is not None:
                games.loc[mk, "total_line"] = g["total_line"]
    # who to project: every skill player and kicker whose latest game was for a team playing this week (the slate's
    # team wins when it lists him), unless the slate removed him (injured reserve, traded away)
    sk = weekly[weekly.position.isin(SKILL + ["K"])].sort_values(["season", "week"]).drop_duplicates("player_id", keep="last")
    removed = {(t["team"], r.get("gsis_id")) for g in slate["games"] for t in g["teams"] for r in (t.get("removed") or [])}
    up, kup = [], []
    for r in sk.itertuples():
        team = (cand.get(r.player_id) or {}).get("team") or r.team
        # dropped only by the team he is on now (a player traded away is "removed" by his OLD team and plays for the new one)
        if team not in team_game or (team, r.player_id) in removed or (r.season < season and r.player_id not in cand):
            continue
        row = {"pid": r.player_id, "name": r.player_display_name, "pos": r.position, "team": team, "season": season, "week": week}
        if r.position == "K":
            row["_last"] = (int(r.season), int(r.week))
        (kup if r.position == "K" else up).append(row)
    # one kicker per team: the starter (depth chart, then roster), else whoever kicked for the team most recently
    k_start = kicker_starters(cache, season, week, team_game); kup_all, kup, k_src = kup, [], {}
    for t in sorted({u["team"] for u in kup_all} | set(k_start)):
        if t in k_start:
            pid, kname, src = k_start[t]
            row = next((dict(u) for u in kup_all if u["pid"] == pid), None) or {"pid": pid, "name": kname, "pos": "K", "season": season, "week": week}
            row["team"] = t
        else:
            row, src = dict(max((u for u in kup_all if u["team"] == t), key=lambda u: u["_last"])), "most recent kicker"
        kup.append(row); k_src[t] = src
    k_kept = {u["pid"] for u in kup}
    k_backup = [{"n": u["name"], "t": u["team"], "p": "K", "id": u["pid"], "why": "not the kicker this week (" + k_src.get(u["team"], "most recent kicker") + ")"} for u in kup_all if u["pid"] not in k_kept]
    for u in kup:
        u.pop("_last", None)
    for pid, c in cand.items():      # a slate player with no stat line yet still gets a row (and no projection)
        if not any(u["pid"] == pid for u in up) and c.get("pos") in SKILL:
            up.append({"pid": pid, "name": c.get("full_name") or c.get("player"), "pos": c["pos"], "team": c["team"], "season": season, "week": week})
    upc = pd.DataFrame(up)
    # Who starts at quarterback, best source first: DraftKings' salaries (when a recent import is on hand), then the
    # depth chart's QB1, then (inside build) whoever threw the most passes in the team's most recent game.
    try:
        site = site_starters(json.loads((outdir / "dfs_dk.json").read_text())) if (outdir / "dfs_dk.json").exists() else {}
    except ValueError:
        site = {}
    by_site = {u["pid"]: u["team"] for u in up if u["pos"] == "QB" and site.get(u["team"]) == norm_name(u["name"])}
    depth = [pid for pid, c in cand.items() if c.get("pos") == "QB" and c.get("depth_rank") == 1 and c.get("team") not in set(by_site.values())]
    upc.attrs["starters"] = list(by_site) + depth
    upc.attrs["kickers"] = pd.DataFrame(kup)[["pid", "name", "team", "season", "week"]] if kup else pd.DataFrame(columns=["pid", "name", "team", "season", "week"])
    # the upcoming games are not in the schedule's REG results yet for the merge: make sure they are present
    st, d, k = build(weekly, games, snaps, upcoming=upc, out=outs, consts=model.get("consts"))
    cur = st[(st.season == season) & (st.week == week) & (st.played == 0)]
    r2 = lambda v, n=2: None if v is None or v != v else round(float(v), n)
    # Which week's injury report the slate's statuses come from (the slate uses the newest report week it has, which
    # early in the week is LAST week's). The page shows the week and only acts on a report for the slate's own week.
    inj_week = None
    try:
        ij = pd.read_parquet(cache / f"injuries_{season}.parquet", columns=["week"]); ij = ij[ij.week <= week]
        inj_week = int(ij.week.max()) if len(ij) else None
    except Exception:
        inj_week = None
    out_players = {}
    for grp in ("QB", "RB", "WRTE"):
        e = cur[eligible(cur, grp)]
        if not len(e):
            continue
        pr = apply(model, grp, e)
        for (i, row), (_, p) in zip(e.iterrows(), pr.iterrows()):
            c = cand.get(row.pid) or {}; g = team_game[row.team]
            comp = {t: r2(p[t], 3) for t in pr.columns if t in COMPONENTS}
            td_src = "dfs model"
            if c.get("lambda") is not None and row.pos != "QB":      # the app's own tested touchdown model, when it rates him
                tot = (comp.get("rush_td") or 0) + (comp.get("rec_td") or 0)
                if tot > 0:
                    f_ = float(c["lambda"]) / tot; comp["rush_td"] = r2((comp.get("rush_td") or 0) * f_, 3); comp["rec_td"] = r2((comp.get("rec_td") or 0) * f_, 3); td_src = "app TD model"
            out_players[row.pid] = {"n": row["name"], "t": row.team, "p": row.pos, "o": g["home"] if g["away"] == row.team else g["away"], "g": g["game_id"], "c": comp,
                                    "opp": {"att": r2(p.get("att"), 1), "car": r2(p.get("car"), 1), "tgt": r2(p.get("tgt"), 1)}, "td_src": td_src,
                                    "u": {"tgt": r2(row.ew4_tgt, 1), "car": r2(row.ew4_car, 1), "tshare": r2(row.ew4_tshare, 3), "cshare": r2(row.ew4_cshare, 3), "snap": r2(row.ew4_snap, 3),
                                          "games": int(row.n_prev), "i10": c.get("i10"), "i5": c.get("i5_carries"), "ez": c.get("ez_targets")},
                                    "vac": {"tgt": r2(row.vac_tgt, 3), "car": r2(row.vac_car, 3)}, "inj": c.get("injury"), "depth": c.get("depth_rank"),
                                    "role": (c.get("role_change") or {}).get("dir"), "new_team": bool(row.team_changed),
                                    "thin": bool((row.pos == "QB" and (row.ew4_att if row.ew4_att == row.ew4_att else 0) < 15) or row.n_prev < 3)}
    no_proj = [{"n": r["name"], "t": r.team, "p": r.pos, "id": r.pid, "why": "backup quarterback" if r.pos == "QB" else "no recent role"} for _, r in cur.iterrows() if r.pid not in out_players]
    # back from missed games: a flag on the page, no number applied (a failure here must never stop the projections)
    try:
        for pid, m in missed_games(weekly, snaps, games, {pid: p["t"] for pid, p in out_players.items()}, season, week).items():
            out_players[pid]["miss"] = m
    except Exception as e:       # pragma: no cover - defensive
        print(f"missed-games flag skipped: {e}")
    # Where each team's projected quarterback really came from. DraftKings' starter is only the source when he is the
    # one projected: a starter the injury report on hand lists out is passed over, and the label has to say so.
    site_pid = {t: pid for pid, t in by_site.items()}; depth_set = set(depth); names = {u["pid"]: u["name"] for u in up}; qb_source = {}
    for pid, p in out_players.items():
        if p["p"] != "QB":
            continue
        t = p["t"]; sp = site_pid.get(t)
        if sp == pid:
            qb_source[t] = "DraftKings salaries"
        elif sp is not None and sp in outs.get(t, set()):
            qb_source[t] = f"DraftKings prices {names.get(sp, 'another quarterback')} as the starter, but the injury report on hand ({'Week ' + str(inj_week) if inj_week else 'week unknown'}) lists him out"
        elif sp is not None:
            qb_source[t] = f"DraftKings prices {names.get(sp, 'another quarterback')} as the starter, but he could not be projected"
        elif pid in depth_set:
            qb_source[t] = "depth chart"
        else:
            qb_source[t] = "most passes in the team's last game"
    dc = d[(d.season == season) & (d.week == week) & (d.played == 0)]; dst = {}
    if len(dc):
        for (i, row), v in zip(dc.iterrows(), apply(model, "DST", dc)["dst"]):
            dst[row.team] = {"mean": r2(v), "o": row.opp, "g": row.game_id, "opp_implied": r2(row.opp_implied, 1), "sacks": r2(row.d_sacks, 1), "tk": r2(row.d_tk, 1)}
    kc = k[(k.season == season) & (k.week == week) & (k.played == 0) & k.k_ew.notna()]; ks = {}
    if len(kc):
        for (i, row), v in zip(kc.iterrows(), apply(model, "K", kc)["kpts"]):
            ks[row.pid] = {"n": row["name"], "t": row.team, "mean": r2(v), "g": row.game_id, "src": k_src.get(row.team)}
            if bool(row.k_new):
                ks[row.pid]["new"] = True
    no_proj = k_backup + no_proj
    games_out = [{"g": g["game_id"], "away": g["away"], "home": g["home"], "kickoff_et": g.get("kickoff_et"), "spread": g.get("spread_line"), "total": g.get("total_line"),
                  "roof": g.get("roof"), "weather": g.get("weather"), "implied": {t["team"]: t.get("implied_points") for t in g["teams"]}} for g in slate["games"]]
    doc = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "season": season, "week": week, "stats_through_week": through,
           "model": {k_: model[k_] for k_ in ("name", "trained_through", "dist", "corr", "test", "notes") if k_ in model}, "percentiles": {"floor": 15, "ceiling": 85},
           "players": out_players, "dst": dst, "k": ks, "games": games_out, "no_projection": no_proj[:400], "qb_starter_source": qb_source, "inj_week": inj_week,
           "unavailable": ["projected ownership (no free reliable source: upload it with a projections file)", "routes run (not published during the season)"]}
    (outdir / "dfs.json").write_text(json.dumps(doc, separators=(",", ":")))
    return doc


# ------------------------------------------------------------------------------------------------- DraftKings import
DK = "https://www.draftkings.com"
DK_TYPES = {1: "classic", 96: "showdown"}      # DraftKings game type id -> the app's format


def _get(url: str, timeout: float = 45.0) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json, text/csv, */*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def dk_slate_rows(text: str) -> list[list]:
    """DraftKings salary file -> compact rows [id, name, position, roster position, salary, team, game info, status, avg points]."""
    rows = []
    for r in csv.DictReader(io.StringIO(text.lstrip("﻿"))):
        try:
            rows.append([str(r["ID"]).strip(), r["Name"].strip(), r["Position"].strip(), r["Roster Position"].strip(), int(float(r["Salary"])), r["TeamAbbrev"].strip(),
                         r["Game Info"].strip(), (r.get("Status") or "").strip(), float(r.get("AvgPointsPerGame") or 0)])
        except (KeyError, ValueError):
            continue
    return rows


FEE_BANDS = ((0, 5), (5, 25), (25, 100), (100, 500), (500, float("inf")))   # entry fee bands the DFS tab filters on: (low, high]
CASH_KINDS = ("double_up", "fifty_fifty", "h2h")


def pick_contests(lst: list[dict], per_slate: int = 40, per_band: int = 12, cash: int = 15) -> list[dict]:
    """Which of a slate's lobby contests to keep: the biggest prize pools (as before), plus the biggest of every entry fee
    band and of the cash games (double-ups, 50/50s, head-to-heads), so the page's fee and type filters have contests to
    show at every price. Biggest prize pool first; each contest kept once."""
    by_pool = sorted(lst, key=lambda c: -(c.get("prizes") or 0))
    keep, seen = [], set()
    def take(rows, n):
        for c in rows:
            if n <= 0:
                break
            if c.get("id") not in seen:
                seen.add(c.get("id")); keep.append(c); n -= 1
    take(by_pool, per_slate)
    for lo, hi in FEE_BANDS:
        take([c for c in by_pool if (lo < (c.get("fee") or 0) <= hi) or (lo == 0 and not c.get("fee"))], per_band)
    take([c for c in by_pool if c.get("kind") in CASH_KINDS], cash)
    return sorted(keep, key=lambda c: -(c.get("prizes") or 0))


def dk_fetch(outdir: Path = OUT, get=_get, sleep=time.sleep, now: datetime | None = None, max_slates: int = 30, per_slate: int = 40) -> dict:
    now = now or datetime.now(timezone.utc)
    lobby = json.loads(get(f"{DK}/lobby/getcontests?sport=NFL"))
    slates, failed = [], []
    for g in lobby.get("DraftGroups") or []:
        fmt = DK_TYPES.get(g.get("GameTypeId"))
        if not fmt or len(slates) >= max_slates:
            continue
        try:
            sleep(1.0)
            rows = dk_slate_rows(get(f"{DK}/lineup/getavailableplayerscsv?contestTypeId={g.get('ContestTypeId')}&draftGroupId={g.get('DraftGroupId')}").decode("utf-8", "replace"))
        except Exception as e:
            failed.append(f"{g.get('DraftGroupId')}: {type(e).__name__}"); continue
        if not rows:
            failed.append(f"{g.get('DraftGroupId')}: empty salary file"); continue
        label = "Main" if (g.get("DraftGroupTag") == "Featured" and fmt == "classic" and not (g.get("ContestStartTimeSuffix") or "").strip()) else (g.get("ContestStartTimeSuffix") or "").strip(" ()") or fmt.title()
        slates.append({"id": g.get("DraftGroupId"), "site": "dk", "format": fmt, "label": label, "start_et": str(g.get("StartDateEst") or "")[:16], "games": g.get("GameCount"),
                       "cols": ["id", "name", "pos", "roster", "salary", "team", "game", "status", "avg"], "players": rows})
    keep = {s["id"] for s in slates}; cs = {}
    for c in lobby.get("Contests") or []:
        if c.get("dg") in keep and c.get("gameTypeId") in DK_TYPES:
            a = c.get("attr") or {}
            kind = "double_up" if a.get("IsDoubleUp") == "true" else "fifty_fifty" if a.get("IsFiftyfifty") == "true" else "winner_take_all" if a.get("IsWinnerTakeAll") == "true" else "h2h" if c.get("m") == 2 else "tournament"
            cs.setdefault(c["dg"], []).append({"id": c.get("id"), "name": c.get("n"), "fee": c.get("a"), "field": c.get("m"), "entered": c.get("nt"), "max_per_user": c.get("mec"),
                                               "prizes": c.get("po"), "kind": kind, "guaranteed": a.get("IsGuaranteed") == "true"})
    contests = []
    for dg, lst in cs.items():
        contests += [dict(c, slate=dg) for c in pick_contests(lst, per_slate)]
    doc = {"fetched_at": now.isoformat(timespec="seconds"), "source": "DraftKings website (lobby list and salary export)", "slates": slates, "contests": contests, "failed": failed,
           "not_imported": "payout tables (DraftKings' api host refuses cloud access): enter the payout shape by hand"}
    if not slates:
        raise RuntimeError("DraftKings returned no NFL classic or showdown slate")
    tmp = outdir / "dfs_dk.json.tmp"; tmp.write_text(json.dumps(doc, separators=(",", ":"))); tmp.replace(outdir / "dfs_dk.json")
    return doc


# ------------------------------------------------------------------------------------- weekly archive and grading
# data/dfs_archive.json keeps what a later test needs and what DraftKings and the refresh overwrite every week: each
# slate's salaries as last seen before it locked, and the projection every player carried into his game. grade() adds
# what everyone then scored. data/dfs_results.json is the small copy the page reads (recent weeks only).
# Both steps only ever EXTEND an archive that is on hand: with no archive file they write nothing, so a refresh that
# failed to fetch the published one can never replace it with a shorter one.
ARCHIVE, RESULTS = "dfs_archive.json", "dfs_results.json"
ET = ZoneInfo("America/New_York")
PCOLS = ["name", "team", "pos", "game", "dk", "dk_floor", "dk_ceil", "fd", "fd_floor", "fd_ceil"]
RCOLS = ["name", "team", "pos", "game", "dk", "fd"]


def et_utc(s) -> datetime | None:
    """'2026-11-29T13:00' (Eastern time) -> the moment in UTC; None when unreadable."""
    try:
        return datetime.fromisoformat(str(s)[:16]).replace(tzinfo=ET).astimezone(timezone.utc)
    except (ValueError, TypeError):
        return None


def p_over(mean: float, th: float, cv: float) -> float:
    """Chance a yardage total reaches a bonus threshold (same formula as artifact/dfs.js pOver)."""
    mean = max(mean, 0.1); k = 1 / (cv * cv)
    return 0.5 * (1 - math.erf(((th / mean) ** (1 / 3) - (1 - 1 / (9 * k))) / math.sqrt(1 / (9 * k)) / math.sqrt(2)))


def mean_points(comp: dict, site: str, yard_cv: dict) -> float:
    """Projected fantasy points of a PROJECTED stat line: the expected yardage bonus counts in proportion to the chance
    of reaching it (same as artifact/dfs.js points(), which is what the page shows)."""
    s = SCORING[site]; p = sum(s[k] * float(comp.get(k) or 0) for k in COMPONENTS)
    return p + sum(b * p_over(float(comp[k]), th, yard_cv[k]) for k, (th, b) in s["bonus"].items() if float(comp.get(k) or 0) > 0 and yard_cv.get(k))


def curve(tab: dict, mu: float) -> list:
    """Outcome at each of the model's probabilities for a projection of mu (same rule as artifact/dfs.js outcomeCurve)."""
    m, q = tab["m"], tab["q"]; scale = tab.get("scale", True) is not False
    if mu <= m[0]:
        return [((v * mu / m[0]) if m[0] > 0 else v) if scale else v + (mu - m[0]) for v in q[0]]
    if mu >= m[-1]:
        return [v * mu / m[-1] if scale else v + (mu - m[-1]) for v in q[-1]]
    i = 0
    while i < len(m) - 2 and mu > m[i + 1]:
        i += 1
    w = (mu - m[i]) / (m[i + 1] - m[i])
    return [a * (1 - w) + b * w for a, b in zip(q[i], q[i + 1])]


# Bad weather (Derek's rules, Dec 6 2026; same as artifact/dfs.js WIND): an open-air game is flagged when its kickoff
# forecast has 15+ mph wind, or steady rain or snow (a 70%+ chance, or a moderate or heavy rain or snow forecast).
# QB, WR, TE and K there are counted at 85%, or 75% when windy and wet; RBs at 110%; defenses at 105%. The archive keeps the projection
# as the page showed it.
WIND = {"mph": 15.0, "wet_pct": 70.0, "keep": 0.85, "both": 0.75, "rb": 1.10, "dst": 1.05, "positions": ("QB", "WR", "TE", "K")}


def wind_keep(game: dict | None, pos: str) -> float:
    """1.0, or the bad-weather factor for this position in this game."""
    w = (game or {}).get("weather") or {}; roof = str((game or {}).get("roof") or w.get("roof") or "")
    if not roof.startswith("outdoor"):
        return 1.0
    mph, pct, sky = w.get("wind_mph"), w.get("precip_pct"), str(w.get("sky") or "")
    windy = mph is not None and float(mph) >= WIND["mph"]
    wet = (pct is not None and float(pct) >= WIND["wet_pct"]) or (re.search(r"heavy|moderate", sky, re.I) is not None and re.search(r"rain|snow|shower|sleet", sky, re.I) is not None)
    if not (windy or wet):
        return 1.0
    if pos == "RB":
        return WIND["rb"]
    if pos == "DST":
        return WIND["dst"]
    if pos in WIND["positions"]:
        return WIND["both"] if windy and wet else WIND["keep"]
    return 1.0


def _write(path: Path, doc: dict) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp"); tmp.write_text(json.dumps(doc, separators=(",", ":"))); tmp.replace(path)


def archive(outdir: Path = OUT, now: datetime | None = None) -> dict | None:
    """Keep this week's salaries and the projection each player carried into his game.
    A game's projections are rewritten on every run until it kicks off and never after. A game first seen after its
    kickoff is kept once and marked late. A slate is rewritten until it locks. Returns None (and writes nothing) when
    there is no archive file to extend."""
    f = outdir / ARCHIVE
    if not f.exists():
        return None
    arc = json.loads(f.read_text()); now = now or datetime.now(timezone.utc)
    arc.setdefault("weeks", {}); arc.setdefault("slates", {}); did = {"games_frozen": 0, "games_kept": 0, "slates_saved": 0, "slates_kept": 0}
    pf = outdir / "dfs.json"
    if pf.exists():
        proj = json.loads(pf.read_text()); model = proj.get("model") or {}; dist = model.get("dist") or {}; cv = dist.get("yard_cv") or {}
        probs = dist.get("probs") or []; lo = probs.index(0.15) if 0.15 in probs else 3; hi = probs.index(0.85) if 0.85 in probs else 9

        def fc(mean, site, pos):      # [projection, floor, ceiling] the way the page shows them
            if mean is None or mean != mean:
                return [None, None, None]
            m = max(float(mean), 0.0); tab = (dist.get(site) or {}).get(pos)
            if not tab:
                return [round(m, 2), None, None]
            c = curve(tab, max(m, 0.01)); return [round(m, 2), round(c[lo], 2), round(c[hi], 2)]

        wk = arc["weeks"].setdefault(f"{int(proj['season'])}-{int(proj['week']):02d}", {"season": int(proj["season"]), "week": int(proj["week"]), "games": {}, "pcols": PCOLS, "players": {}})
        fresh = set(); gby = {g["g"]: g for g in proj.get("games") or []}
        for g in proj.get("games") or []:
            ko = et_utc(g.get("kickoff_et")); started = ko is not None and now >= ko
            if started and g["g"] in wk["games"]:      # what he carried into the game is already kept
                did["games_kept"] += 1; continue
            wk["games"][g["g"]] = {"away": g["away"], "home": g["home"], "kickoff_et": g.get("kickoff_et"), "made_at": proj.get("generated_at"), "model": model.get("name"), "late": bool(started)}
            fresh.add(g["g"]); did["games_frozen"] += 1
        wk["players"] = {k: v for k, v in wk["players"].items() if v[3] not in fresh}
        for pid, v in (proj.get("players") or {}).items():
            if v.get("g") in fresh:
                kw = wind_keep(gby.get(v["g"]), v["p"])
                wk["players"][pid] = [v["n"], v["t"], v["p"], v["g"]] + fc(kw * mean_points(v["c"], "dk", cv), "dk", v["p"]) + fc(kw * mean_points(v["c"], "fd", cv), "fd", v["p"])
        for team, v in (proj.get("dst") or {}).items():
            if v.get("g") in fresh and v.get("mean") is not None:
                kw = wind_keep(gby.get(v["g"]), "DST")
                wk["players"]["DST:" + team] = [team, team, "DST", v["g"]] + fc(kw * v["mean"], "dk", "DST") + fc(kw * v["mean"], "fd", "DST")
        for pid, v in (proj.get("k") or {}).items():
            if v.get("g") in fresh and v.get("mean") is not None:
                kw = wind_keep(gby.get(v["g"]), "K")
                wk["players"][pid] = [v["n"], v["t"], "K", v["g"]] + fc(kw * v["mean"], "dk", "K") + fc(kw * v["mean"], "fd", "K")
    df = outdir / "dfs_dk.json"
    if df.exists():
        dk = json.loads(df.read_text()); cs = {}
        try:
            seen = datetime.fromisoformat(dk.get("fetched_at"))
        except (TypeError, ValueError):
            seen = now
        for c in dk.get("contests") or []:
            cs.setdefault(c.get("slate"), []).append(c)
        for sl in dk.get("slates") or []:
            key = str(sl.get("id")); start = et_utc(sl.get("start_et")); locked = start is not None and seen >= start
            if locked and key in arc["slates"]:        # the last look before it locked stays
                did["slates_kept"] += 1; continue
            games, rows = [], []
            for r in sl.get("players") or []:
                if sl.get("format") == "showdown" and r[3] == "CPT":      # the captain row is the same player at 1.5x the salary
                    continue
                if r[6] not in games:
                    games.append(r[6])
                row = [r[1], r[2], DK_TEAM.get(r[5], r[5]), r[4], games.index(r[6])]
                # DraftKings' own season average rides along (a plain yardstick for the projections later on). Rows kept
                # before this was added, and files without the average, stay in the shorter form: status only when set.
                rows.append(row + [r[7] or "", round(float(r[8]), 1)] if len(r) > 8 and r[8] is not None else row + ([r[7]] if r[7] else []))
            top = sorted(cs.get(sl.get("id"), []), key=lambda c: -(c.get("prizes") or 0))[:5]
            arc["slates"][key] = {"site": "dk", "format": sl.get("format"), "label": sl.get("label"), "start_et": sl.get("start_et"), "seen_at": dk.get("fetched_at"), "late": bool(locked), "games": games,
                                  "cols": ["name", "pos", "team", "salary", "game", "status", "dk_avg"], "players": rows,
                                  "contests": [[c.get("name"), c.get("fee"), c.get("field"), c.get("entered"), c.get("max_per_user"), c.get("prizes"), c.get("kind")] for c in top]}
            did["slates_saved"] += 1
    arc["version"] = 1; arc["updated_at"] = now.isoformat(timespec="seconds")
    _write(f, arc)
    return did


def actuals(weekly: pd.DataFrame, games: pd.DataFrame, snaps: pd.DataFrame, season: int, week: int):
    """What everyone scored in the week's finished games: ({key: [name, team, pos, game, DraftKings points, FanDuel
    points]}, {game: [away score, home score]}). Keys: the player id, or "DST:<team>". A game counts once its final
    score is on the schedule and both teams have stat lines. A player who was on the field without a stat line scores 0."""
    w = weekly[(weekly.season == season) & (weekly.week == week)] if len(weekly) else weekly
    g = games[(games.season == season) & (games.week == week) & (games.game_type == "REG") & games.home_score.notna() & games.away_score.notna()]
    if not len(w) or not len(g):
        return {}, {}
    have = set(w.team.unique()); done = g[g.home_team.isin(have) & g.away_team.isin(have)]
    if not len(done):
        return {}, {}
    tg = team_games(done); gid = dict(zip(tg.team, tg.game_id)); out = {}
    st = stat_lines(w[w.position.isin(SKILL)])
    for r in st.to_dict("records"):
        if r["team"] in gid:
            out[r["pid"]] = [r["name"], r["team"], r["pos"], gid[r["team"]], round(points(r, "dk"), 2), round(points(r, "fd"), 2)]
    if len(snaps):
        for r in snaps[(snaps.season == season) & (snaps.week == week)].itertuples():
            if r.pid not in out and r.team in gid:
                out[r.pid] = [r.name, r.team, r.pos, gid[r.team], 0.0, 0.0]
    for r in dst_lines(w, tg).itertuples():
        if r.dst == r.dst:
            out["DST:" + r.team] = [r.team, r.team, "DST", r.game_id, round(float(r.dst), 2), round(float(r.dst), 2)]
    for r in kicker_lines(w).itertuples():
        if r.team in gid:
            out[r.pid] = [r.name, r.team, "K", gid[r.team], round(float(r.kpts), 2), round(float(r.kpts), 2)]
    return out, {r.game_id: [int(r.away_score), int(r.home_score)] for r in done.itertuples()}


def _accuracy(rows: list) -> dict | None:
    """rows: (projection, floor, ceiling, result). Plain accuracy numbers, nothing fitted."""
    if not rows:
        return None
    p = np.array([r[0] for r in rows], float); a = np.array([r[3] for r in rows], float); n = len(rows)
    out = {"n": n, "avg_proj": round(float(p.mean()), 2), "avg_act": round(float(a.mean()), 2), "typical_miss": round(float(np.abs(a - p).mean()), 2),
           "above_ceil": round(float(np.mean([r[3] > r[2] for r in rows if r[2] is not None] or [np.nan])), 3), "below_floor": round(float(np.mean([r[3] < r[1] for r in rows if r[1] is not None] or [np.nan])), 3)}
    out = {k: (None if isinstance(v, float) and v != v else v) for k, v in out.items()}
    if n >= 8 and p.std() > 0 and a.std() > 0:
        out["correlation"] = round(float(np.corrcoef(p, a)[0, 1]), 3)
    return out


def summarize(wk: dict) -> dict:
    """How the kept projections did against the results, per site. The headline covers quarterbacks, running backs,
    receivers and tight ends who played (the same population the model was tested on); defenses and kickers are listed
    by position only. `dnp`: projected players with no result (inactive, or did not get on the field)."""
    res = wk.get("results") or {}; graded = {g for g, v in wk["games"].items() if v.get("score")}; late = {g for g, v in wk["games"].items() if v.get("late")} & graded

    def side(i, ri, which):
        rows, dnp = {}, 0
        for key, pr in wk["players"].items():
            if pr[3] not in which or pr[i] is None:
                continue
            r = res.get(key)
            if r is None:
                dnp += pr[2] in SKILL; continue
            rows.setdefault(pr[2], []).append((pr[i], pr[i + 1], pr[i + 2], r[ri]))
        s = _accuracy([x for pos in SKILL for x in rows.get(pos, [])]) or {"n": 0}
        s["dnp"] = int(dnp); s["by_pos"] = {pos: _accuracy(rows[pos]) for pos in SKILL + ["DST", "K"] if rows.get(pos)}
        return s

    out = {"games": len(wk["games"]), "games_graded": len(graded), "late_games": len(late), "dk": side(4, 4, graded), "fd": side(7, 5, graded)}
    if late and graded - late:
        out["before_kickoff"] = {"games": len(graded - late), "dk": side(4, 4, graded - late), "fd": side(7, 5, graded - late)}
    return out


def results_doc(arc: dict, now: datetime, keep: int = 6) -> dict:
    """The page's copy: the most recent graded weeks, each player's result beside the projection he carried in."""
    weeks = []
    for key in sorted(arc.get("weeks") or {}, reverse=True):
        wk = arc["weeks"][key]
        if not wk.get("results") or len(weeks) >= keep:
            continue
        pj = wk.get("players") or {}
        rows = [v[:6] + ([pj[k][4], pj[k][7]] if k in pj else [None, None]) for k, v in wk["results"].items()]
        weeks.append({"season": wk["season"], "week": wk["week"], "complete": all(g.get("score") for g in wk["games"].values()),
                      "games": {g: {k_: v[k_] for k_ in ("away", "home", "kickoff_et", "late", "score") if k_ in v} for g, v in wk["games"].items()},
                      "cols": RCOLS + ["dk_proj", "fd_proj"], "players": rows, "summary": wk.get("summary")})
    return {"generated_at": now.isoformat(timespec="seconds"), "source": "nflverse weekly player stats and final scores, scored with the app's copy of each site's rules",
            "note": "Points are the app's own count. A site can score a play differently or correct stats later, and no contest result is known to the app.", "weeks": weeks}


def grade(cache: Path = CACHE, outdir: Path = OUT, now: datetime | None = None, keep: int = 6, settle_days: int = 10) -> dict | None:
    """Fill in what everyone scored for every archived week whose games have finished, and how the kept projections
    did. A week is graded again on each run for `settle_days` after its last kickoff (late games, stat corrections) and
    left alone after that. Returns None (and writes nothing) when there is no archive file."""
    f = outdir / ARCHIVE
    if not f.exists():
        return None
    arc = json.loads(f.read_text()); now = now or datetime.now(timezone.utc); stamp = now.isoformat(timespec="seconds")
    games = pd.read_csv(cache / "games.csv"); by_season = {}; did = {"weeks_graded": [], "games_graded": 0}
    for key in sorted(arc.get("weeks") or {}):
        wk = arc["weeks"][key]; kos = [k for k in (et_utc(g.get("kickoff_et")) for g in wk["games"].values()) if k]
        if not kos or now < min(kos) or (wk.get("results") and (now - max(kos)).days > settle_days):
            continue
        season, week = int(wk["season"]), int(wk["week"])
        if season not in by_season:
            weekly = read_weekly(cache, [season])
            try:
                sn = read_snaps(cache, [season], pd.read_parquet(cache / "players.parquet"))
            except Exception:      # snap counts only add the players who played without a stat line
                sn = pd.DataFrame()
            by_season[season] = (weekly, sn)
        weekly, sn = by_season[season]
        res, scores = actuals(weekly, games, sn, season, week) if len(weekly) else ({}, {})
        scores = {g: v for g, v in scores.items() if g in wk["games"]}
        if not scores:
            continue
        wk["results"] = {**{k: v for k, v in (wk.get("results") or {}).items() if v[3] not in scores}, **{k: v for k, v in res.items() if v[3] in scores}}
        for g, sc in scores.items():
            wk["games"][g]["score"] = sc; wk["games"][g].setdefault("graded_at", stamp)
        wk["rcols"] = RCOLS; wk["summary"] = summarize(wk); did["weeks_graded"].append(key); did["games_graded"] += len(scores)
    if did["weeks_graded"]:
        arc["updated_at"] = stamp; _write(f, arc)
    _write(outdir / RESULTS, results_doc(arc, now, keep))
    return did


def main(argv=None) -> int:
    cmd = (argv or sys.argv[1:] or ["project"])[0]
    try:
        if cmd == "project":
            d = project(); print("dfs:", json.dumps({"players": len(d["players"]), "defenses": len(d["dst"]), "kickers": len(d["k"]), "week": d["week"], "no_projection": len(d["no_projection"])}))
        elif cmd == "dk":
            d = dk_fetch(); print("dfs_dk:", json.dumps({"slates": len(d["slates"]), "contests": len(d["contests"]), "failed": len(d["failed"])}))
        elif cmd == "archive":
            d = archive(); print("dfs archive:", json.dumps(d) if d is not None else "no archive file on hand, nothing kept")
        elif cmd == "grade":
            d = grade(); print("dfs grade:", json.dumps(d) if d is not None else "no archive file on hand, nothing graded")
    except Exception as e:     # never fails the refresh: the previous file stays
        print(f"dfs {cmd} FAILED (previous file kept): {type(e).__name__}: {str(e)[:200]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
