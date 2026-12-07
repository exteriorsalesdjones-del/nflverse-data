import { useState } from "react";
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import DFS from "../../artifact/dfs.js";
import { toast } from "./store.js";
import { Est, FileButton, U, f1, money } from "./dfs.jsx";
import { Why } from "./dfs_ux.jsx";

/* Late swap for all your lineups at once (Dec 7 2026, new file on top of live Version 232). Classic slates only:
   DraftKings lets you change any player whose game has not started. Lineups come from your DraftKings entries file
   (the one you download from My Contests, Edit Entries) or from the lineups saved in the app for this slate. The
   engine (DFS.lateSwapSet) keeps every started player, uses only players whose game has not started, fits each slot
   and the salary left, and never makes two of your lineups the same. The new entries file is a download: nothing is
   sent to DraftKings, and you upload it yourself. */
export const LS = { src: null, mode: "fix", res: null, at: null, key: null };
// "Aim by points so far" (DFS.lateSwapSet mode "chase") is in the engine but not offered: it did no better in the replay

const sgn = (v) => (v >= 0 ? "+" : "−") + f1(Math.abs(v));
const MODES = {
  fix: ["Only fix players who are out", "Replaces players who are out or have no projection. Every other spot stays."],
  reoptimize: ["Best projection for every open spot", "Re-picks every spot whose game has not started for the most projected points, the way each lineup was built."],
};

