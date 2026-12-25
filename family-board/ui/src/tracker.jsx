import { useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, Stack, TextField, Typography } from "@mui/material";
import DFS from "../../artifact/dfs.js";
import TRACK from "../../artifact/tracker.js";
import { FB, useStore, ensureDfs, loadDfsDoc, dfsDocFits, saveTextFile, toast } from "./store.js";
import { U, Sec, Est, FileButton, f1, pc } from "./dfs.jsx";
import { limitsArg } from "./limits.jsx";
import { Why } from "./dfs_ux.jsx";

/* Results tracker (Dec 7 2026, new file on top of Version 232 + the queued line-moves, exposure and late-swap entries).
   Every DFS lineup saved in the app is graded with real points; reading the DraftKings contest history file adds what
   each entry cost and paid. Each lineup saved from now on records which build settings were on, so the tracker can
   compare lineups built with a setting against lineups built without it. The app's own value tags (game lines) are
   summed up beside it. Nothing here is sent anywhere; the record is kept with the saved lineups. */

// the settings in force when a lineup is saved; null where a setting had nothing to act on in this slate
export function stampCfg(pool, rl, lu, mode) {
  const ps = (pool && pool.players) || [], app = ps.some((p) => p.src === "app");
  return TRACK.stamp({ mode: mode || U.mode, style: (lu && lu.style) || (!mode && U.mode === "style" && U.styleSet === "same" ? U.style : null),
    weather: ps.some((p) => p.wx) ? !!U.wCut : null, props: app ? !!U.propsOn : null, questionable: ps.some((p) => p.q) ? !!U.qCut : null, missed: !!U.missOut,
    lines: ps.some((p) => p.lineMove), limits: !!limitsArg(pool), top3: rl && !rl.single ? !!U.top3 : null,
    ownLimit: pool && pool.hasOwnership ? !!U.ownLim : null, rivals: pool && pool.hasOwnership ? !!U.ownField : null, oneRb: rl && rl.single ? !!U.oneRb : null, n: U.n });
}

const usd = (v) => (v == null || !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2));
const net = (v) => (v == null || !isFinite(v) ? "—" : (v >= 0 ? "+$" : "−$") + Math.abs(v).toFixed(2));
const sg = (v) => (v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1));
const games = (S) => (S.games || []).map((g) => ({ week: g.week, away: g.away, home: g.home, kickoff_ms: g.kickoff_et ? FB.etToUtcMs(g.kickoff_et) : null }));

// everything the tracker needs from the saved lineups, the results feed and the history file
export function trackDoc(doc, results, S) {
  if (!doc) return null; const G = games(S), grades = {}, weeks = {}, contests = {};
  Object.values(doc.contests || {}).forEach((c) => { const rl = DFS.rules(c.slateKey, { ...((U.over || {})[c.slateKey] || {}) }); contests[c.id] = { ...c, single: !!(rl && rl.single), rl }; });
  (doc.lineups || []).forEach((l) => { const c = contests[l.cid], rl = c && c.rl, site = String((c && c.slateKey) || "").split(":")[0] || (c && c.site) || "dk";
    grades[l.id] = results ? DFS.gradeLineup(l.saved, results, site, rl && rl.single ? rl.slots[0][2] || 1.5 : 1, { savedAt: l.savedAt }) : null;
    weeks[l.id] = TRACK.weekFor(l.saved, G, l.savedAt); });
  const tr = doc.track || {};
  return TRACK.track({ lineups: doc.lineups || [], contests, grades, weeks, history: tr.history || [], typed: tr.won || {}, games: G });
}

function Table({ head, rows, label, testid }) {
  return (<Box sx={{ overflowX: "auto", maxWidth: "100%" }} data-testid={testid}>
    <Box component="table" aria-label={label} sx={{ width: "100%", borderCollapse: "collapse", "& td, & th": { py: 0.5, pr: 1, textAlign: "right", fontSize: 14, whiteSpace: "nowrap" }, "& th": { color: "text.secondary", fontWeight: 500 }, "& td:first-of-type, & th:first-of-type": { textAlign: "left", whiteSpace: "normal" } }}>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </Box></Box>);
}

