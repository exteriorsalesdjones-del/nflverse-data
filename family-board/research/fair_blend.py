"""Exchange prices in the blend (Nov 30 2026): does the blend do better with the exchanges' no-margin chance (fair_p,
from the OddsPapi feed) as its market input than with the books' raw implied chance (margin included)?

Same player-games for both (RB/WR/TE with a pregame feed price that also carried fair_p), graded on results.
Paired gain = log loss(raw blend) - log loss(fair blend), x1000, positive = exchange input better; 90% interval from
resampling games. Rule to switch (refresh/grade.py BLEND["market_input"]): 300+ player-games, the whole interval above
zero, and no position worse. Also reports calibration of each blend's chance.
Usage: FB_CACHE=.data/cache python research/fair_blend.py   (writes research/fair_blend_results.json)
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import shutil
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "refresh"))


def capture_mrows() -> list:
    tmp = Path(tempfile.mkdtemp())
    for f in (ROOT / "artifact" / "data").glob("*.json"):
        shutil.copy(f, tmp / f.name)
    os.environ["FB_OUT"] = str(tmp)
    import grade
    grade.D = tmp
    seen = []
    orig = grade.blend_live

    def spy(mrows, key="imp"):
        if not seen:
            seen.extend(mrows)
        return orig(mrows, key)
    grade.blend_live = spy
    grade.main(None)
    grade.blend_live = orig
    shutil.rmtree(tmp)
    return seen, grade


def main() -> dict:
    mrows, grade = capture_mrows()
    pos = grade._positions(); keep = set(grade.BLEND["positions"]); w = grade.BLEND["model_weight"]
    rows = [r for r in mrows if pos.get(r["pid"]) in keep and r.get("fair") is not None and 0 < r["p"] < 1 and 0 < r["imp"] < 1 and 0 < r["fair"] < 1]
    lg = lambda p: np.log(np.clip(p, .001, .999) / (1 - np.clip(p, .001, .999)))
    sig = lambda x: 1 / (1 + np.exp(-x))
    one = lambda p, y: -(y * np.log(np.clip(p, 1e-6, 1 - 1e-6)) + (1 - y) * np.log(1 - np.clip(p, 1e-6, 1 - 1e-6)))
    p = np.array([r["p"] for r in rows]); imp = np.array([r["imp"] for r in rows]); fair = np.array([r["fair"] for r in rows]); y = np.array([r["y"] for r in rows])
    raw_b = sig(w * lg(p) + (1 - w) * lg(imp)); fair_b = sig(w * lg(p) + (1 - w) * lg(fair))
    gain = one(raw_b, y) - one(fair_b, y)
    gid = np.array([r["game_id"] for r in rows]); games = sorted(set(gid)); idx = {g: np.where(gid == g)[0] for g in games}
    rng = np.random.default_rng(17); bs = []
    for _ in range(2000):
        pick = np.concatenate([idx[games[i]] for i in rng.integers(0, len(games), len(games))]); bs.append(gain[pick].mean())
    ps = np.array([pos[r["pid"]] for r in rows]); wk = np.array([r["week"] for r in rows])

    def cal(q):
        return [{"bin": f"{lo:.0%}-{hi:.0%}", "n": int(m.sum()), "pred": round(float(q[m].mean()), 3), "actual": round(float(y[m].mean()), 3)}
                for lo, hi in ((0, .1), (.1, .2), (.2, .3), (.3, .45), (.45, 1)) for m in [(q >= lo) & (q < hi)] if m.any()]
    res = {"n": len(rows), "games": len(games), "weeks": sorted({int(x) for x in wk}),
           "log_loss": {"model": round(float(one(p, y).mean()), 4), "raw_blend": round(float(one(raw_b, y).mean()), 4),
                        "fair_blend": round(float(one(fair_b, y).mean()), 4), "raw_price": round(float(one(imp, y).mean()), 4),
                        "fair_price": round(float(one(fair, y).mean()), 4)},
           "fair_vs_raw_gain_x1000": round(float(gain.mean()) * 1000, 2),
           "ci90_x1000": [round(float(np.percentile(bs, 5)) * 1000, 2), round(float(np.percentile(bs, 95)) * 1000, 2)],
           "by_pos_x1000": {k: round(float(gain[ps == k].mean()) * 1000, 2) for k in sorted(set(ps))},
           "by_pos_n": {k: int((ps == k).sum()) for k in sorted(set(ps))},
           "by_week_x1000": {str(k): round(float(gain[wk == k].mean()) * 1000, 2) for k in sorted(set(wk))},
           "avg": {"raw_implied": round(float(imp.mean()), 4), "fair": round(float(fair.mean()), 4), "scored": round(float(y.mean()), 4)},
           "calibration": {"raw_blend": cal(raw_b), "fair_blend": cal(fair_b)}}
    res["passes"] = bool(res["n"] >= 300 and res["ci90_x1000"][0] > 0 and min(res["by_pos_x1000"].values()) >= 0)
    Path(__file__).with_name("fair_blend_results.json").write_text(json.dumps(res, indent=1))
    return res


if __name__ == "__main__":
    print(json.dumps(main(), indent=1))
