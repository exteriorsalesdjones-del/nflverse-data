"""Download the free nflverse files research/prop_factors.py needs into a separate research cache (not the app's cache).

  python3 research/prop_factors_fetch.py .data/prop_cache      # about 150 MB
"""
import sys, urllib.request
from pathlib import Path
import pandas as pd

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
BASE = "https://github.com/nflverse/nflverse-data/releases/download"
files = {"games.csv": f"{BASE}/schedules/games.csv", "players.parquet": f"{BASE}/players/players.parquet"}
for y in range(2020, 2027):
    files[f"stats_player_week_{y}.parquet"] = f"{BASE}/stats_player/stats_player_week_{y}.parquet"
for y in range(2021, 2027):
    files[f"play_by_play_{y}.parquet"] = f"{BASE}/pbp/play_by_play_{y}.parquet"
    files[f"snap_counts_{y}.parquet"] = f"{BASE}/snap_counts/snap_counts_{y}.parquet"
    files[f"pbp_participation_{y}.parquet"] = f"{BASE}/pbp_participation/pbp_participation_{y}.parquet"
for name, url in files.items():
    dst = OUT / name
    if dst.exists():
        print(name, "have"); continue
    try:
        tmp = OUT / (name + ".part"); urllib.request.urlretrieve(url, tmp)
        d = (pd.read_csv if name.endswith(".csv") else pd.read_parquet)(tmp); tmp.replace(dst)
        print(name, "ok", len(d))
    except Exception as e:
        print(name, "FAILED", type(e).__name__, str(e)[:100])
