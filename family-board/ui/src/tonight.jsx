import { useState } from "react";
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, MenuItem, Stack, TextField, Typography } from "@mui/material";
import DFS from "../../artifact/dfs.js";
import { FB, toast, readContestShots } from "./store.js";
import { U, Sec, Est, FileButton, money, f1, pc, shortContest, fromDk, newContest, scriptPick, tick } from "./dfs.jsx";
import { stampCfg } from "./tracker.jsx";   // results tracker (Dec 7 2026)

/* "Your contests tonight" (Dec 7 2026, Derek's "All five"). The work done by hand in chat that day, in the app:
   1. load every contest he entered on this slate (entries file, a screenshot of his Upcoming list, or the lobby list),
   2. a plan card per contest (risk level and why, captain, overlap, Bolder / Safer),
   3. a game-script plan for a multi-entry contest (how many, which scripts, captains to avoid, salary left unused),
   4. one sheet for the night (every lineup by contest, players to confirm before lock, one upload file).
   Single-entry contests: DFS.buildForContests. Multi-entry: DFS.gppBuild. Nothing here reaches DraftKings. */

const N = () => (U.night = U.night || { rows: [], res: null, checked: {}, more: false, err: null });
const LEAVES = [0, 300, 500, 1000, 1500];
const tone = { safer: "success", balanced: "primary", bold: "warning" };
const timeEt = (ms) => (ms ? FB.fmtEt(ms, {}) + " ET" : "—");

function rowFor(c, n) { const max = +c.max_per_user || 1; return { id: String(c.id), c, n: Math.max(1, Math.min(n || (max > 1 ? Math.min(5, max) : 1), max, DFS.MAX_LINEUPS)), table: null, tableText: "", avoid: null, scripts: null, leave: max > 1 ? DFS.GPP.leave : 0, payOpen: false }; }