// DFS > Results: the full tracker
export function DfsTracker({ doc, persist, results, download }) {
  const S = useStore(); const [typing, setTyping] = useState({});
  const t = useMemo(() => trackDoc(doc, results, S), [doc, results, S.games]);
  if (!doc) return null;
  const tr = doc.track || {}, m = t.money, hist = tr.history || [];
  const onFile = async (text) => { const h = TRACK.readHistory(text); if (!h.rows.length) { toast(h.problems[0] || "No contests found in that file."); return; }
    const merged = TRACK.mergeHistory(hist, h.rows), next = { ...doc, track: { ...tr, history: merged, historyAt: new Date().toISOString() } };
    // added at the merge (Dec 7 2026): the history is kept in the same document as the saved lineups, and one document
    // holds at most 256 KB. A file too big to fit is refused whole before anything is saved, so the lineups stay safe.
    // Dec 25 2026 (merge of dfs-150-easy): the lineups are now kept in parts, so the check measures what must sit beside them (store.js dfsDocFits).
    if (!dfsDocFits(next)) { toast(`That file has ${h.rows.length} NFL entries, more than the app can keep with your saved lineups. Nothing was changed.`); return; }
    if (await persist(next)) toast(`${h.rows.length} NFL entr${h.rows.length === 1 ? "y" : "ies"} read${h.skipped ? ` (${h.skipped} other rows skipped)` : ""}. Kept with your saved lineups.`); };
  const saveWon = async (cid) => { const v = typing[cid]; const won = { ...(tr.won || {}) }; if (v === "" || v == null) delete won[cid]; else won[cid] = Math.max(0, +v || 0);
    if (await persist({ ...doc, track: { ...tr, won } })) { setTyping({ ...typing, [cid]: undefined }); toast("Saved."); } };
  const clear = async () => { if (await persist({ ...doc, track: { ...tr, history: [], historyAt: null } })) toast("History file removed from the tracker."); };
  const graded = t.all.graded, open = t.contests.filter((c) => !c.source);
  return (
    <Sec id="tracker" title="Results tracker" sub="Every lineup saved in the app, graded with real points, and what your contests cost and paid. Read your DraftKings history file to add the money.">
      <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.25 }} data-testid="trk">
        <Typography variant="body2" data-testid="trk-money">{m.contests ? <><b>Money:</b> {m.entries} entr{m.entries === 1 ? "y" : "ies"} in {m.contests} contest{m.contests === 1 ? "" : "s"}, {usd(m.fee)} in, {usd(m.won)} back, <b>{net(m.net)}</b>{m.roi != null ? ` (${m.roi >= 0 ? "+" : "−"}${Math.abs(Math.round(m.roi * 100))}% of what you put in)` : ""}{m.cashRate != null ? `. ${pc(m.cashRate)} of entries won something.` : "."}</>
          : "No money on record yet: read your DraftKings history file, or type what a contest paid below."}</Typography>
        <Typography variant="body2" data-testid="trk-points">{doc.lineups.length ? <><b>Lineups:</b> {doc.lineups.length} saved, {graded} final{graded ? `: average ${f1(t.all.avgPts)} points, ${sg(t.all.avgDiff)} against what they were projected when saved; ${pc(t.all.beatRate)} beat their projection.` : "."}{t.matched ? ` ${t.matched} matched to an entry in the history file.` : ""}</> : "No saved lineups yet."}</Typography>
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
          <FileButton label="Read my DraftKings history file" onText={onFile} testid="trk-file" />
          {hist.length > 0 && <Button onClick={clear} sx={{ minHeight: 44 }} data-testid="trk-clear">Remove it</Button>}
          {doc.lineups.length > 0 && <Button onClick={() => download("dfs-results-tracker.csv", TRACK.csvOut(t))} sx={{ minHeight: 44 }} data-testid="trk-csv">Export every lineup (CSV)</Button>}
        </Stack>
        <Est>On DraftKings: My Contests, History, then Download. The file holds every contest you finished with what it cost and paid; read in again any time, entries already here are replaced. {hist.length ? `On record: ${hist.length} entries, read ${new Date(tr.historyAt).toLocaleDateString([], { month: "short", day: "numeric" })}.` : ""}</Est>

        {t.weeks.length > 0 && <><Typography variant="subtitle2">Week by week</Typography>
          <Table label="Results by week" testid="trk-weeks" head={["Week", "Contests", "In", "Back", "Net", "Lineups final", "Avg points", "vs projected"]}
            rows={t.weeks.map((w) => [w.week == null ? "Unknown" : `Week ${w.week}`, w.contests || "—", w.contests ? usd(w.fee) : "—", w.contests ? usd(w.won) : "—", net(w.net), `${w.graded} of ${w.lineups}`, f1(w.avgPts), sg(w.avgDiff)])} /></>}

        {t.settings.length > 0 && <><Typography variant="subtitle2">What's earning, setting by setting</Typography>
          <Est>Lineups saved with each setting on, against lineups saved with it off. Points are against each lineup's own projection, so a bigger slate doesn't count as a better setting. Only lineups saved from Dec 7 record their settings.</Est>
          {t.settings.map((s) => <Box key={s.id} sx={{ borderTop: 1, borderColor: "divider", pt: 0.75 }} data-testid="trk-setting">
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.label}</Typography>
            <Typography variant="body2">{TRACK.settingLine(s) || `With it ${s.on.n}, without it ${s.off.n} saved; waiting for the games to finish.`}</Typography></Box>)}</>}
        {t.settings.length === 0 && doc.lineups.length > 0 && <Est data-testid="trk-nosettings">Setting-by-setting results start once you have saved lineups both with and without a setting (lineups saved from Dec 7 record their settings).</Est>}

        {t.build.length > 0 && graded > 0 && <><Typography variant="subtitle2">By how the lineup was built</Typography>
          <Table label="Results by build" testid="trk-build" head={["Built as", "Final", "Avg points", "vs projected", "Beat proj.", "Entries", "Net"]}
            rows={t.build.map((g) => [g.key, `${g.graded} of ${g.n}`, f1(g.avgPts), sg(g.avgDiff), pc(g.beatRate), g.withMoney || "—", net(g.net)])} /></>}
        {t.kind.length > 1 && graded > 0 && <Table label="Results by slate type" testid="trk-kind" head={["Slate", "Final", "Avg points", "vs projected", "Entries", "Net"]}
          rows={t.kind.map((g) => [g.key, `${g.graded} of ${g.n}`, f1(g.avgPts), sg(g.avgDiff), g.withMoney || "—", net(g.net)])} />}

        {t.contests.length > 0 && <><Typography variant="subtitle2">Your contests in the app</Typography>
          <Box sx={{ display: "grid", gap: 0.5 }} data-testid="trk-contests">
            {t.contests.slice().sort((a, b) => (b.week || 0) - (a.week || 0)).map((c) => <Box key={c.cid} sx={{ borderTop: 1, borderColor: "divider", pt: 0.5 }} data-testid="trk-contest">
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{c.name}</Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>{c.week == null ? "Week unknown" : `Week ${c.week}`} · {c.saved} saved{c.source ? ` · ${c.entries} entr${c.entries === 1 ? "y" : "ies"}, ${usd(c.fee)} in, ${usd(c.won)} back, ${net(c.net)}${c.source === "typed" ? " (typed)" : ""}` : " · no money on record"}</Typography>
            </Box>)}</Box>
          {open.length > 0 && <Box sx={{ display: "grid", gap: 0.75 }} data-testid="trk-typed">
            <Est>Not in the history file yet? Type what a contest paid you in total (0 if nothing). Its entry fee times the lineups marked entered (or all saved, if none are marked) counts as what you put in.</Est>
            {open.slice(0, 8).map((c) => <Stack key={c.cid} direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="body2" sx={{ flex: "1 1 160px", minWidth: 0 }}>{c.name}{c.week != null ? ` · Week ${c.week}` : ""}</Typography>
              <TextField size="small" label="It paid ($)" value={typing[c.cid] ?? ""} onChange={(e) => setTyping({ ...typing, [c.cid]: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal", "data-testid": `trk-won-${c.cid}` } }} sx={{ width: 120 }} />
              <Button onClick={() => saveWon(c.cid)} disabled={typing[c.cid] == null || typing[c.cid] === ""} sx={{ minHeight: 40 }} data-testid={`trk-won-save-${c.cid}`}>Save</Button></Stack>)}</Box>}</>}
        {t.other.contests > 0 && <Est data-testid="trk-other">Also in the history file: {t.other.contests} contest{t.other.contests === 1 ? "" : "s"} not built in the app ({t.other.entries} entr{t.other.entries === 1 ? "y" : "ies"}, {net(t.other.net)}). They count in the money above, not in the lineup results.</Est>}
        <Why label="How the tracker counts" testid="trk-why">An entry in the history file is matched to a saved lineup in the same contest whose real points are the same (to half a point), so a contest you entered only part of still lines up. A contest paid in typed amounts is spread evenly over its lineups. Lineups are graded with the official stats the app reads after each game; points are DraftKings points. A setting is compared only on lineups that recorded it: a setting that had nothing to act on in that slate (no weather game, no ownership file) is left out for that lineup. With a few dozen lineups a difference of a few points is mostly luck; the tracker says so under every comparison with fewer than {TRACK.SMALL} lineups on either side.</Why>
      </Box>
    </Sec>);
}

// Pick Hub > Results: one look at the app's own picks and your DFS record, above the family scoreboard
export function TrackerGlance() {
  const S = useStore(); const [doc, setDoc] = useState(undefined);
  useEffect(() => { ensureDfs(); let live = true; loadDfsDoc("dfs").then((d) => { if (live) setDoc(d || null); }); return () => { live = false; }; }, [S.uid]);
  const t = useMemo(() => (doc ? trackDoc(doc, S.dfsResults, S) : null), [doc, S.dfsResults, S.games]);
  const log = (S.oddsFeed && S.oddsFeed.value_log) || [], v = FB.valueSummary(log);
  const go = (h) => { location.hash = h; };
  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.5, display: "grid", gap: 0.75 }} data-testid="trk-glance">
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Results tracker</Typography>
      <Typography variant="body2" data-testid="trk-glance-value"><b>The app's value tags</b> (game lines and touchdown prices it marked as worth more than the price): {v.flagged ? `${v.flagged} tagged; ${v.graded ? `${v.wins}-${v.losses}${v.pushes ? `-${v.pushes}` : ""}, ${v.units >= 0 ? "+" : "−"}${Math.abs(v.units).toFixed(2)} units at 1 unit each` : "none graded yet"}${v.with_close ? `; beat the closing price ${Math.round(v.beat_close * 100)}% of the time` : ""}.` : "none tagged yet."}</Typography>
      <Typography variant="body2" data-testid="trk-glance-dfs"><b>Your DFS lineups:</b> {doc === undefined ? "loading…" : !t || !doc.lineups || !doc.lineups.length ? "none saved in the app yet." : `${doc.lineups.length} saved, ${t.all.graded} final${t.all.graded ? `, ${sg(t.all.avgDiff)} points against projection on average` : ""}${t.money.contests ? `; ${t.money.contests} contests, ${net(t.money.net)}` : "; no money on record yet"}.`}</Typography>
      <Est>Your family's TD picks, game picks and slips are in the scoreboard below. The TD model's own record over past seasons is on the TDs tab (How this works).</Est>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        <Button onClick={() => go("dfs-results")} sx={{ minHeight: 44 }} data-testid="trk-glance-dfs-go">DFS results in full</Button>
        <Button onClick={() => go("gamelines")} sx={{ minHeight: 44 }} data-testid="trk-glance-lines-go">Value tags in full</Button>
      </Stack>
    </Box>);
}