export function LateSwapAll({ slate, pool, rl, contest, doc, results, download, persist }) {
  const [, force] = useState(0), re = () => force((k) => k + 1);
  if (!slate || !pool || !rl || rl.single) return null;
  const allowed = contest && contest.lateSwap != null ? !!contest.lateSwap : rl.lateSwap === true;
  const ef = U.entries && U.entries.site === slate.site && U.entries.slots.length === rl.slots.length ? U.entries : null;
  const fromFile = ef ? ef.entries.map((e) => ({ e, lu: DFS.entryLineup(e, pool, rl) })).filter((x) => x.lu.complete) : [];
  const savedHere = (doc ? doc.lineups : []).filter((l) => { const c = doc.contests[l.cid]; return c && c.slateKey === slate.key; }).map((l) => ({ l, lu: DFS.unpack(l.saved, pool, rl) })).filter((x) => x.lu.slots.every((s) => !s.player.gone));
  const src = LS.src === "saved" && savedHere.length ? "saved" : fromFile.length ? "file" : savedHere.length ? "saved" : null;
  const items = src === "file" ? fromFile : src === "saved" ? savedHere : [];
  const now = Date.now(), started = items.length ? items[0].lu.slots.filter((s) => s.player.startMs && s.player.startMs <= now).length : 0;
  const key = `${slate.key}|${src}|${items.map((x) => x.lu.key).join(";")}`, res = LS.res && LS.key === key ? LS.res : null;
  const onFile = (text) => { const f = DFS.readEntriesFile(text); if (!f.entries.length) { toast(f.problems[0] || "No entries found in that file."); return; }
    if (f.site !== slate.site || f.slots.length !== rl.slots.length) { toast(`That file is for a different ${f.site !== slate.site ? "site" : "format"} than this slate.`); return; }
    U.entries = f; LS.src = "file"; LS.res = null; re(); };
  const check = () => {
    const site = slate.site, grades = results ? items.map((x) => DFS.gradeLineup(DFS.pack(x.lu), results, site, 1, {})) : [];
    const scores = DFS.scoresSoFar(grades), lus = items.map((x) => { const lu = Object.assign({}, x.lu); lu.type = x.l ? x.l.saved.type : null; return lu; });
    const r = DFS.lateSwapSet(lus, pool, rl, { now: Date.now(), lateSwap: allowed, mode: LS.mode, scores });
    LS.res = Object.assign(r, { known: Object.keys(scores).length }); LS.key = key; LS.at = new Date().toISOString(); re(); };
  const changedRows = res ? res.lineups.map((x, i) => ({ ...x, i })).filter((x) => x.net) : [];
  const writeFile = () => { const assign = {}; changedRows.forEach((x) => { assign[items[x.i].e.entryId] = x.res.lineup; });
    const out = DFS.exportEntries(ef, assign, rl); download(`DKEntries-late-swap.csv`, out.text);
    toast(`${out.changed} entr${out.changed === 1 ? "y" : "ies"} changed in the file. Upload it on DraftKings (My Contests, Edit Entries) before the next games start.`); };
  const applySaved = async () => { const by = {}; changedRows.forEach((x) => { by[items[x.i].l.id] = x.res.lineup; }); const at = new Date().toISOString();
    await persist({ ...doc, lineups: doc.lineups.map((l) => (by[l.id] ? { ...l, saved: { ...DFS.pack(by[l.id]), type: l.saved.type, sim: null }, changedAt: at } : l)) });
    LS.res = null; re(); toast(`${changedRows.length} saved lineup${changedRows.length === 1 ? "" : "s"} updated here. Make the same change on DraftKings: it is not sent for you.`); };
  const newOnly = () => download(`DraftKings-late-swap-lineups.csv`, DFS.exportUpload(changedRows.map((x) => x.res.lineup), rl, ef ? ef.slots : null));
  const first = res && res.lineups.find((x) => !x.res.available || x.res.reason);
  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.5, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.25 }} data-testid="dfs-lateswap">
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Late swap for all your lineups</Typography>
      <Typography variant="body2">Change every lineup at once while later games have not started. Players whose game has started stay where they are.</Typography>
      {!allowed && <Alert severity="info" sx={{ borderRadius: 2 }}>This contest is set to no late swap. Turn it on in the contest step if your contest allows it.</Alert>}
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <FileButton label="Read my DraftKings entries file" onText={onFile} testid="dfs-ls-file" />
        {fromFile.length > 0 && savedHere.length > 0 && <TextField select size="small" label="Lineups" value={src} onChange={(e) => { LS.src = e.target.value; LS.res = null; re(); }} sx={{ minWidth: 220 }} slotProps={{ htmlInput: { "data-testid": "dfs-ls-src" } }}>
          <MenuItem value="file">Entries file ({fromFile.length})</MenuItem><MenuItem value="saved">Saved in the app ({savedHere.length})</MenuItem></TextField>}
      </Stack>
      {!items.length && <Est data-testid="dfs-ls-none">On DraftKings, open My Contests, then Upcoming or Live, and download your entries (Edit Entries, Download). Read that file here, or save lineups in the app on the Build page.</Est>}
      {items.length > 0 && <>
        <Typography variant="body2" data-testid="dfs-ls-count">{items.length} lineup{items.length === 1 ? "" : "s"} {src === "file" ? "from your entries file" : "saved in the app"}{started ? `, ${started} of ${rl.slots.length} spots in the first one already started` : ", no game started yet"}.</Typography>
        <TextField select label="How to swap" value={LS.mode} onChange={(e) => { LS.mode = e.target.value; LS.res = null; re(); }} sx={{ maxWidth: 420 }} slotProps={{ htmlInput: { "data-testid": "dfs-ls-mode" } }}>
          {Object.entries(MODES).map(([k, v]) => <MenuItem key={k} value={k}>{v[0]}</MenuItem>)}</TextField>
        <Est>{MODES[LS.mode][1]} No two of your lineups end up the same, and a player swapped into one lineup counts for a little less in the next, so the set does not pile onto one player.</Est>
        <Button variant="contained" onClick={check} disabled={!allowed} sx={{ minHeight: 48, justifySelf: "start" }} data-testid="dfs-ls-go">Check swaps for all {items.length}</Button>
      </>}
      {res && <Box sx={{ display: "grid", gap: 0.75 }} data-testid="dfs-ls-result" aria-live="polite">
        <Typography variant="body2" sx={{ fontWeight: 700 }} data-testid="dfs-ls-summary">{res.changed ? `${res.changed} of ${items.length} lineups would change (${res.swaps} swap${res.swaps === 1 ? "" : "s"}).` : "No swap to make: " + ((first && first.res.reason) || "every open spot already holds the best pick.")}</Typography>
        {changedRows.map((x) => <Box key={x.i} sx={{ borderTop: 1, borderColor: "divider", pt: 0.75 }} data-testid="dfs-ls-row">
          <Typography variant="body2" sx={{ fontWeight: 600 }}>Lineup {x.i + 1}{src === "file" ? ` (entry ${items[x.i].e.entryId})` : ""}</Typography>
          <Typography variant="body2">Out: {x.net.outs.map((p) => p.name).join(", ")}{x.net.why.length ? ` (${x.net.why.join("; ")})` : ""}.</Typography>
          <Typography variant="body2">In: <b>{x.net.ins.map((p) => `${p.name} (${p.pos} ${p.team}, ${money(p.salary)})`).join(", ")}</b>.</Typography>
          <Est>{sgn(x.net.dProj)} projected, {sgn(x.net.dCeil)} ceiling for the lineup · {money(x.res.lineup.salary)} of {money(rl.cap)}.</Est>
        </Box>)}
        {changedRows.length > 0 && <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
          {src === "file" && <Button variant="contained" onClick={writeFile} sx={{ minHeight: 44 }} data-testid="dfs-ls-export">Download the changed entries file</Button>}
          {src === "saved" && persist && <Button variant="contained" onClick={applySaved} sx={{ minHeight: 44 }} data-testid="dfs-ls-apply">Apply to the saved lineups</Button>}
          <Button variant="outlined" onClick={newOnly} sx={{ minHeight: 44 }} data-testid="dfs-ls-new">Download the {changedRows.length} new lineups</Button>
        </Stack>}
        <Est>{src === "file" ? "The changed file keeps every entry ID and every lineup you did not change. Upload it on DraftKings (Edit Entries) to make the swaps real." : "These lineups are saved in the app, not entered on the site. Read your entries file above to get a file DraftKings can take."} Checked at {new Date(LS.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} with the projections loaded now.</Est>
      </Box>}
      <Why label="What late swap did on past slates" testid="dfs-ls-why">{LATE_TEST}</Why>
    </Box>);
}

// filled from research/late_swap/late_swap_replay.js (Dec 7 2026); see the queue entry's NOTES.md
export const LATE_TEST = "Rebuilt 3 past DraftKings Classic slates whose games are all final (Week 12 Main and Sunday to Monday, Week 13 Main) from the app's pregame projections, 20 lineups three times each, and swapped one minute before the first afternoon kickoff. Late-game players who turned out not to play were marked out, as news is known by then. Swapping just those players out raised the average lineup by 1.3 points and the best lineup by 0.5; on Week 12 Main, 3 to 8 of the 20 lineups had such a player. Re-picking every open spot for projection raised the average lineup by 1.8 but left the best lineup where it was (0.1 lower). Doing that one lineup at a time, without keeping the set spread out, lowered the best lineup by 2.9. Aiming open spots at ceiling, or by how the early games went, did no better. In 300 model-drawn versions of each slate, re-picking added nothing beyond fixing players who are out. Three slates is a small test: fix players who are out every time; re-picking open spots is optional.";