export function NightSection({ slate, pool, rl, proj, dkList, doc, persist, download, baseFor, re }) {
  const night = N(); const [busy, setBusy] = useState(null); const [reading, setReading] = useState(false); const [pickOpen, setPickOpen] = useState(false);
  const model = (proj && proj.model) || {};
  const list = dkList.filter((c) => !DFS.isCash(c));
  const add = (c, n) => { if (night.rows.some((r) => r.id === String(c.id))) { if (n) night.rows.find((r) => r.id === String(c.id)).n = n; return; } night.rows.push(rowFor(c, n)); };
  const done = (msg) => { night.res = null; toast(msg); re(); };

  const onEntries = (text) => { const ef = DFS.readEntriesFile(text); if (!ef.entries.length) { toast(ef.problems[0] || "No entries found in that file."); return; }
    U.entries = ef; const by = {}; ef.entries.forEach((e) => { (by[e.contestId] = by[e.contestId] || { id: e.contestId, name: e.contestName, fee: e.fee, n: 0 }).n++; });
    const m = DFS.matchContests(Object.values(by), dkList); let k = 0, miss = [];
    m.forEach(({ row, contest }) => { if (contest) { add(contest, row.n); k++; } else miss.push(row.name || row.id); });
    done(`${k} contest${k === 1 ? "" : "s"} from your entries file${miss.length ? `; not on this slate: ${miss.slice(0, 3).join(", ")}` : ""}.`); };
  async function onShots(files) { setReading(true);
    try { const rows = await readContestShots(files, "contests"); if (rows) { const m = DFS.matchContests(rows, dkList); let k = 0; const miss = [];
        m.forEach(({ row, contest }) => { if (contest) { add(contest, row.entries); k++; } else miss.push(row.name); });
        done(`Read ${rows.length} contest${rows.length === 1 ? "" : "s"}: ${k} matched on this slate${miss.length ? `; not matched: ${miss.slice(0, 3).join(", ")}` : ""}. Check the entry counts below.`); } }
    finally { setReading(false); } }
  async function onPayout(r, files) { setReading(true);
    try { const p = await readContestShots(files, "payout"); if (p && p.rows.length) { r.table = p.rows.map((x) => [x[0], x[1], x[2]]); r.tableText = p.rows.map((x) => `${x[0] === x[1] ? x[0] : x[0] + "-" + x[1]}: ${x[2]}`).join("\n"); done(`Read ${p.rows.length} payout lines for ${shortContest(r.c.name)}.`); }
      else if (p !== null) toast("No payout lines found in that picture."); }
    finally { setReading(false); } }

  const rows = night.rows, singles = rows.filter((r) => r.n === 1), multis = rows.filter((r) => r.n > 1), total = rows.reduce((s, r) => s + r.n, 0);
  const sp = rl.single ? scriptPick(pool, proj) : null, T = rl.single ? DFS.gppTemplates(pool, { odds: sp && sp.odds }) : [], chalk = rl.single ? DFS.chalkCaptains(pool, 2) : [];
  const byId = Object.fromEntries(pool.players.map((p) => [p.id, p]));
  const canBuild = rows.length > 0 && !busy && (!multis.length || rl.single);
  // single-entry contests whose payout has not been read: Build all goes by the field size for these (their chip)
  const noPay = singles.filter((r) => DFS.contestRisk({ ...fromDk(r.c), table: r.table }).src !== "table");

  async function buildAll() {
    night.err = null; night.res = null; setBusy([0, "Starting"]); await tick();
    try {
      const base = baseFor(), out = { at: new Date().toISOString(), slateKey: slate.key, single: null, multi: [], warnings: [] }, parts = (singles.length ? 1 : 0) + multis.length; let part = 0;
      const prog = (f, t) => setBusy([(part + f) / parts, t]);
      // lineups he already saved on this slate's other contests: the new single-entry lineups stay apart from them
      const ids = new Set(rows.map((r) => r.id)), apart = doc.lineups.filter((l) => { const sc = doc.contests && doc.contests[l.cid], sid = String((sc && sc.siteId) || String(l.cid).replace(/^dk/, "")); return dkList.some((c) => String(c.id) === sid) && !ids.has(sid); });
      if (singles.length) { const r = await DFS.buildForContests(pool, model, { ...base, contest: undefined, existing: [], allowOne: true, odds: sp && sp.odds, byRisk: true, leadBack: rl.single && night.leadBack !== false, lowScore: rl.single && night.lowScore !== false, keepApart: apart.map((l) => DFS.unpack(l.saved, pool, rl)) }, singles.map((x) => ({ ...fromDk(x.c), table: x.table, id: "dk" + x.c.id })), prog, tick);
        if (r.error) out.warnings.push("Single-entry contests: " + r.error); else out.single = r; part++; }
      for (const m of multis) { const c = { ...fromDk(m.c), table: m.table };
        const r = await DFS.gppBuild(pool, model, base, c, { n: m.n, scripts: m.scripts || T.map((t) => t.id), avoid: m.avoid || chalk, leave: m.leave, odds: sp && sp.odds }, prog, tick);
        if (r.error) out.warnings.push(shortContest(m.c.name) + ": " + r.error); else out.multi.push({ id: m.id, res: r }); part++; }
      if (!out.single && !out.multi.length) night.err = out.warnings.join(" ") || "Nothing could be built."; else night.res = out;
    } catch (e) { night.err = "The build stopped: " + ((e && e.message) || e); }
    setBusy(null); re();
  }

  return (
    <Sec id="night" title="Your contests tonight" sub="Load the contests you entered on this slate and build every lineup at once, each matched to its contest. To build for one contest, use the Contest and Build steps below.">
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        <FileButton label="Upload my entries file" onText={onEntries} testid="dfs-night-entries" />
        <Button component="label" variant="outlined" sx={{ minHeight: 44 }} disabled={reading} data-testid="dfs-night-shot">{reading ? "Reading…" : "Read a screenshot of my contests"}
          <input hidden type="file" accept="image/*" multiple onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ""; if (f.length) onShots(f); }} /></Button>
        <Button variant="outlined" sx={{ minHeight: 44 }} onClick={() => setPickOpen(!pickOpen)} disabled={!list.length} data-testid="dfs-night-pick">{pickOpen ? "Done picking" : "Pick from the lobby list"}</Button>
      </Stack>
      <Est>DraftKings entries file: on a computer, Upcoming → Edit Entries → Download. Screenshot: your Upcoming list in the app; it is read by Claude and matched to this slate's lobby list.</Est>
      {pickOpen && <Box sx={{ display: "grid", gap: 0.25 }} data-testid="dfs-night-list">
        {list.slice().sort((a, b) => (+a.fee || 0) - (+b.fee || 0)).filter((c) => +c.field >= 50).map((c) => { const on = rows.some((r) => r.id === String(c.id));
          return <FormControlLabel key={c.id} control={<Checkbox size="small" checked={on} onChange={() => { if (on) night.rows = rows.filter((r) => r.id !== String(c.id)); else add(c); night.res = null; re(); }} />}
            label={`${shortContest(c.name)}: ${money(c.fee)}, ${(+c.field || 0).toLocaleString()} entries, ${+c.max_per_user > 1 ? `${c.max_per_user} max` : "single entry"}`} />; })}
        <Est>Contests with fewer than 50 entries are left off this list.</Est></Box>}

      {rows.map((r) => { const risk = DFS.contestRisk({ ...fromDk(r.c), table: r.table }), max = +r.c.max_per_user || 1;
        return <Box key={r.id} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25, display: "grid", gap: 0.75 }} data-testid="dfs-night-row">
          <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{shortContest(r.c.name)}</Typography>
            <Chip size="small" label={risk.label} color={tone[risk.level]} data-testid="dfs-night-risk" />
          </Stack>
          <Typography variant="body2">{money(r.c.fee)} entry · {(+r.c.field || 0).toLocaleString()} entries · {max > 1 ? `up to ${max} each` : "single entry"}</Typography>
          <Est data-testid="dfs-night-why">{risk.label}: {risk.why}.</Est>
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            {max > 1 && <TextField select size="small" label="My lineups" value={r.n} onChange={(e) => { r.n = +e.target.value; night.res = null; re(); }} sx={{ width: 120 }} slotProps={{ htmlInput: { "data-testid": "dfs-night-n" } }}>
              {Array.from({ length: Math.min(max, DFS.MAX_LINEUPS) }, (_, i) => i + 1).map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}</TextField>}
            <Button size="small" component="label" disabled={reading} data-testid="dfs-night-payshot">{r.table ? "Payout read: replace" : "Read payout screenshot"}
              <input hidden type="file" accept="image/*" multiple onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ""; if (f.length) onPayout(r, f); }} /></Button>
            <Button size="small" onClick={() => { r.payOpen = !r.payOpen; re(); }}>{r.payOpen ? "Hide payout" : "Type payout"}</Button>
            <Button size="small" color="inherit" onClick={() => { night.rows = rows.filter((x) => x !== r); night.res = null; re(); }}>Remove</Button>
          </Stack>
          {r.payOpen && <TextField size="small" multiline minRows={2} label="Payout (one line per place or range, e.g. 1: 4000 / 2-5: 500)" value={r.tableText} onChange={(e) => { r.tableText = e.target.value; const t = DFS.parsePayoutTable(e.target.value); r.table = t.length ? t : null; night.res = null; re(); }} />}
          {r.n > 1 && rl.single && <GppPlan r={r} T={T} chalk={chalk} byId={byId} pool={pool} re={() => { night.res = null; re(); }} />}
          {r.n > 1 && !rl.single && <Alert severity="info" sx={{ borderRadius: 2 }}>Game-script plans are for Showdown slates. For several lineups in this contest, use the Contest and Build steps.</Alert>}
        </Box>; })}

      {rows.length > 0 && <>
        {noPay.length > 0 && <Alert severity="warning" sx={{ borderRadius: 2 }} data-testid="dfs-night-nopay">No payout read for {noPay.map((r) => shortContest(r.c.name)).join(", ")}. {noPay.length === 1 ? "Its lineup is" : "Their lineups are"} picked from the field size alone; read each payout screenshot (Payout) for a better pick.</Alert>}
        {rl.single && singles.length > 1 && <FormControlLabel control={<Checkbox size="small" checked={night.leadBack !== false} onChange={() => { night.leadBack = night.leadBack === false; night.res = null; re(); }} data-testid="dfs-night-leadback" />}
          label={<Typography variant="body2">Always include one lineup with the favorite's lead running back at captain, plus that team's kicker and defense</Typography>} />}
        {rl.single && singles.length > 2 && <FormControlLabel control={<Checkbox size="small" checked={night.lowScore !== false} onChange={() => { night.lowScore = night.lowScore === false; night.res = null; re(); }} data-testid="dfs-night-lowscore" />}
          label={<Typography variant="body2">Always include one lineup for a close, low-scoring game: a kicker or defense at captain, with both defenses</Typography>} />}
        {busy ? <Box aria-live="polite"><LinearProgress variant="determinate" value={Math.round(busy[0] * 100)} /><Est>{busy[1]}…</Est></Box>
          : <Button variant="contained" size="large" onClick={buildAll} disabled={!canBuild} sx={{ minHeight: 48 }} data-testid="dfs-night-go">{night.res ? "Rebuild all" : `Build all ${total} lineup${total === 1 ? "" : "s"}`}</Button>}
        <Est>{singles.length > 0 ? `Single-entry contests get one lineup each, each with its own ${rl.single ? "captain" : "quarterback"} and few players in common, picked by its contest's chip: Safer for how often it cashes, Bold for a shot at the top 1%, Balanced for prize money back. ` : ""}{multis.length > 0 ? "A multi-entry contest gets one lineup per game script, each with its own captain. " : ""}Entry cost: {money(rows.reduce((s, r) => s + (+r.c.fee || 0) * r.n, 0))}.</Est>
      </>}
      {night.err && <Alert severity="error" sx={{ borderRadius: 2 }} data-testid="dfs-night-error">{night.err}</Alert>}
      {night.res && night.res.slateKey === slate.key && <NightPlan night={night} rows={rows} rl={rl} pool={pool} model={model} slate={slate} doc={doc} persist={persist} download={download} re={re} />}
    </Sec>
  );
}

