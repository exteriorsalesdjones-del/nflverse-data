"""Run 18: a copy of Friday's live slate file with each candidate's status taken from Saturday morning's public
injury report, by the same rule the full refresh uses (the newest report week up to the slate's week; the player's row;
its game status). Nothing else in the file is changed. Writes only into the scratch folder."""
import sys, json, collections
import pandas as pd
S = sys.argv[1]
slate = json.load(open(S + "/run17/live/data/slate.json")); week = slate["week"]
inj = pd.read_parquet(S + "/run18/cache/injuries_2026.parquet"); inj = inj[inj.week == inj[inj.week <= week].week.max()]
m = {r.gsis_id: r for r in inj.itertuples()}
nz = lambda v: None if v is None or v != v or v == "" else v
before, after, changed = collections.Counter(), collections.Counter(), []
for g in slate["games"]:
    for t in g["teams"]:
        for c in t.get("candidates", []):
            before[str(c.get("injury"))] += 1
            ir = m.get(c["gsis_id"]); st = nz(getattr(ir, "report_status", None)) if ir is not None else None
            if st and st != c.get("injury"):
                changed.append((c.get("full_name"), t["team"], st)); c["injury"] = st
                if st in ("Out", "Doubtful"): c["quality"] = "unavailable"
            after[str(c.get("injury"))] += 1
json.dump(slate, open(S + "/run18/out/slate.json", "w"))
print("report week used:", int(inj.week.max()), "| candidates:", sum(before.values()), "| status before:", dict(before), "| after:", dict(after))
print("Out or Doubtful:", [f"{n} ({t}, {s})" for n, t, s in changed if s != "Questionable"])
print("Questionable:", [f"{n} ({t})" for n, t, s in changed if s == "Questionable"])
