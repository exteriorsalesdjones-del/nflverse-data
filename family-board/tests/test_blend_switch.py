"""Blend market-input switch and price-source labels (refresh/grade.py, refresh/build_data.py).
Run: python tests/test_blend_switch.py"""
import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "refresh"))
os.environ.setdefault("FB_OUT", tempfile.mkdtemp())
import grade  # noqa: E402
import build_data as B  # noqa: E402

res = []


def check(name, cond):
    res.append(bool(cond)); print(("ok  " if cond else "FAIL"), name)


ok = {"n": 324, "ci90_x1000": [0.2, 6.5], "by_pos_x1000": {"RB": 2.4, "TE": 5.4, "WR": 2.8}}
check("passes: 300+, interval above zero, no position worse", grade.fair_switch_passes(ok))
check("fails under 300 rows", not grade.fair_switch_passes({**ok, "n": 299}))
check("fails when the interval reaches zero", not grade.fair_switch_passes({**ok, "ci90_x1000": [0.0, 6.5]}))
check("fails when a position is worse", not grade.fair_switch_passes({**ok, "by_pos_x1000": {"RB": 4, "TE": -0.1, "WR": 3}}))
check("fails on nothing", not grade.fair_switch_passes(None) and not grade.fair_switch_passes({}))

d = Path(tempfile.mkdtemp()); B.OUT = d


def write(grades=None, feed=None):
    for n, v in (("grades.json", grades), ("odds_feed.json", feed)):
        (d / n).unlink(missing_ok=True)
        if v is not None:
            (d / n).write_text(json.dumps(v))


raw_ok = {"n": 501, "gain_x1000": 9, "ci90_x1000": [3, 16]}
write({"blend_live": raw_ok, "blend_fair_live": {"n": 324, "gain_x1000": 10, "ci90_x1000": [3.5, 17], "vs_raw": ok}})
s = B.blend_setting()
check("switches to the exchange input when the check passes", s["market_input"] == "fair" and s["enabled"])
check("auto-off follows the input in use", s["live"]["n"] == 324)
write({"blend_live": raw_ok, "blend_fair_live": {"n": 200, "vs_raw": {**ok, "n": 200}}})
s = B.blend_setting()
check("stays on raw prices until the check passes", s["market_input"] == "raw" and s["live"]["n"] == 501)
write({"blend_live": raw_ok, "blend_fair_live": {"n": 330, "gain_x1000": -9, "ci90_x1000": [-15, -2], "vs_raw": {**ok, "n": 330}}})
s = B.blend_setting()
check("blend switched off when the exchange blend scores worse than the model", s["market_input"] == "fair" and not s["enabled"])
write({})
s = B.blend_setting()
check("no grades: raw input, blend on", s["market_input"] == "raw" and s["enabled"] and s["fair_check"] is None)

write(feed={"ok": True, "books": ["DraftKings", "FanDuel"], "week": 12, "pulled_at": "2026-11-30T00:09:24+00:00", "rows": [{"x": 1}]})
st = B.price_feed_status(d)
check("feed working: listed as a source, nothing missing", st["connected"] and "OddsPapi" in st["source"]["name"] and st["not_connected"] is None and st["missing"] is None)
write(feed={"ok": False, "error": "timeout", "rows": []})
st = B.price_feed_status(d)
check("feed failing: says so, no stale key wording", not st["connected"] and "failed" in st["not_connected"] and "PropLine" not in st["not_connected"])
write()
st = B.price_feed_status(d)
check("no feed file: not set up", not st["connected"] and "not set up" in st["missing"])

print(f"\n{sum(res)} passed, {len(res) - sum(res)} failed"); sys.exit(0 if all(res) else 1)
