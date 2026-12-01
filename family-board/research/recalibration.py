"""Recalibration test (Nov 30 2026): would re-fitting the model's chances on earlier weeks make them more accurate?

Data: artifact/data/predictions.json (chances saved before kickoff; weeks 1-9 are the rolling backtest for every
player who took a snap, weeks 10-12 the live top candidates per team), outcomes from touchdowns.json + played.json.
Every candidate is fitted ONLY on weeks before the week it predicts, then scored on that week.

Candidates (all on the log-odds scale):
  platt_all   logit(p') = a + b*logit(p), fitted on every earlier graded row (backtest + live)
  platt_live  same, fitted on earlier LIVE weeks only (the population the app shows); needs 150+ earlier rows
  shift_live  logit(p') = logit(p) + a, intercept only, earlier live weeks only
  platt_pos   a + b*logit(p) fitted separately for each position on every earlier row (QB/RB/WR/TE)
Scored on: live weeks (11-12 for the live-only fits, 10-12 otherwise) and the backtest weeks 2-9 (each needs 300+ earlier rows).
Adoption rule (the app's own): 90% interval of the log-loss gain (resampling games) above zero, and no position worse.
Usage: python research/recalibration.py   (writes research/recalibration_results.json)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
D = ROOT / "artifact" / "data"
CACHE = ROOT / ".data" / "cache"


def lg(p):
    p = np.clip(np.asarray(p, float), 1e-4, 1 - 1e-4)
    return np.log(p / (1 - p))


def sig(x):
    return 1 / (1 + np.exp(-np.asarray(x, float)))


def one_ll(p, y):
    p = np.clip(np.asarray(p, float), 1e-6, 1 - 1e-6)
    return -(y * np.log(p) + (1 - y) * np.log(1 - p))


def fit_platt(p, y, slope=True, ridge=1.0):
    """Logistic fit of y on logit(p), Newton steps, with a light pull toward (a=0, b=1) = no change."""
    x = lg(p); y = np.asarray(y, float)
    th = np.array([0.0, 1.0]); prior = np.array([0.0, 1.0])
    X = np.column_stack([np.ones_like(x), x]) if slope else np.ones((len(x), 1))
    if not slope:
        th = np.array([0.0]); prior = np.array([0.0])
    for _ in range(50):
        z = X @ th + (0 if slope else x)
        q = sig(z)
        g = X.T @ (q - y) + ridge * (th - prior)
        H = (X * (q * (1 - q))[:, None]).T @ X + ridge * np.eye(len(th))
        step = np.linalg.solve(H, g); th = th - step
        if np.abs(step).max() < 1e-8:
            break
    return th


def apply(th, p, slope=True):
    x = lg(p)
    return sig(th[0] + th[1] * x) if slope else sig(x + th[0])


def load_rows() -> pd.DataFrame:
    preds = json.loads((D / "predictions.json").read_text())
    games = {g["game_id"]: g for g in json.loads((D / "games.json").read_text())}
    played = json.loads((D / "played.json").read_text())
    scorers = {}
    for t in json.loads((D / "touchdowns.json").read_text()):
        scorers.setdefault(t["game_id"], set()).add(t.get("scorer_id"))
    pos = pd.read_parquet(CACHE / "players.parquet", columns=["gsis_id", "position"]).dropna().drop_duplicates("gsis_id").set_index("gsis_id").position.to_dict()
    rows = []
    for gid, ps in preds.items():
        g = games.get(gid)
        if not g or g.get("status") != "final" or gid not in played:
            continue
        on = set(played[gid])
        for pid, x in ps.items():
            if pid in on:
                rows.append({"game_id": gid, "week": g["week"], "pid": pid, "p": x["p"], "pos": pos.get(pid, "?"),
                             "live": "backtest" not in str(x.get("model")), "y": int(pid in scorers.get(gid, set()))})
    return pd.DataFrame(rows)


def rolling(v: pd.DataFrame, name: str) -> pd.Series:
    out = pd.Series(np.nan, index=v.index)
    for w in sorted(v.week.unique()):
        prior = v[v.week < w]; m = v.week == w
        if name == "platt_all" and len(prior) >= 300:
            out[m] = apply(fit_platt(prior.p, prior.y), v.p[m])
        elif name in ("platt_live", "shift_live"):
            pl = prior[prior.live]
            if len(pl) >= 150 and v.live[m].all():
                s = name == "platt_live"
                out[m] = apply(fit_platt(pl.p, pl.y, slope=s), v.p[m], slope=s)
        elif name == "platt_pos" and len(prior) >= 300:
            for ps in v.pos[m].unique():
                pp = prior[prior.pos == ps]; mm = m & (v.pos == ps)
                out[mm] = apply(fit_platt(pp.p, pp.y), v.p[mm]) if len(pp) >= 100 else v.p[mm]
    return out


def gain_report(v: pd.DataFrame, col: str) -> dict:
    s = v[v[col].notna()]
    if s.empty:
        return {"n": 0}
    gain = one_ll(s.p, s.y) - one_ll(s[col], s.y)     # positive = recalibrated chance better
    gid = s.game_id.to_numpy(); games = sorted(set(gid)); idx = {g: np.where(gid == g)[0] for g in games}
    rng = np.random.default_rng(13); bs = []
    g = gain.to_numpy()
    for _ in range(2000):
        pick = np.concatenate([idx[games[i]] for i in rng.integers(0, len(games), len(games))]); bs.append(g[pick].mean())
    return {"n": int(len(s)), "games": len(games), "weeks": sorted(int(w) for w in s.week.unique()),
            "gain_x1000": round(float(g.mean()) * 1000, 2),
            "ci90_x1000": [round(float(np.percentile(bs, 5)) * 1000, 2), round(float(np.percentile(bs, 95)) * 1000, 2)],
            "by_pos_x1000": {k: round(float(x.mean()) * 1000, 2) for k, x in gain.groupby(s.pos) if k in ("QB", "RB", "WR", "TE")},
            "by_week_x1000": {str(k): round(float(x.mean()) * 1000, 2) for k, x in gain.groupby(s.week)}}


def calib(s: pd.DataFrame, col: str) -> list:
    out = []
    for lo, hi in ((0, .1), (.1, .2), (.2, .3), (.3, .45), (.45, 1)):
        b = s[(s[col] >= lo) & (s[col] < hi)]
        if len(b):
            out.append({"bin": f"{lo:.0%}-{hi:.0%}", "n": int(len(b)), "pred": round(float(b[col].mean()), 3), "actual": round(float(b.y.mean()), 3)})
    return out


def main() -> dict:
    v = load_rows()
    names = ["platt_all", "platt_live", "shift_live", "platt_pos"]
    for n in names:
        v[n] = rolling(v, n)
    live = v[v.live]; bt = v[~v.live]
    res = {"rows": {"live": int(len(live)), "backtest": int(len(bt))},
           "live_calibration_now": calib(live, "p"),
           "live": {n: gain_report(live, n) for n in names},
           "backtest": {n: gain_report(bt, n) for n in names if n in ("platt_all", "platt_pos")}}
    for n in names:
        r = res["live"][n]
        res["live"][n]["passes"] = bool(r.get("n") and r["ci90_x1000"][0] > 0 and min(r["by_pos_x1000"].values()) >= 0)
        if r.get("n"):
            res["live"][n]["calibration_after"] = calib(live[live[n].notna()], n)
    full = fit_platt(v.p, v.y); fl = fit_platt(live.p, live.y)
    res["fit_today"] = {"platt_all": [round(float(t), 3) for t in full], "platt_live": [round(float(t), 3) for t in fl]}
    (Path(__file__).with_name("recalibration_results.json")).write_text(json.dumps(res, indent=1))
    return res


if __name__ == "__main__":
    r = main()
    json.dump({k: r[k] for k in ("rows", "fit_today")}, sys.stdout); print()
    for part in ("live", "backtest"):
        for n, x in r[part].items():
            print(part, n, x.get("n"), x.get("gain_x1000"), x.get("ci90_x1000"), x.get("by_pos_x1000"), x.get("passes", ""))
