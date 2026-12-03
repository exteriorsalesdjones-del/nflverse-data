import json, sys
import numpy as np, pandas as pd
allp = pd.read_parquet(sys.argv[1]); out = {}
for col in ("role", "role2"):
    z = allp[["game_id", "team", "opp", col, "z", "pid"]].rename(columns={col: "role"}); corr = {"same": {}, "opp": {}}
    for kind in ("same", "opp"):
        a = z.rename(columns={"role": "ra", "z": "za", "pid": "pa"}); b = z.rename(columns={"role": "rb", "z": "zb", "pid": "pb"})
        m = a.merge(b, on=["game_id", "team"]) if kind == "same" else a.merge(b, left_on=["game_id", "team"], right_on=["game_id", "opp"])
        if kind == "same":
            m = m[m.pa != m.pb]
        for (ra, rb), g in m.groupby(["ra", "rb"]):
            if len(g) >= 150 and (ra <= rb or kind == "opp"):
                corr[kind][f"{ra}|{rb}"] = round(float(np.corrcoef(g.za, g.zb)[0, 1]), 3)
    out[col] = corr
json.dump(out, open(sys.argv[2], "w"), indent=1)
for k in ("QB|WR1", "QB|WR2", "QB|WR", "QB|TE1", "QB|TE", "WR1|WR2", "TE1|WR1", "TE1|WR2", "RB|WR2", "QB|RB", "DST|RB"):
    print("same", k, out["role2"]["same"].get(k), "| coarse", out["role"]["same"].get(k))
for k in ("QB|QB", "QB|WR1", "QB|WR2", "QB|TE1", "WR1|WR1", "WR1|WR2", "WR2|WR2", "DST|QB", "QB|DST", "TE1|TE1"):
    print("opp", k, out["role2"]["opp"].get(k), "| coarse", out["role"]["opp"].get(k))