function GppPlan({ r, T, chalk, byId, pool, re }) {
  const scripts = r.scripts || T.map((t) => t.id), avoid = r.avoid || chalk;
  const caps = [...new Set(T.flatMap((t) => t.cpt).concat(chalk))].map((id) => byId[id]).filter(Boolean).sort((a, b) => (b.proj || 0) - (a.proj || 0)).slice(0, 10);
  return <Box sx={{ display: "grid", gap: 0.5, pl: 1, borderLeft: 3, borderColor: "divider" }} data-testid="dfs-night-gpp">
    <Typography variant="body2" sx={{ fontWeight: 600 }}>Game scripts ({scripts.length} picked; {r.n} lineup{r.n > 1 ? "s" : ""} go around them in turn)</Typography>
    <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1 }}>
      {T.map((t) => <FormControlLabel key={t.id} control={<Checkbox size="small" checked={scripts.includes(t.id)} onChange={() => { const s = scripts.includes(t.id) ? scripts.filter((x) => x !== t.id) : scripts.concat([t.id]); r.scripts = s.length ? s : scripts; re(); }} />} label={t.label} />)}</Box>
    <Typography variant="body2" sx={{ fontWeight: 600 }}>Captains to avoid</Typography>
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }} data-testid="dfs-night-avoid">
      {caps.map((p) => { const on = avoid.includes(p.id); return <Chip key={p.id} size="small" label={p.name} color={on ? "warning" : "default"} variant={on ? "filled" : "outlined"} onClick={() => { r.avoid = on ? avoid.filter((x) => x !== p.id) : avoid.concat([p.id]); re(); }} />; })}</Box>
    <Est>{pool.hasOwnership ? "Picked at first: the two most-owned captains in your file." : "Picked at first: the two highest projections, usually the most-picked captains. With no ownership file, how many others pick a lineup can't be estimated."} They can still be in a lineup, just not as captain.</Est>
    <TextField select size="small" label="Salary to leave unused" value={r.leave} onChange={(e) => { r.leave = +e.target.value; re(); }} sx={{ width: 210 }} slotProps={{ htmlInput: { "data-testid": "dfs-night-leave" } }}>
      {LEAVES.map((v) => <MenuItem key={v} value={v}>{v ? `At least ${money(v)}` : "None"}</MenuItem>)}</TextField>
    <Est>Lineups that spend the full cap are the ones most often copied by others; leaving some unused makes an exact duplicate less likely.</Est>
  </Box>;
}

function NightPlan({ night, rows, rl, pool, model, slate, doc, persist, download, re }) {
  const res = night.res, single = res.single, A = single ? single.lineups : [];
  const groups = [];   // [{ row, lineups: [{ lu, j (single index) }] , set }]
  rows.forEach((r) => { if (r.n === 1) { const j = A.findIndex((l) => l.forContest && String(l.forContest.siteId) === r.id); if (j >= 0) groups.push({ row: r, kind: "single", items: [{ lu: A[j], j }] }); }
    else { const m = res.multi.find((x) => x.id === r.id); if (m) groups.push({ row: r, kind: "multi", items: m.res.lineups.map((lu) => ({ lu })), m: m.res }); } });
  const all = groups.flatMap((g) => g.items.map((it) => it.lu));
  const shared = (a, b) => { const s = new Set(a.slots.map((x) => x.player.id)); return b.slots.filter((x) => s.has(x.player.id)).length; };
  const most = (lu) => Math.max(0, ...all.filter((o) => o !== lu).map((o) => shared(lu, o)));
  const shift = (j, dir) => { const r = DFS.shiftPick(single, j, dir, rl); if (r.error) { toast(r.error); return; } single.lineups[j] = r.lineup; toast((dir === "bold" ? "Swapped in a bolder lineup" : "Swapped in a safer lineup") + (r.shared ? `. It shares up to ${r.shared} players with another of tonight's lineups.` : ".")); re(); };
  const cl = DFS.checkList(all, pool), checked = night.checked;
  const ef = U.entries && U.entries.site === slate.site && U.entries.slots.length === rl.slots.length ? U.entries : null;
  const fill = () => { const assign = {}; groups.forEach((g) => { const mine = ef.entries.filter((e) => e.contestId === g.row.id), order = mine.filter((e) => e.cells.every((c) => !c)).concat(mine.filter((e) => e.cells.some((c) => c)));
      g.items.forEach((it, i) => { if (order[i]) assign[order[i].entryId] = it.lu; }); });
    const out = DFS.exportEntries(ef, assign, rl); download("DKEntries-tonight.csv", out.text); toast(`${out.changed} entr${out.changed === 1 ? "y" : "ies"} filled in. Upload it on DraftKings (Edit Entries) to make the change real.`); };
  async function saveAll() { const now = new Date().toISOString(); let next = doc, n = 0;
    groups.forEach((g) => { const cid = "dk" + g.row.id; g.items.forEach((it, i) => { if (next.lineups.some((x) => x.cid === cid && x.saved.key === it.lu.key)) return; n++;
      next = { ...next, contests: { ...next.contests, [cid]: { ...newContest(slate, rl), ...fromDk(g.row.c), table: g.row.table || null, id: cid, slateKey: slate.key, slateLabel: slate.label || rl.name, slateId: slate.slateId || null } },
        lineups: next.lineups.concat([{ id: "l" + Date.now() + "n" + n, cid, saved: DFS.pack(it.lu), savedAt: now, entered: false, cfg: stampCfg(pool, rl, it.lu, "tonight") }]) }; }); });
    if (!n) { toast("Already saved."); return; } if (await persist(next)) toast(`${n} lineup${n > 1 ? "s" : ""} saved in the app under their contests. Not entered on DraftKings until you upload or type them there.`); }
  const text = () => groups.map((g) => `${shortContest(g.row.c.name)} (${money(g.row.c.fee)})\n` + g.items.map((it) => "  " + lineText(it.lu, rl)).join("\n")).join("\n\n");

  return (<Box sx={{ display: "grid", gap: 1.25 }} data-testid="dfs-night-plan">
    {res.warnings.map((w, i) => <Alert key={i} severity="warning" sx={{ borderRadius: 2 }}>{w}</Alert>)}
    {single && single.warnings && single.warnings.filter((w) => !/^No payout read for /.test(w)).map((w, i) => <Alert key={"s" + i} severity="warning" sx={{ borderRadius: 2 }}>{w}</Alert>)}
    {single && single.limits && <Est data-testid="dfs-night-limits">Single-entry lineups, as one set: your player limits held ({single.limits.text}).</Est>}
    {groups.map((g) => { const risk = DFS.contestRisk({ ...fromDk(g.row.c), table: g.row.table });
      return <Box key={g.row.id} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25, display: "grid", gap: 0.75 }} data-testid="dfs-night-card">
        <Stack direction="row" sx={{ gap: 1, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{shortContest(g.row.c.name)}</Typography><Chip size="small" label={risk.label} color={tone[risk.level]} /></Stack>
        <Est>{risk.label} because: {risk.why}.</Est>
        {g.items.map((it, i) => { const l = it.lu, fc = l.forContest, s = l.sim;
          return <Box key={i} sx={{ display: "grid", gap: 0.25 }} data-testid="dfs-night-lineup">
            {g.kind === "multi" && <Typography variant="body2" sx={{ fontWeight: 600 }}>{i + 1}. {l.script && l.script[0] ? l.script[0].label : "Lineup"}</Typography>}
            {g.kind === "single" && l.lowScore && <Typography variant="body2" sx={{ fontWeight: 600 }} data-testid="dfs-night-lowscore-tag">Built for a close, low-scoring game (a {l.slots[0].player.pos === "DST" ? "defense" : "kicker"} at captain, both defenses)</Typography>}
            {g.kind === "single" && l.leadBack && <Typography variant="body2" sx={{ fontWeight: 600 }} data-testid="dfs-night-leadback-tag">The favorite's lead back at captain ({l.script && l.script[0] ? l.script[0].label : "favorite controls the game"})</Typography>}
            <Typography variant="body2"><b>{l.slots[0].player.name}</b>{rl.single ? " captain" : ""} with {l.slots.slice(1).map((x) => x.player.name).join(", ")}</Typography>
            <Est>{money(l.salary)}{rl.cap - l.salary > 0 ? ` (${money(rl.cap - l.salary)} unused)` : ""} · {f1(l.proj)} projected{l.scriptProj ? ` (${f1(l.scriptProj)} if the script happens)` : ""} · top 1% in {(100 * ((fc && fc.top1) ?? (s && s.top1) ?? 0)).toFixed(1)}% of test runs{fc && fc.cash != null ? ` · cashed in ${Math.round(100 * fc.cash)}%` : ""} · shares at most {most(l)} players with your other lineups tonight{l.shifted ? ` · ${l.shifted === "bold" ? "bolder" : "safer"} pick` : ""}</Est>
            {g.kind === "single" && single.multi && single.multi.alt && <Stack direction="row" sx={{ gap: 1 }}>
              <Button size="small" variant="outlined" onClick={() => shift(it.j, "bold")} data-testid="dfs-night-bolder">Bolder</Button>
              <Button size="small" variant="outlined" onClick={() => shift(it.j, "safe")} data-testid="dfs-night-safer">Safer</Button></Stack>}
          </Box>; })}
        {g.kind === "multi" && g.m.set && <Est data-testid="dfs-night-gpp-set">As a set: at least one of the {g.items.length} reached the top 1% in {(100 * g.m.set.anyTop).toFixed(1)}% of {g.m.sims.toLocaleString()} test runs. Most players any two share: {g.m.maxShared}. Nobody is in more than {g.m.maxExp}.{g.m.limits ? ` Your player limits: ${g.m.limits.text}.` : ""}{g.m.avoid.length ? ` Not captain: ${g.m.avoid.map((id) => (pool.players.find((p) => p.id === id) || {}).name).filter(Boolean).join(", ")}.` : ""}</Est>}
      </Box>; })}
    <Est>Top-1% rates come from simulated slates against an assumed field, not real ownership, so they are rough guides, not odds. {pool.hasOwnership ? "" : "Duplicate risk can't be estimated without an ownership file."}</Est>

    <Box sx={{ border: 2, borderColor: "primary.main", borderRadius: 2, p: 1.25, display: "grid", gap: 0.75 }} data-testid="dfs-night-sheet">
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Tonight's sheet</Typography>
      <Typography variant="body2" data-testid="dfs-night-times">{all.length} lineup{all.length === 1 ? "" : "s"} in {groups.length} contest{groups.length === 1 ? "" : "s"}. Lineups lock at {timeEt(cl.lockAt)}. Teams name their inactive players about 90 minutes before kickoff: check at {timeEt(cl.confirmAt)}.</Typography>
      {cl.players.length ? <Box sx={{ display: "grid" }} data-testid="dfs-night-checklist">
        {cl.players.map((p) => <FormControlLabel key={p.id} control={<Checkbox size="small" checked={!!checked[p.id]} onChange={() => { checked[p.id] = !checked[p.id]; re(); }} />}
          label={<span><b>{p.name}</b> ({p.team}): {p.why}{p.leftOut ? "" : `; in ${p.lineups.length} lineup${p.lineups.length === 1 ? "" : "s"}`}</span>} />)}</Box>
        : <Est data-testid="dfs-night-checklist">No player in these lineups is questionable, back from missed games or a fragile cheap backup on the app's data. Still glance at the inactives list.</Est>}
      <Box component="pre" sx={{ m: 0, whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 14 }} data-testid="dfs-night-list-text">{text()}</Box>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        <Button variant="contained" onClick={saveAll} sx={{ minHeight: 44 }} data-testid="dfs-night-save">Save all in the app</Button>
        {ef && groups.some((g) => ef.entries.some((e) => e.contestId === g.row.id)) && <Button variant="outlined" onClick={fill} sx={{ minHeight: 44 }} data-testid="dfs-night-fill">Fill my entries file</Button>}
        <Button variant="outlined" onClick={() => download(`DraftKings-tonight-${new Date().toISOString().slice(0, 10)}.csv`, DFS.exportUpload(all, rl, ef ? ef.slots : null))} sx={{ minHeight: 44 }} data-testid="dfs-night-upload">Download upload file</Button>
        <Button variant="outlined" onClick={async () => { try { await navigator.clipboard.writeText(text()); toast("Copied."); } catch (e) { toast("Couldn't copy here; the list is shown above."); } }} sx={{ minHeight: 44 }} data-testid="dfs-night-copy">Copy the list</Button>
      </Stack>
      <Est>{ef ? "Fill my entries file puts each lineup into your existing entries for its contest; upload it on DraftKings with Edit Entries. " : "Load your entries file at the top to fill your existing entries in one upload. "}The upload file holds every lineup for DraftKings' Upload Lineups page (on a computer). Nothing is entered until DraftKings confirms it.</Est>
    </Box>
  </Box>);
}
const lineText = (l, rl) => `${l.slots[0].player.name}${rl.single ? " (CPT)" : ""}, ${l.slots.slice(1).map((x) => x.player.name).join(", ")}: ${money(l.salary)}, ${f1(l.proj)} proj`;
