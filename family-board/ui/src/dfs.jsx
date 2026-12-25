import { LateSwapAll } from "./lateswap.jsx";   // late swap for a whole set (Dec 7 2026)
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Autocomplete, Box, Button, ButtonBase, Card, CardContent, Checkbox, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, LinearProgress, MenuItem, Slider, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from "@mui/material";
import DFS from "../../artifact/dfs.js";
import { FB, useStore, state as S, toast, loadOddsFeed, ensureDfs, ensureDfsArchive, ensureBets, loadDfsDoc, saveDfsDoc, saveTextFile, bump, readLineupShots } from "./store.js";
import { Icon, P } from "./icons.jsx";
import { Why, loadPrefs, savePrefs, pickSlate, Spotlight, BuildBar } from "./dfs_ux.jsx";
import { LM, lineAdjFor, LineMoveLine } from "./linemoves.jsx";   // Dec 7: game line moves (new file)
import { NightSection } from "./tonight.jsx";
import { LimitsBox, limitsArg } from "./limits.jsx";
import { DfsTracker, stampCfg } from "./tracker.jsx";   // results tracker (Dec 7 2026)

/* DFS tab. Slates come from the sites' own files (DraftKings also from the hourly import); lineups are built in the
   browser by artifact/dfs.js and go back to the sites as files. The app never logs in to a DFS site, so "saved here"
   and "entered on the site" are always shown as two different things. Every estimate is labelled as an estimate. */

export const money = (n) => (n == null || !isFinite(n) ? "—" : "$" + Math.round(n).toLocaleString());
export const f1 = (v) => (v == null || !isFinite(v) ? "—" : (Math.round(v * 10) / 10).toFixed(1));
export const pc = (v) => (v == null || !isFinite(v) ? "—" : Math.round(v * 100) + "%");
const kick = (ms) => (ms ? FB.fmtEt(ms, {}) + " ET" : "time not in file");
const stamp = (iso) => (iso ? FB.fmtEt(Date.parse(iso), { month: "short", day: "numeric" }) + " ET" : "—");
const SITE = { dk: "DraftKings", fd: "FanDuel" };
const KINDS = [["tournament", "Tournament (top-heavy prizes)"], ["double_up", "Double-up"], ["fifty_fifty", "50/50"], ["h2h", "Head-to-head"], ["winner_take_all", "Winner takes all"]];
const TYPE = { aggressive: ["Aggressive", "secondary"], balanced: ["Balanced", "primary"], ceiling: ["Highest ceiling", "warning"], script: ["Built for a script", "info"] };
// what stacks did on real results (research log, run 11), from the numbers kept in the engine
// stack rule for Classic (Dec 7 2026): a choice in the automatic build too; off ("builder decides") by default after a
// real-results replay of 7 past Classic slates found no rule ahead of letting the builder decide (DFS.STACK_REPLAY)
export const stackReplay = () => { const r = DFS.STACK_REPLAY, pc = (x) => Math.round(100 * x) + "%";
  return `Rebuilt on ${r.slates} past Classic slates (Weeks 12 and 13) and scored with real points, ${r.lineups} lineups per choice: average lineup ${r.none.avg} letting the builder decide, ${r["1"].avg} with quarterback + 1, ${r["2"].avg} with + 2, ${r["1b"].avg} and ${r["2b"].avg} with an opponent added. The best lineup of 20 and the share near the top were level within chance. The builder already pairs its quarterback with a pass catcher in ${pc(r.own.one)} of lineups and adds a player from the other team in ${pc(r.own.bring)}, so letting it decide stays the default.`; };
export function StackRule({ re }) {
  return <Box sx={{ display: "grid", gap: 0.5 }}><TextField select label="Stack rule (Classic): quarterback with his pass catchers" value={U.stack} onChange={(e) => { U.stack = e.target.value; U.result = null; re(); }} slotProps={{ htmlInput: { "data-testid": "dfs-stack" } }}
    helperText={`Applies to the aggressive and highest-ceiling lineups${U.mode === "auto" ? " the builder makes" : ""}.`}>
    <MenuItem value="none">Let the builder decide (default)</MenuItem><MenuItem value="1">Quarterback + 1 of his pass catchers</MenuItem><MenuItem value="2">Quarterback + 2 of his pass catchers</MenuItem>
    <MenuItem value="1b">Quarterback + 1, and a player from the other team</MenuItem><MenuItem value="2b">Quarterback + 2, and a player from the other team</MenuItem></TextField>
    <Why label="What stacks did on real results"><span data-testid="dfs-stack-measured">{stackReplay()} {stackMeasured()}</span></Why></Box>; }
export const stackMeasured = () => { const m = DFS.STACK_MEASURED, p = (k) => (100 * m.top1[k]).toFixed(2) + "%";
  return `Measured on real results (${m.weeks} weeks, ${m.seasons}): lineups with the same projection that differ only in the stack reached the top 1% of comparable lineups this often: no stack ${p("none")}, quarterback + 1 ${p("1")}, quarterback + 2 ${p("2")}, + 1 and an opponent ${p("1b")}, + 2 and an opponent ${p("2b")}. That is a place among matched lineups, not in a real contest. Forcing a stack also costs projection (on four test slates ${m.cost["1"][0]} to ${m.cost["1"][1]} points for + 1 and ${m.cost["2"][0]} to ${m.cost["2"][1]} for + 2, about what the stack is worth), so the default lets the builder decide; it already pairs a quarterback with a teammate in most lineups.`; };
export const U = { slate: null, upl: null, src: "app", marks: {}, contest: null, mode: "auto", goal: "mix", stack: "none", n: 5, aggr: 3, risk: 0.6, value: 0.5, maxShared: null, maxExp: null, scoreRule: false, oneRb: true, noDstQb: false, qCut: true, missOut: true, wCut: true, multi: null, multiSeen: {}, top3: false, ownLim: false, ownField: false, propsOn: true, hv: null, hvTiers: [2, 5, 10, 15], hvSims: 1000, hvTier: "all", hvAll: false, applied: {}, scriptGame: null, script: "spread", result: null, entries: null, doc: null, over: {}, feeLo: null, feeHi: null, mineText: "", mine: null, ctype: "all", csort: "fit", roomOnly: false, styleSet: "same", style: "upside", styleList: null, styleAdj: {} };   // kept while you move between tabs
loadPrefs(U, DFS.MAX_LINEUPS);   // settings remembered on this device (dfs_ux.jsx); the defaults above when there are none
export const tick = () => new Promise((r) => setTimeout(r, 0));
const PAGE_NAME = { dfs: "lineup builder", "dfs-players": "players", "dfs-mine": "my lineups", "dfs-results": "results" };
/* A section's open or closed state, kept for this visit while moving between the DFS pages (not saved on the device). */
function useKept(key, init) {
  const [, force] = useState(0); const v = U.open && key in U.open ? U.open[key] : init;
  return [v, (x) => { U.open = { ...(U.open || {}), [key]: x }; force((k) => k + 1); }];
}
/* Switches most people never change, folded under one heading that says how many are not at their default. */
function MoreSettings({ n, children }) {
  const [open, setOpen] = useKept("more", n > 0);
  return (<Box sx={{ border: 1, borderColor: "divider", borderRadius: 2 }} data-testid="dfs-more-box">
    <ButtonBase onClick={() => setOpen(!open)} aria-expanded={open} data-testid="dfs-more" sx={{ width: "100%", justifyContent: "space-between", px: 1.5, minHeight: 48, borderRadius: 2 }}>
      <Typography sx={{ fontWeight: 700 }}>More settings{n ? ` (${n} changed)` : ""}</Typography>
      <Typography variant="body2" color="primary.main" sx={{ fontWeight: 700 }}>{open ? "Hide" : "Show"}</Typography></ButtonBase>
    <Collapse in={open}><Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.25, px: 1.5, pb: 1.5 }}>{children}</Box></Collapse>
  </Box>);
}
const moreChanged = (pool, rl) => [!rl.single && U.top3, !rl.single && U.ownLim, U.ownField && pool.hasOwnership, !rl.single && (U.mode === "auto" || U.mode === "manual") && U.stack !== "none", rl.single && !U.oneRb, rl.single && U.noDstQb, Object.values(U.marks).some((m) => m === "pool")].filter(Boolean).length;
// entry fee ranges for the contest finder: [label, lowest fee, highest fee] (null = no limit)
const FEES = [["Any fee", null, null], ["$5 or less", null, 5], ["$6 to $25", 5.01, 25], ["$26 to $100", 25.01, 100], ["$101 to $500", 100.01, 500], ["Over $500", 500.01, null]];
const KIND_SHORT = { tournament: "Tournament", double_up: "Double-up", fifty_fifty: "50/50", h2h: "Head-to-head", winner_take_all: "Winner takes all" };
export const fromDk = (c) => ({ siteId: String(c.id), name: c.name, fee: c.fee, field: c.field, maxPerUser: c.max_per_user, kind: c.kind, source: "DraftKings lobby list", prizes: c.prizes,
  have: U.entries ? U.entries.entries.filter((x) => x.contestId === String(c.id)).length : 0 });
const readFile = (f) => f.text();

export function Sec({ id, title, sub, children, action }) {
  return (
    <Card component="section" aria-labelledby={`${id}-h`} data-testid={`dfs-${id}`} sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 }, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.25 }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, minHeight: 44 }}>
          <Box><Typography id={`${id}-h`} variant="h6" component="h3">{title}</Typography>{sub && <Typography variant="body2" color="text.secondary">{sub}</Typography>}</Box>{action}
        </Stack>{children}
      </CardContent>
    </Card>
  );
}
export const FileButton = ({ label, onText, accept = ".csv,.txt,text/csv,text/plain", testid }) => (
  <Button component="label" variant="outlined" sx={{ minHeight: 44 }} data-testid={testid}>{label}
    <input hidden type="file" accept={accept} onChange={async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) onText(await readFile(f), f.name); }} /></Button>
);
export const Est = ({ children, ...p }) => <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} {...p}>{children}</Typography>;

/* the imported DraftKings slate rows -> the same shape an uploaded file gives */
export function slateFromDk(sl, at) {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const text = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(sl.players.map((r) => [r[2], q(`${r[1]} (${r[0]})`), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
  return { ...DFS.readSalaryFile(text), label: sl.label, slateId: sl.id, source: "DraftKings website (automatic)", at };
}
// game scripts: the slate's games, the one chosen, and how often each script happened in past games with its line
const scriptText = (lu) => (!lu || !lu.script ? null : typeof lu.script === "string" ? lu.script : lu.script.map((x) => x.label).join("; "));
export function scriptPick(pool, proj) {
  const games = [...new Set(pool.players.map((p) => p.game).filter(Boolean))], game = games.includes(U.scriptGame) ? U.scriptGame : games[0] || null;
  const info = game ? ((proj && proj.games) || []).find((g) => DFS.normTeam(g.away) + "@" + DFS.normTeam(g.home) === game) || null : null;
  return { games, game, info, odds: info ? DFS.scriptOdds(info) : null };
}
const kickoffs = () => Object.fromEntries(((S.slate && S.slate.games) || []).map((g) => [`${g.away}@${g.home}`, FB.etToUtcMs(g.kickoff_et)]));
const rulesFor = (slate, contest) => (slate ? DFS.rules(slate.key, { ...(U.over[slate.key] || {}), lateSwap: contest && contest.lateSwap != null ? contest.lateSwap : undefined }) : null);
export const newContest = (slate, rl) => ({ id: "c" + Date.now(), name: "", fee: 0, field: 1000, maxPerUser: null, kind: "tournament", lateSwap: rl && rl.lateSwap === true, have: 0, table: null, tableText: "", site: slate.site, source: "typed in by you" });

/* Lock, Out, Pool or captain for one player (the same marks from the player list and from Players to know). */
export function markPlayer(id, v) { if (v === "cpt") Object.keys(U.marks).forEach((k) => { if (U.marks[k] === "cpt") delete U.marks[k]; }); if (U.marks[id] === v) delete U.marks[id]; else U.marks[id] = v; U.result = null; }

/* The simple builder (Dec 21 2026, Derek's "easier to use as if a 10 year old could use it"): four steps with big buttons on the
   Build page, and every other setting behind "More options" (U.more), which shows the full builder as before. The simple Build
   lets the builder decide how to build (the "auto" way), unless More options is open. */
/* Choices for a count up to max: every number up to 20, then DFS.LINEUP_COUNTS steps, plus max itself and the current value.
   Changed at the merge (Dec 25 2026): as delivered, every number to 20 was offered only when max was 20 or less, so for a
   contest that allows more, 11, 13, 14 and 16 to 19 lineups could no longer be chosen (the live page offers each of 1 to 20). */
export const countChoices = (max, cur) => { const a = DFS.LINEUP_COUNTS.filter((k) => k <= max); for (let k = 1; k <= Math.min(max, 20); k++) if (!a.includes(k)) a.push(k);
  if (max >= 1 && !a.includes(max)) a.push(max); if (cur && cur <= max && !a.includes(cur)) a.push(cur); return a.sort((x, y) => x - y); };
const EASY_COUNTS = [1, 3, 5, 10, 20, 50, 150];
const easySlateName = (s) => s.format === "showdown" ? `${s.label} (one game)` : `${s.label} (${s.games} games)`;
export function easyContests(list) {
  const t = list.filter((c) => !DFS.isCash(c)), out = [], add = (c) => { if (c && !out.includes(c)) out.push(c); };
  add(t.filter((c) => +c.max_per_user >= 20 && +c.fee <= 25).sort((a, b) => (+b.prizes || 0) - (+a.prizes || 0))[0]);
  add(t.filter((c) => +c.max_per_user === 1 && +c.fee <= 25).sort((a, b) => (+b.field || 0) - (+a.field || 0))[0]);
  add(t.filter((c) => +c.max_per_user > 1 && +c.max_per_user < 20 && +c.fee <= 25).sort((a, b) => (+b.prizes || 0) - (+a.prizes || 0))[0]);
  add(list.filter((c) => DFS.isCash(c) && +c.fee <= 25).sort((a, b) => (+b.field || 0) - (+a.field || 0))[0]);
  return out;
}
function BigChoice({ on, onClick, title, sub, testid }) {
  return <Button variant={on ? "contained" : "outlined"} onClick={onClick} aria-pressed={on} data-testid={testid}
    sx={{ minHeight: 56, justifyContent: "flex-start", textAlign: "left", textTransform: "none", borderRadius: 2, px: 1.5, py: 1, display: "block", width: "100%" }}>
    <Typography component="span" sx={{ fontWeight: 700, display: "block", fontSize: 16 }}>{on ? "✓ " : ""}{title}</Typography>
    {sub && <Typography component="span" variant="body2" sx={{ display: "block", opacity: 0.85 }}>{sub}</Typography>}</Button>;
}
function EasyStep({ n, title, help, children, testid }) {
  return (<Box data-testid={testid} sx={{ display: "grid", gap: 1 }}>
    <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
      <Box sx={{ width: 32, height: 32, borderRadius: "50%", bgcolor: "primary.main", color: "primary.contrastText", display: "grid", placeItems: "center", fontWeight: 700, flexShrink: 0 }}>{n}</Box>
      <Typography sx={{ fontWeight: 700, fontSize: 18 }}>{title}</Typography></Stack>
    {help && <Typography variant="body2" color="text.secondary">{help}</Typography>}
    {children}</Box>);
}
export function EasyBuilder({ dk, slate, pool, rl, contest, dkList, setSlate, pickContest, build, busy, err, re }) {
  const [allSlates, setAllSlates] = useState(false), [allPlayers, setAllPlayers] = useState(false);
  const slates = ((dk && dk.slates) || []).slice().sort((a, b) => (FB.etToUtcMs(a.start_et) || 0) - (FB.etToUtcMs(b.start_et) || 0) || b.games - a.games);
  const shownSlates = allSlates ? slates : slates.filter((s) => slate && s.id === slate.slateId).concat(slates.filter((s) => !slate || s.id !== slate.slateId)).slice(0, 4);
  const picks = easyContests(dkList || []), max = DFS.maxLineups(contest), counts = EASY_COUNTS.filter((k) => k <= max).concat(EASY_COUNTS.includes(max) || max > 150 ? [] : [max]);
  const players = pool ? pool.players.filter((p) => p.proj > 0 && !p.out).sort((a, b) => b.proj - a.proj).slice(0, allPlayers ? 30 : 8) : [];
  const typical = contest && !contest.siteId && !contest.name, cost = (+(contest && contest.fee) || 0) * U.n;
  const ready = slate && pool && rl && pool.stats.matched >= rl.slots.length, n = Math.min(U.n, max);
  const go = () => { if (!U.more && U.mode !== "auto") U.mode = "auto"; if (U.n > max) U.n = max; build(); };
  const setN = (k) => { U.n = k; U.aggr = Math.ceil(k * 0.6); if (U.maxExp && U.maxExp > k) U.maxExp = null; U.styleList = null; U.result = null; re(); };
  return (<Card variant="outlined" sx={{ borderRadius: 3 }} data-testid="dfs-easy"><CardContent sx={{ display: "grid", gap: 2.5 }}>
    <Typography variant="h6" component="h3" sx={{ fontWeight: 700 }}>Make your lineups in 4 steps</Typography>
    <EasyStep n={1} title="Pick your games" testid="dfs-easy-slate" help={slates.length ? null : "No DraftKings games are loaded yet. Open More options to upload a salary file."}>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1 }}>
        {shownSlates.map((s) => <BigChoice key={s.id} on={!!slate && slate.slateId === s.id} onClick={() => { if (!slate || slate.slateId !== s.id) setSlate(slateFromDk(s, dk.fetched_at)); }}
          title={easySlateName(s)} sub={`${s.format === "showdown" ? "Showdown: 6 players, one is captain" : "Classic: 9 players"} · starts ${slateStart(s.start_et)}`} testid={`dfs-easy-slate-${s.id}`} />)}</Box>
      {slates.length > 4 && <Button onClick={() => setAllSlates(!allSlates)} sx={{ justifySelf: "start", minHeight: 44 }}>{allSlates ? "Show fewer" : `See all ${slates.length} game choices`}</Button>}
    </EasyStep>
    {slate && contest && <EasyStep n={2} title="Pick your contest" testid="dfs-easy-contest" help="The builder plays it bolder for big contests and safer for small ones and double-ups.">
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1 }}>
        {picks.map((c) => <BigChoice key={c.id} on={String(contest.siteId || "") === String(c.id)} onClick={() => { pickContest(c); const m = DFS.maxLineups(fromDk(c)); if (U.n > m) setN(m); }}
          title={shortContest(c.name)} sub={`${money(c.fee)} to enter · ${(+c.field || 0).toLocaleString()} people · ${+c.max_per_user === 1 ? "1 lineup each" : `up to ${c.max_per_user} lineups each`}${DFS.isCash(c) ? " · about half get paid" : ""}`} testid={`dfs-easy-contest-${c.id}`} />)}
        <BigChoice on={typical} onClick={() => { U.contest = newContest(slate, rl); U.result = null; re(); }} title="I'm not sure" sub="Use a typical big contest" testid="dfs-easy-contest-typical" />
      </Box>
      {!typical && !picks.some((c) => String(c.id) === String(contest.siteId || "")) && <Typography variant="body2" data-testid="dfs-easy-contest-other">Picked: {shortContest(contest.name)}.</Typography>}
      {dkList && dkList.length > picks.length && <Button onClick={() => { U.more = true; re(); setTimeout(() => { const el = document.querySelector("[data-testid=dfs-contest-summary]"); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 80); }} sx={{ justifySelf: "start", minHeight: 44 }} data-testid="dfs-easy-all-contests">See all {dkList.length} contests</Button>}
    </EasyStep>}
    {slate && contest && <EasyStep n={3} title="How many lineups?" testid="dfs-easy-count" help={max < 150 ? `This contest takes up to ${max} lineup${max === 1 ? "" : "s"} from each person.` : "DraftKings takes up to 150 lineups from each person in a contest."}>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        {counts.map((k) => <Button key={k} variant={n === k ? "contained" : "outlined"} onClick={() => setN(k)} aria-pressed={n === k} sx={{ minWidth: 64, minHeight: 52, fontSize: 18, fontWeight: 700, borderRadius: 2 }} data-testid={`dfs-easy-n-${k}`}>{k === max && max > 1 && !EASY_COUNTS.includes(k) ? `${k} (max)` : k === 150 ? "150 (max)" : k}</Button>)}
      </Stack>
      {!counts.includes(n) && <Typography variant="body2">Set to {n} under More options.</Typography>}
      {+contest.fee > 0 && <Typography variant="body2" data-testid="dfs-easy-cost">That costs {money(cost)} to enter ({n} × {money(contest.fee)}).</Typography>}
      {n > 20 && <Typography variant="body2" color="text.secondary">Big sets take longer: 150 can take a couple of minutes on a phone.</Typography>}
    </EasyStep>}
    {ready && <EasyStep n={4} title="Any players you must have, or don't want?" testid="dfs-easy-players" help="You can skip this. Tap Must have to put a player in every lineup, or Leave out to keep that player out of every lineup.">
      <Box sx={{ display: "grid", gap: 0.75 }}>
        {players.map((p) => { const m = U.marks[p.id];
          return (<Stack key={p.id} direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap", borderBottom: 1, borderColor: "divider", pb: 0.75 }} data-testid={`dfs-easy-p-${p.id}`}>
            <Box sx={{ flex: "1 1 140px", minWidth: 0 }}><Typography sx={{ fontWeight: 700 }}>{p.name}</Typography>
              <Typography variant="body2" color="text.secondary">{p.pos} · {p.team} · {money(p.salary)} · about {Math.round(p.proj)} points</Typography></Box>
            <Button size="large" variant={m === "lock" ? "contained" : "outlined"} color="success" onClick={() => { markPlayer(p.id, "lock"); re(); }} aria-pressed={m === "lock"} sx={{ minHeight: 44 }}>{m === "lock" ? "✓ Must have" : "Must have"}</Button>
            <Button size="large" variant={m === "x" ? "contained" : "outlined"} color="error" onClick={() => { markPlayer(p.id, "x"); re(); }} aria-pressed={m === "x"} sx={{ minHeight: 44 }}>{m === "x" ? "✓ Left out" : "Leave out"}</Button></Stack>); })}
      </Box>
      <Button onClick={() => setAllPlayers(!allPlayers)} sx={{ justifySelf: "start", minHeight: 44 }}>{allPlayers ? "Show fewer players" : "Show more players"}</Button>
    </EasyStep>}
    {ready && contest && <Box sx={{ display: "grid", gap: 1 }}>
      {busy ? <Box data-testid="dfs-easy-busy"><Typography sx={{ fontWeight: 700 }}>Building… {busy[1]}</Typography><LinearProgress variant="determinate" value={Math.round(100 * (busy[0] || 0))} sx={{ height: 10, borderRadius: 5, mt: 1 }} /></Box>
        : <Button variant="contained" size="large" onClick={go} sx={{ minHeight: 60, fontSize: 20, fontWeight: 700, borderRadius: 3 }} data-testid="dfs-easy-go">{U.result ? "Build again" : "Build"} {n} lineup{n === 1 ? "" : "s"}</Button>}
      {err && <Alert severity="error" sx={{ borderRadius: 2 }}>{err}</Alert>}
      <Typography variant="body2" color="text.secondary">Projections are estimates, not promises of winning. Nothing is entered on DraftKings until you upload or type the lineups there.</Typography>
    </Box>}
    <Button variant="text" onClick={() => { U.more = !U.more; re(); }} aria-expanded={!!U.more} sx={{ justifySelf: "start", minHeight: 48, fontWeight: 700 }} data-testid="dfs-easy-more">{U.more ? "Hide more options" : "More options"}</Button>
    {!U.more && <Typography variant="body2" color="text.secondary" sx={{ mt: -2 }}>Build styles, game scripts, player limits, ownership, weather, file uploads and your contests tonight.</Typography>}
  </CardContent></Card>);
}

export function DfsView({ page = "dfs" }) {
  const store = useStore(); const [, force] = useState(0); const re = () => { savePrefs(U); force((x) => x + 1); };
  const [busy, setBusy] = useState(null); const [err, setErr] = useState(null); const [copy, setCopy] = useState(null);
  useEffect(() => { ensureDfs(); }, []);
  useEffect(() => { if (store.uid && store.db && !U.doc) loadDfsDoc("dfs").then((d) => { U.doc = d || { contests: {}, lineups: [] }; applyLearned(U.doc.learn && U.doc.learn.applied); re(); }); }, [store.uid, store.db]);
  const proj = store.dfsProj, dk = store.dfsDk, results = store.dfsResults, slate = U.slate, contest = U.contest, rl = rulesFor(slate, contest);
  useEffect(() => { if (U.propsOn) ensureBets(); }, [U.propsOn]);
  const bets = store.bets, feed = store.oddsFeed;
  const propIx = useMemo(() => { if (!U.propsOn || !proj || !bets) return null; const wk = proj.week;
    return { index: DFS.propsIndex(+bets.week === +wk ? bets.props : [], feed && +feed.week === +wk ? feed.rows : []), week: wk }; }, [U.propsOn, proj, bets, feed]);
  const pool = useMemo(() => (slate ? DFS.buildPool(slate, proj || { players: {}, dst: {}, k: {}, model: {} }, { source: U.src, uploaded: U.upl, injuries: { questionable: U.qCut, missed: U.missOut }, weather: { wind: U.wCut }, props: propIx || undefined, lineAdj: lineAdjFor(proj, feed) || undefined }) : null), [slate, proj, U.upl, U.src, U.qCut, U.missOut, U.wCut, propIx, feed, LM.v]);
  useEffect(() => { if (S.oddsFeed === undefined) loadOddsFeed(); }, []);
  const setSlate = (s) => { U.slate = s; U.marks = {}; U.result = null; if (U.applied.scriptSet && s && s.players.length) { if ((DFS.rules(s.key) || {}).single) U.mode = "script"; else if (U.mode === "script") U.mode = "auto"; } U.contest = s && s.players.length ? newContest(s, DFS.rules(s.key)) : null; setErr(null); re(); };
  useEffect(() => { if (U.slate || U.autoSlate || !dk || !(dk.slates || []).length) return; U.autoSlate = true; const sl = pickSlate(dk.slates, U.lastSlateId, Date.now()); if (sl) setSlate(slateFromDk(sl, dk.fetched_at)); }, [dk]);
  const doc = U.doc || { contests: {}, lineups: [] };
  const persist = async (next) => { U.doc = next; re(); return saveDfsDoc("dfs", next); };

  // (hooks stay above the loading return below)
  const dkList = useMemo(() => (slate && slate.slateId && dk ? (dk.contests || []).filter((c) => c.slate === slate.slateId) : []), [slate, dk]);
  const fits = useMemo(() => { if (!U.result || !U.result.report || !slate || U.result.slateKey !== slate.key || !dkList.length) return null;
    const have = U.entries ? U.entries.entries.reduce((m, e) => { m[e.contestId] = (m[e.contestId] || 0) + 1; return m; }, {}) : {};
    return DFS.contestFit(U.result, dkList, { have }); }, [U.result, dkList, U.entries]);

  const multiList = useMemo(() => dkList.filter((c) => !DFS.isCash(c)).slice().sort((a, b) => (+a.field || 0) - (+b.field || 0)), [dkList]);   // tournaments on this slate, smallest field first
  if (proj === undefined) return <Box sx={{ p: 2, color: "text.secondary" }}>Loading DFS data…</Box>;
  const model = (proj && proj.model) || {}; const noProj = !proj || !Object.keys(proj.players || {}).length;
  const plan = Array.from({ length: U.n }, (_, i) => (U.goal === "ceiling" ? "ceiling" : i < Math.min(U.aggr, U.n) ? "aggressive" : "balanced"));
  const ruleFits = DFS.scoreRuleFits(rl, plan, contest) && !Object.values(U.marks).some((m) => m === "lock" || m === "cpt"), ruleOn = ruleFits && U.scoreRule;   // five tournament lineups on a multi-game slate with nobody locked in: the score rule can replace the two fixed limits (a choice, off by default)
  const myForContest = contest ? doc.lineups.filter((l) => l.cid === contest.id) : [];
  const room = contest ? DFS.entryRoom(contest, (+contest.have || 0), U.n) : null;
  // "One lineup for each of my contests" needs two tournaments on the slate; a change to a slate with fewer goes back to the automatic build
  if (U.mode === "multi" && multiList.length < 2) U.mode = "auto";
  // its first picks are set here, before the Build button counts them (set inside MultiBox they reached the button one render late: "Build 0 lineups", switched off, until a box was ticked). Once per slate: another slate gets its own first picks, and going back keeps what was ticked
  if (U.mode === "multi" && slate && !U.multiSeen[slate.slateId]) { U.multi = U.multi || {}; multiList.filter(usualContest).slice(0, DFS.MULTI.max).forEach((c) => { U.multi[String(c.id)] = true; }); U.multiSeen[slate.slateId] = true; }
  const multiPicked = U.mode === "multi" ? multiList.filter((c) => U.multi && U.multi[String(c.id)]) : [];
  // lineups he already saved on this game's other contests: the multi build keeps its new lineups apart from them
  const apartSaved = U.mode === "multi" ? doc.lineups.filter((l) => { const sc = doc.contests && doc.contests[l.cid], sid = String((sc && sc.siteId) || String(l.cid).replace(/^dk/, "")); return dkList.some((c) => String(c.id) === sid) && !multiPicked.some((c) => String(c.id) === sid); }) : [];
  const nGo = U.mode === "multi" ? multiPicked.length : U.mode === "script" && U.script === "spread" ? Math.min(U.n, 5) : U.n;   // spreading over one game's scripts makes 5 at most
  const lockN = Object.values(U.marks).filter((m) => m === "lock" || m === "cpt").length, outN = Object.values(U.marks).filter((m) => m === "x").length;
  // Picking an imported contest. From the ranking after a build, the lineups stay on screen (they are what was ranked).
  const pickContest = (c, keep) => { Object.assign(contest, fromDk(c)); const m = DFS.maxLineups(contest); if (U.n > m) { U.n = m; U.aggr = Math.ceil(m * 0.6); U.styleList = null; if (U.maxExp && U.maxExp > m) U.maxExp = null; } if (!keep) U.result = null; re(); };

  // base settings for "Your contests tonight": the same locks, excludes and rules as a one-contest build
  const nightBase = () => { const locks = Object.keys(U.marks).filter((id) => U.marks[id] === "lock"), cpt = Object.keys(U.marks).find((id) => U.marks[id] === "cpt"), exclude = Object.fromEntries(Object.keys(U.marks).filter((id) => U.marks[id] === "x").map((id) => [id, 1]));
    if (Object.values(U.marks).some((m) => m === "pool")) pool.players.forEach((p) => { if (!U.marks[p.id]) exclude[p.id] = 1; });
    const r = rulesFor(slate, null); return { rules: r, locks, cptLock: cpt, exclude, limits: limitsArg(pool), sims: 1500, useOwnership: pool.hasOwnership, single: r.single ? { oneRb: U.oneRb, noDstVsQb: U.noDstQb } : undefined }; };
  async function build() {
    setErr(null); setBusy([0, "Starting"]); await tick();
    try {
      const locks = Object.keys(U.marks).filter((id) => U.marks[id] === "lock"), cpt = Object.keys(U.marks).find((id) => U.marks[id] === "cpt"), exclude = Object.fromEntries(Object.keys(U.marks).filter((id) => U.marks[id] === "x").map((id) => [id, 1]));
      // player pool mode (Dec 6 2026): once any player is put in the pool, only the pool and locked players are used
      if (Object.values(U.marks).some((m) => m === "pool")) pool.players.forEach((p) => { if (!U.marks[p.id]) exclude[p.id] = 1; });
      const topG = !rl.single && U.top3 ? DFS.topTotalGames(pool, 3) : [];
      const stack = rl.single || U.stack === "none" ? null : { min: +U.stack[0], bringBack: U.stack.length > 1 };
      const auto = U.mode === "auto", base = { rules: rl, contest, locks, cptLock: cpt, exclude, limits: limitsArg(pool), existing: myForContest.map((l) => l.saved.key), sims: 1500, useOwnership: pool.hasOwnership, stackGames: topG.length ? topG : undefined, ownLimit: !rl.single && U.ownLim && pool.hasOwnership ? true : undefined, ownField: U.ownField && pool.hasOwnership ? true : undefined, single: rl.single ? { oneRb: U.oneRb, noDstVsQb: U.noDstQb } : undefined };
      const sp = U.mode === "script" ? scriptPick(pool, proj) : null, sty = U.mode === "style" ? DFS.styleSpecs(U.styleSet === "mix" ? styleList() : U.style, U.n, U.styleAdj) : null;
      const res = U.mode === "multi" ? await DFS.buildForContests(pool, model, { ...base, contest: undefined, existing: [], byRisk: false /* by chip is for "Your contests tonight"; this step shows no chip and has no payout box for these contests */, keepApart: pool ? apartSaved.map((l) => DFS.unpack(l.saved, pool, rl)) : [] }, multiPicked.map((c) => ({ ...fromDk(c), id: "dk" + c.id })), (f, t) => setBusy([f, t]), tick)
        : sty ? await DFS.generate(pool, model, { ...base, specs: sty.specs, risk: sty.risk, valueEmphasis: 0.5 }, (f, t) => setBusy([f, t]), tick)
        : sp ? await DFS.scriptBuild(pool, model, base, U.n, U.script === "spread" ? { spread: sp.game, odds: sp.odds ? { [sp.game]: sp.odds } : null } : { scripts: { [sp.game]: U.script } }, (f, t) => setBusy([f, t]), tick)
        : auto ? await DFS.autoBuild(pool, model, stack ? { ...base, stack } : base, U.n, (f, t) => setBusy([f, t]), tick)
        : await DFS.generate(pool, model, { ...base, plan, stack, risk: U.risk, valueEmphasis: U.value, ...(ruleOn ? { scoreRule: true } : { maxShared: U.maxShared || undefined, maxExposure: U.maxExp || undefined }) }, (f, t) => setBusy([f, t]), tick);
      // what the builder picked becomes the starting point if you switch to setting it yourself
      if (auto && res.auto) { const pk = res.auto.picked; U.risk = pk.risk; U.value = pk.value; U.maxShared = null; U.maxExp = null;
        if (pk.plan.every((t) => t === "ceiling")) U.goal = "ceiling"; else { U.goal = "mix"; U.aggr = pk.plan.filter((t) => t === "aggressive").length; } }
      if (res.error) { setErr(res.error + (res.warnings && res.warnings.length ? " " + res.warnings.join(" ") : "")); U.result = null; } else U.result = { ...res, at: new Date().toISOString(), rules: rl, slateKey: slate.key, contest: { ...contest }, around: aroundNames(pool) };
    } catch (e) { setErr("The lineup builder stopped: " + ((e && e.message) || e)); }
    setBusy(null); re();
    if (U.result) setTimeout(() => { const el = document.querySelector("[data-testid=dfs-results]"); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  }
  async function saveLineups(lus) {
    const now = new Date().toISOString();
    if (lus.some((l) => l.forContest)) {   // one lineup for each of several contests: each is saved under its own contest
      let next = doc, n = 0;
      lus.forEach((l, i) => { const fc = l.forContest; if (!fc) return; const c = multiList.find((x) => String(x.id) === String(fc.siteId)); if (!c) return; const cid = "dk" + c.id;
        if (next.lineups.some((x) => x.cid === cid && x.saved.key === l.key)) return; n++;
        next = { ...next, contests: { ...next.contests, [cid]: { ...newContest(slate, rl), ...fromDk(c), id: cid, slateKey: slate.key, slateLabel: slate.label || `${SITE[slate.site]} ${rl.name}`, slateId: slate.slateId || null } },
          lineups: next.lineups.concat([{ id: "l" + Date.now() + i, cid, saved: DFS.pack(l), savedAt: now, entered: false, cfg: stampCfg(pool, rl, l) }]) }; });
      if (!n) { toast("Already saved."); return; }
      if (await persist(next)) toast(`${n} lineup${n > 1 ? "s" : ""} saved in the app, each under its contest. Not entered on ${SITE[slate.site]} until you upload or type them there.`);
      return; } const have = new Set(doc.lineups.filter((l) => l.cid === contest.id).map((l) => l.saved.key)); const add = lus.filter((l) => !have.has(l.key));
    if (!add.length) { toast("Already saved."); return; }
    const next = { ...doc, contests: { ...doc.contests, [contest.id]: { ...contest, table: contest.table || null, slateKey: slate.key, slateLabel: slate.label || `${SITE[slate.site]} ${rl.name}`, slateId: slate.slateId || null } },
      lineups: doc.lineups.concat(add.map((l, i) => ({ id: "l" + Date.now() + i, cid: contest.id, saved: DFS.pack(l), savedAt: now, entered: false, cfg: stampCfg(pool, rl, l) }))) };
    if (await persist(next)) toast(`${add.length} lineup${add.length > 1 ? "s" : ""} saved in the app. Not entered on ${SITE[slate.site]} until you upload or type them there.`);
  }
  async function download(name, text) { const left = await saveTextFile(name, text); if (left) setCopy({ name, text: left }); }

  return (
    <Stack sx={{ gap: 1.5 }} data-testid="dfs">
      <Typography variant="h5" component="h2" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>DFS {PAGE_NAME[page] || "lineups"}</Typography>
      {page === "dfs" && <EasyBuilder dk={dk} slate={slate} pool={pool} rl={rl} contest={contest} dkList={dkList} setSlate={setSlate} pickContest={pickContest} build={build} busy={busy} err={U.more ? null : err} re={re} />}
      {page === "dfs" && U.more && <Typography variant="body2" color="text.secondary" data-testid="dfs-intro">Up to {DFS.MAX_LINEUPS} DraftKings or FanDuel lineups from the app's projections. Projections, floors, ceilings and finish rates are estimates tested on past seasons' stats, not on real contests: nothing here is a promise of winning or cashing.</Typography>}
      {noProj && <Alert severity="warning" sx={{ borderRadius: 2 }}>The app has no DFS projections yet (they arrive with the next full data refresh). You can still load a slate, upload your own projections file and build from that.</Alert>}

      {(page === "dfs-players" || page === "dfs-mine") && <SlateStep proj={proj} dk={dk} slate={slate} pool={pool} rl={rl} setSlate={setSlate} re={re} compact />}
      {page === "dfs-players" && slate && pool && rl && <HiddenStep pool={pool} rl={rl} model={model} re={re} />}
      {page === "dfs-players" && slate && pool && rl && <PoolStep pool={pool} rl={rl} re={re} />}
      {/* Build page: on wide screens slate and contest sit on the left, the quick player lists on the right. */}
      {page === "dfs" && U.more && <Box data-testid="dfs-top" sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,1.1fr) minmax(0,1fr)" }, gap: 1.5, alignItems: "start" }}>
        <Stack sx={{ gap: 1.5, minWidth: 0 }}>
          <SlateStep proj={proj} dk={dk} slate={slate} pool={pool} rl={rl} setSlate={setSlate} re={re} compact={false} />
          {slate && pool && rl && dkList.length > 0 && <NightSection slate={slate} pool={pool} rl={rl} proj={proj} dkList={dkList} doc={doc} persist={persist} download={download} baseFor={nightBase} re={re} />}
          {slate && contest && rl && <ContestStep slate={slate} contest={contest} rl={rl} list={dkList} fits={fits} pick={pickContest} re={re} mine={myForContest.length} />}
        </Stack>
        {slate && pool && rl && <Box sx={{ minWidth: 0 }}><Sec id="spot" title="3. Players to know" sub="Quick lists from this slate's projections. Lock a player into every lineup or leave him out right here.">
          <Spotlight pool={pool} rl={rl} marks={U.marks} mark={(id, v) => { markPlayer(id, v); re(); }} games={proj && proj.games} hidden={U.hv && U.hv.pool === pool ? U.hv.res.hidden : null} U={U} re={re} /></Sec></Box>}
      </Box>}

      {page === "dfs" && U.more && slate && contest && rl && (
        <Sec id="build" title="4. Build lineups" sub={U.mode === "multi" ? "Pick the tournaments you entered on this slate. Each gets its own lineup, matched to its field size and prizes, with a different captain or quarterback and few players in common." : U.mode === "auto" ? "The builder picks how to build for your contest. Pick another way to build any time." : U.mode === "style" ? "Pick a style for every lineup or one per lineup, then adjust its switches. Each lineup shows why every player is in it. Styles shape how lineups are built; they are not chances of winning." : U.mode === "script" ? "You say how a game goes; the lineups are built from projections adjusted for that. Nobody knows the script beforehand: these are lineups for IF it happens." : "Aggressive lineups chase a first-place score; balanced lineups aim to finish in the paid places more often; highest-ceiling lineups are simply the ones with the best 85th-percentile total on simulated slates. These are goals for the optimizer, not chances."}>
          <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", alignItems: "center" }}>
            <TextField select label="How to build" value={U.mode} onChange={(e) => { U.mode = e.target.value; U.result = null; re(); }} sx={{ minWidth: 260 }} slotProps={{ htmlInput: { "data-testid": "dfs-mode" } }}>
              <MenuItem value="auto">Builder decides for this contest</MenuItem><MenuItem value="manual">I'll set goal and risk</MenuItem><MenuItem value="style">Build styles: Safe, Upside, All in</MenuItem><MenuItem value="script">Game scripts: build for how a game goes</MenuItem>{multiList.length > 1 && <MenuItem value="multi">One lineup for each of my contests</MenuItem>}</TextField>
            {U.mode !== "multi" && <TextField select label="Lineups" value={U.n} onChange={(e) => { U.n = +e.target.value; U.aggr = Math.ceil(U.n * 0.6); U.maxExp = U.maxExp && U.maxExp > U.n ? null : U.maxExp; U.result = null; re(); }} sx={{ width: 110 }} slotProps={{ htmlInput: { "data-testid": "dfs-n" } }}>
              {countChoices(DFS.maxLineups(contest), U.n).map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}</TextField>}
            {U.mode === "manual" && <TextField select label="Goal" value={U.goal === "ceiling" ? "ceiling" : Math.min(U.aggr, U.n)} onChange={(e) => { if (e.target.value === "ceiling") U.goal = "ceiling"; else { U.goal = "mix"; U.aggr = +e.target.value; } U.result = null; re(); }} sx={{ minWidth: 230 }} slotProps={{ htmlInput: { "data-testid": "dfs-goal" } }}>
              <MenuItem value="ceiling">Highest ceilings (all {U.n})</MenuItem>
              {[0].concat(countChoices(U.n, Math.min(U.aggr, U.n))).map((a) => <MenuItem key={a} value={a}>{a} aggressive, {U.n - a} balanced</MenuItem>)}</TextField>}
          </Stack>
          {(U.mode === "multi" || U.n > 1) && <LimitsBox pool={pool} rl={rl} n={U.mode === "multi" ? Math.max(2, multiPicked.length) : U.n} re={re} />}
          {U.mode === "multi" ? <MultiBox list={multiList} rl={rl} re={re} apart={apartSaved.length} /> : U.mode === "auto" ? <AutoNote contest={contest} n={U.n} rl={rl} /> : U.mode === "style" ? <StyleBox rl={rl} pool={pool} re={re} /> : U.mode === "script" ? <ScriptBox pool={pool} rl={rl} proj={proj} re={re} /> : <>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
            <Box><Typography id="dfs-value-l" variant="body2">Value emphasis: {U.value < 0.34 ? "low" : U.value < 0.67 ? "medium" : "high"}</Typography>
              <Slider aria-labelledby="dfs-value-l" value={U.value} min={0} max={1} step={0.1} onChange={(e, v) => { U.value = v; re(); }} /><Est>How hard to lean on cheaper players who have a real role and a high ceiling for their price.</Est></Box>
            <Box><Typography id="dfs-risk-l" variant="body2">Risk: {U.risk < 0.34 ? "low" : U.risk < 0.67 ? "tournament (default)" : "high"}</Typography>
              <Slider aria-labelledby="dfs-risk-l" value={U.risk} min={0} max={1} step={0.1} onChange={(e, v) => { U.risk = v; re(); }} /><Est>Higher risk builds more lineups around boom outcomes and stacks instead of the steady projection.</Est></Box>
          </Box>
          <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap" }}>
            <TextField select label="Most players two lineups share" value={ruleOn ? 0 : U.maxShared || 0} disabled={ruleOn} onChange={(e) => { U.maxShared = +e.target.value || null; re(); }} sx={{ minWidth: 230 }} slotProps={{ htmlInput: { "data-testid": "dfs-max-shared" } }}>
              <MenuItem value={0}>{ruleOn ? "Replaced by the score rule" : `Automatic (${rl.single ? 4 : 6} of ${rl.slots.length})`}</MenuItem>
              {Array.from({ length: rl.slots.length - 1 }, (_, i) => i + 1).map((n) => <MenuItem key={n} value={n}>{n} of {rl.slots.length}</MenuItem>)}</TextField>
            <TextField select label="Most lineups one player is in" value={ruleOn ? 0 : U.maxExp || 0} disabled={ruleOn} onChange={(e) => { U.maxExp = +e.target.value || null; re(); }} sx={{ minWidth: 230 }} slotProps={{ htmlInput: { "data-testid": "dfs-max-exp" } }}>
              <MenuItem value={0}>{ruleOn ? "Replaced by the score rule" : `Automatic (${Math.max(1, Math.ceil(U.n * (rl.single ? 1 : 0.8)))} of ${U.n})`}</MenuItem>
              {countChoices(U.n, U.maxExp).map((n) => <MenuItem key={n} value={n}>{n} of {U.n}</MenuItem>)}</TextField>
          </Stack>
          {ruleFits && <Box data-testid="dfs-score-rule"><FormControlLabel control={<Switch checked={!!U.scoreRule} onChange={(e) => { U.scoreRule = e.target.checked; U.result = null; re(); }} slotProps={{ input: { "data-testid": "dfs-score-rule-switch" } }} />} label="Keep the five lineups apart by their simulated scores instead (a choice, off by default)" />
            <Why label="How this was tested">In place of the two limits above, any two lineups' simulated scores may correlate at most {DFS.DIVERSITY.corr}. Tested on simulated slates only, for the chance that at least one of the five reaches the top 1%: ahead of the limits in 8 of 8 comparisons on Week 12 (by 0.5 to 1.4 points on about 14 to 24%); on Week 13 level on the main slate and ahead on the Thursday-to-Monday slate (by 0.5 to 0.7). Cash coverage was level. One player can then be in all five lineups. It stays a choice until it holds up on more weeks; real results so far show no difference either way.</Why></Box>}
          </>}
          <BuildAround pool={pool} rl={rl} re={re} />
          <MoreSettings n={moreChanged(pool, rl)}>
            {!rl.single && <TopGames pool={pool} re={re} />}
            {!rl.single && <OwnLimit pool={pool} re={re} />}
            <OwnField pool={pool} rl={rl} re={re} />
            {!rl.single && (U.mode === "auto" || U.mode === "manual") && <StackRule re={re} />}
            {rl.single && <Box data-testid="dfs-single-rules">
              <FormControlLabel control={<Switch checked={U.oneRb} onChange={(e) => { U.oneRb = e.target.checked; U.result = null; re(); }} slotProps={{ input: { "data-testid": "dfs-onerb" } }} />} label="At most one running back from each team" />
              <Why label="Why?">On unless you turn it off. Two backs from one team share the same carries: in 979 past single-game lineups that had two, the one-back version scored 1.2 more real points on average. Players you lock are never dropped for it.</Why>
              <FormControlLabel control={<Switch checked={U.noDstQb} onChange={(e) => { U.noDstQb = e.target.checked; U.result = null; re(); }} slotProps={{ input: { "data-testid": "dfs-nodstqb" } }} />} label="No defense when the captain is the other team's quarterback" />
              <Why label="Why?">Off unless you turn it on. In 431 past lineups this rule cost 1.4 real points on average, so the builder does not apply it by itself.</Why>
            </Box>}
            <PlayerPool pool={pool} rl={rl} re={re} />
          </MoreSettings>
          {U.mode !== "multi" && room && room.message && (!room.ok || contest.siteId || contest.name || contest.maxPerUser) && <Alert severity={room.ok ? "info" : "error"} sx={{ borderRadius: 2 }} data-testid="dfs-room">{room.message}</Alert>}
          {pool.stats.matched < rl.slots.length && <Alert severity="error" sx={{ borderRadius: 2 }}>Only {pool.stats.matched} players in this slate have a projection. Upload a projections file or wait for the next data refresh.</Alert>}
          {err && <Alert severity="error" sx={{ borderRadius: 2 }} data-testid="dfs-error">{err}</Alert>}
          {busy ? <Box aria-live="polite"><LinearProgress variant="determinate" value={Math.round(busy[0] * 100)} /><Est>{busy[1]}…</Est></Box>
            : <Button variant="contained" size="large" onClick={build} disabled={pool.stats.matched < rl.slots.length || (U.mode === "multi" ? nGo < 2 || nGo > DFS.MULTI.max : room && !room.ok)} sx={{ minHeight: 48 }} data-testid="dfs-go">{U.result ? "Rebuild" : "Build"} {nGo} lineup{nGo === 1 ? "" : "s"}{U.mode === "multi" ? `, one for each contest` : ""}</Button>}
        </Sec>)}

      {page === "dfs" && U.result && rl && pool && <Results res={U.result} rl={U.result.rules} pool={pool} model={model} contest={contest} slate={slate} onSave={saveLineups} download={download} re={re} saved={new Set(myForContest.map((l) => l.saved.key))} fits={fits} pick={pickContest} />}
      {page === "dfs-mine" && <LateSwapAll slate={slate} pool={pool} rl={rl} contest={contest} doc={doc} results={results} download={download} persist={persist} />}
      {page === "dfs-mine" && <Saved doc={doc} persist={persist} slate={slate} pool={pool} dk={dk} results={results} setSlate={setSlate} download={download} re={re} />}
      {page === "dfs-mine" && !doc.lineups.length && <Alert severity="info" sx={{ borderRadius: 2 }} data-testid="dfs-mine-empty">No saved lineups yet. Build some on the Build page and tap "Save in the app" to keep them here for news and late swaps.</Alert>}
      {page === "dfs-mine" && slate && contest && rl && pool && <CheckMine slate={slate} pool={pool} rl={rl} contest={contest} model={model} re={re} />}
      {page === "dfs-results" && <DfsTracker doc={doc} persist={persist} results={results} download={download} />}
      {page === "dfs-results" && <ReportCard results={results} site={slate ? slate.site : "dk"} />}
      {page === "dfs-results" && <LearnBox doc={doc} persist={persist} model={model} />}
      {(page === "dfs" || page === "dfs-players") && slate && contest && rl && pool && <BuildBar busy={busy} always={page === "dfs-players"} disabled={pool.stats.matched < rl.slots.length || (U.mode === "multi" ? nGo < 2 || nGo > DFS.MULTI.max : room && !room.ok)}
        label={`${U.result ? "Rebuild" : "Build"} ${nGo}`} sub={`${slate.label || rl.name} · ${nGo} lineup${nGo === 1 ? "" : "s"}${U.mode === "multi" ? ", one for each contest" : ""}${lockN ? ` · ${lockN} locked` : ""}${outN ? ` · ${outN} out` : ""}`}
        onBuild={() => { if (page !== "dfs") location.hash = "dfs"; build(); }} />}

      <Dialog open={!!copy} onClose={() => setCopy(null)} fullWidth maxWidth="sm">
        <DialogTitle>{copy && copy.name}</DialogTitle>
        <DialogContent><Typography variant="body2" sx={{ mb: 1 }}>This device did not save the file. Copy the text below into a file with that name.</Typography>
          <TextField multiline fullWidth minRows={6} maxRows={14} value={copy ? copy.text : ""} slotProps={{ htmlInput: { readOnly: true, "aria-label": "File contents" } }} /></DialogContent>
        <DialogActions><Button onClick={() => setCopy(null)}>Close</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}

// "Sun, Dec 6, 1:00 PM" from the import's "2026-12-06T13:00" (Eastern time), or the raw text if it cannot be read.
function slateStart(et) { const ms = FB.etToUtcMs(et); return isFinite(ms) ? FB.fmtEt(ms, { month: "short", day: "numeric" }) + " ET" : String(et || "").replace("T", " "); }

function SlateStep({ proj, dk, slate, pool, rl, setSlate, re, compact }) {
  const [problem, setProblem] = useState(null);
  const onFile = (text, name) => { const s = DFS.readSalaryFile(text, { kickoffs: kickoffs() }); if (!s.players.length) { setProblem(s.problems.join(" ")); return; }
    setProblem(s.problems.length ? s.problems.slice(0, 3).join(" ") : null); const ef = DFS.readEntriesFile(text); U.entries = ef.entries.length ? ef : U.entries;
    setSlate({ ...s, label: name, source: "your file", at: new Date().toISOString() }); };
  const dkSlates = (dk && dk.slates) || [];
  const games = slate ? slate.games.slice().sort((a, b) => (a.startMs || 0) - (b.startMs || 0)) : [];
  const inProj = slate && proj ? slate.games.filter((g) => (proj.games || []).some((x) => `${x.away}@${x.home}` === g.key)).length : 0;
  return (
    <Sec id="slate" title={compact ? "Slate" : "1. Slate"} sub={compact ? null : "The app picks the next Main slate (or the one you used last). Change it, or upload a DraftKings salary file or FanDuel player list."}>
      <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
        <TextField select label="DraftKings slate (imported)" value={slate && slate.slateId ? slate.slateId : ""} disabled={!dkSlates.length} onChange={(e) => { const sl = dkSlates.find((x) => x.id === e.target.value); if (sl) { setProblem(null); setSlate(slateFromDk(sl, dk.fetched_at)); } }}
          sx={{ minWidth: 260, flex: 1, "& .MuiInputBase-input.MuiSelect-select": { whiteSpace: "normal" } }} helperText={dkSlates.length ? `Imported ${stamp(dk.fetched_at)}` : "No DraftKings import yet: upload a file instead"} slotProps={{ htmlInput: { "data-testid": "dfs-dk-slate" } }}>
          {dkSlates.map((s) => <MenuItem key={s.id} value={s.id}>{s.format === "showdown" ? "Showdown" : "Classic"} · {s.label} · {s.games} game{s.games > 1 ? "s" : ""} · {slateStart(s.start_et)}</MenuItem>)}
        </TextField>
        <FileButton label="Upload salary file" onText={onFile} testid="dfs-upload-salary" />
      </Stack>
      {problem && <Alert severity="warning" sx={{ borderRadius: 2 }}>{problem}</Alert>}
      {slate && rl && pool && <>
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }} data-testid="dfs-slate-summary">
          <Chip label={rl.name} color="primary" /><Chip label={`${money(rl.cap)} cap · ${slate.games.length} game${slate.games.length > 1 ? "s" : ""}`} variant="outlined" />
          <Chip label={`${pool.stats.matched} with a projection of ${slate.players.length} players`} variant="outlined" color={pool.stats.matched >= rl.slots.length ? "default" : "error"} />
        </Stack>
        {!compact && <>
        <Est>Salaries: {slate.source}, {stamp(slate.at)}. Projections: {proj ? `${model_name(proj)}, made ${stamp(proj.generated_at)} from stats through Week ${proj.stats_through_week}` : "none loaded"}.
          {proj && slate.games.length > 0 && inProj < slate.games.length ? ` Only ${inProj} of this slate's ${slate.games.length} games are in the app's Week ${proj.week} projections: check the slate is this week's.` : ""}</Est>
        {games.length > 0 && <Why label="Games and kickoffs" testid="dfs-slate-games">{games.map((g) => `${g.key} ${g.startMs ? FB.fmtEt(g.startMs, {}) : ""}`).join(" · ")}</Why>}
        </>}
        {(pool.warnings || []).map((w, i) => <Alert key={i} severity="warning" sx={{ borderRadius: 2 }} data-testid="dfs-qb-warning">{w}</Alert>)}
        {!compact && <>
        <InjuryLine pool={pool} re={re} />
        <WindLine pool={pool} re={re} />
        <LineMoveLine pool={pool} proj={proj} feed={S.oddsFeed} re={() => { U.result = null; re(); }} />
        <PropsLine pool={pool} re={re} ready={!U.propsOn || !!S.bets} />
        <BackLine pool={pool} re={re} />
        <RulesBox rl={rl} slate={slate} re={re} />
        </>}
      </>}
    </Sec>
  );
}
const model_name = (proj) => (proj.model && proj.model.name) || "app model";

/* Which week's injury report the statuses are from, and what was done with it. Only a report for the slate's own
   week removes or discounts anyone (research log, run 10); last week's is shown as last week's. */
// Players coming back from missed games: a plain list and what was measured. A flag only; nothing is reduced.
/* One adjustment on one line (UX pass): what it did, its switch, and the full explanation under Details. */
export function Adj({ testid, head, control, children, label = "Details" }) {
  const [open, setOpen] = useState(false);
  return (<Box data-testid={testid} sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", columnGap: 1, py: 0.25, borderTop: 1, borderColor: "divider" }}>
    <Typography variant="body2" component="div">{head} <ButtonBase onClick={() => setOpen(!open)} aria-expanded={open} sx={{ typography: "body2", color: "primary.main", fontWeight: 700, verticalAlign: "baseline", borderRadius: 1, px: 0.5, minHeight: 32 }}>{open ? "Hide" : label}</ButtonBase></Typography>
    {control || <span />}
    <Collapse in={open} sx={{ gridColumn: "1 / -1" }}><Box sx={{ display: "grid", gap: 0.5, pb: 0.75 }}>{children}</Box></Collapse>
  </Box>);
}
export const sw = (checked, set, testid, label) => <Switch checked={checked} onChange={(e) => set(e.target.checked)} slotProps={{ input: { "data-testid": testid, "aria-label": label } }} />;
export function BackLine({ pool, re }) {
  const outM = pool.players.filter((p) => p.outBy === "missed").sort((a, b) => (b.app || 0) - (a.app || 0)), notOff = pool.players.some((p) => p.miss && p.flags.some((f) => /switch is off/.test(f))), M = DFS.MISSED;
  const back = pool.players.filter((p) => p.miss && !p.out && p.proj !== null).sort((a, b) => b.proj - a.proj); const B = DFS.BACK;
  if (!back.length && !outM.length && !notOff) return null;
  const rule = outM.length > 0 || notOff, label = "Leave out players who missed their team's last 2+ games and are not on this week's injury report";
  // the names are on the line itself: leaving a player out is the one thing here that can cost a lineup if he does play
  const who = outM.slice(0, 3).map((p) => p.name).join(", ") + (outM.length > 3 ? ` and ${outM.length - 3} more` : "");
  return (<Adj testid="dfs-back-line" head={<><b>Missed games:</b> {rule ? (outM.length ? `left out: ${who}` : "nobody left out (the switch is off)") : ""}{rule && back.length ? "; " : ""}{back.length ? `${back.length} back, a flag only` : ""}</>}
    control={rule ? sw(U.missOut, (v) => { U.missOut = v; U.result = null; re && re(); }, "dfs-missout", label) : null}>
    {rule && <>
      <Typography variant="body2" data-testid="dfs-missed-line"><b>Missed their team's last 2+ games and not on this week's injury report:</b> {outM.length ? `left out: ${outM.slice(0, 8).map((p) => `${p.name} (last played Week ${p.miss.last}, missed ${p.miss.n})`).join(", ")}${outM.length > 8 ? ` and ${outM.length - 8} more` : ""}.` : "not left out (the switch is off)."}</Typography>
      <Typography variant="body2">The switch: {label}.</Typography>
      <Est>In Weeks 1 to 13 of 2026, players like these ({M.twoPlus.n} player-weeks) played {Math.round(100 * M.twoPlus.played)}% of the time. Leaving them out cut the projection miss from {M.twoPlus.missKeep} to {M.twoPlus.missZero} points per player. A player who missed only one game stays in and is flagged ({Math.round(100 * M.one.played)}% of those played). Switch it off when you know he plays, for example after inactives come out.</Est></>}
    {back.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}><b>Back from missed games:</b> {back.slice(0, 8).map((p) => `${p.name} (last played Week ${p.miss.last}, missed ${p.miss.n})`).join(", ")}{back.length > 8 ? ` and ${back.length - 8} more` : ""}. In real results from 2021 to 2026, players like these who returned with no injury flag scored {Math.round(100 * B.lo)} to {Math.round(100 * B.hi)}% of their usual points, against {Math.round(100 * B.rest)}% for players who had not missed ({B.n} player-weeks, a small sample). Shown as a flag only: their projections are not reduced.</Typography>}
  </Adj>);
}
export const shortContest = (name) => String(name || "").replace(/^NFL Showdown /, "").replace(/\s*\(.*\)\s*$/, "").replace(/\s*\[.*?\]/g, "").trim() || "this contest";
/* One lineup for each of several contests (Dec 7 2026): pick the tournaments; DFS.buildForContests does the rest. */
// picked at first: single-entry tournaments of 500+ entries at $25 or less (the kind he plays), smallest field first; tiny high-stakes ones are listed after them
const usualContest = (c) => +c.max_per_user === 1 && +c.field >= 500 && +c.fee <= 25;
function MultiBox({ list, rl, re, apart }) {
  const usual = usualContest; if (U.multi === null) U.multi = {};   // the first picks are set by the page (see multiSeen)
  const [more, setMore] = useState(false), picked = list.filter((c) => U.multi[String(c.id)]), shown = more ? list : list.filter((c) => U.multi[String(c.id)] || usual(c)).concat(list.filter((c) => !U.multi[String(c.id)] && !usual(c) && +c.max_per_user === 1)).slice(0, 12);
  const flip = (c) => { const k = String(c.id); if (U.multi[k]) delete U.multi[k]; else U.multi[k] = true; U.result = null; re(); };
  return (<Box sx={{ display: "grid", gap: 0.5 }} data-testid="dfs-multi">
    <Typography variant="body2">Picked {picked.length} of {list.length} tournaments on this slate{picked.length > DFS.MULTI.max ? ` (${DFS.MULTI.max} at most)` : picked.length < 2 ? " (pick two or more)" : ""}.</Typography>
    {shown.map((c) => <FormControlLabel key={c.id} control={<Checkbox size="small" checked={!!U.multi[String(c.id)]} onChange={() => flip(c)} />} label={`${shortContest(c.name)}: ${money(c.fee)} entry, ${(+c.field || 0).toLocaleString()} entries${+c.max_per_user === 1 ? ", single entry" : `, up to ${c.max_per_user} each`}`} />)}
    {!more && list.length > shown.length && <Button size="small" onClick={() => setMore(true)} sx={{ justifySelf: "start" }}>Show all {list.length}</Button>}
    {apart > 0 && <Typography variant="body2" data-testid="dfs-multi-apart">You have {apart} saved lineup{apart > 1 ? "s" : ""} on this game's other contests. The new lineups won't use {apart > 1 ? "their captains" : "its captain"} and share at most {rl.single ? DFS.MULTI.shared.single : DFS.MULTI.shared.classic} players with {apart > 1 ? "each" : "it"}.</Typography>}
    <Why label="How this works and how it was tested">The builder makes {DFS.MULTI.cand} candidate lineups per contest, each with its own {rl.single ? "captain" : "quarterback"}, judges every one in every contest you picked (its field size and prizes, on simulated slates it was not built from), and gives each contest the one that pays back most there, with at most {rl.single ? DFS.MULTI.shared.single : DFS.MULTI.shared.classic} players in common between any two. Bigger fields reward a top finish more, so they get the bolder lineups. On 24 past Showdowns built for three contest sizes, the best of the three lineups reached 77% of the best possible score, against 73% when each contest was built alone (which gave all three the same lineup on 15 of them); the average lineup was 67% against 70%. That is the cost of spreading out.</Why>
  </Box>);
}
export function InjuryLine({ pool, re }) {
  const j = pool.injuries, st = pool.stats; if (!j || j.week == null) return null;
  const outs = pool.players.filter((p) => p.outBy === "report"), qs = pool.players.filter((p) => p.q && p.fullProj != null), names = (a) => a.slice(0, 6).map((p) => p.name).join(", ") + (a.length > 6 ? ` and ${a.length - 6} more` : "");
  // a report for this week that names nobody may only mean the teams have not given game statuses yet; the site's own marks apply either way
  const anyQ = pool.players.some((p) => p.q), siteOut = pool.players.filter((p) => p.out && p.outBy === "site").length, siteQ = pool.players.filter((p) => !p.out && !p.q && /^(Q|QUESTIONABLE)$/.test(p.status)).length, pl = (n) => `${n} player${n === 1 ? "" : "s"}`;
  const qOn = pool.players.some((p) => p.q && { RB: 1, WR: 1, TE: 1 }[p.pos] && p.src !== "your file"), qLabel = `Count Questionable running backs, receivers and tight ends at ${Math.round(100 * j.cut)}%`;
  if (!j.fresh) return (<Adj testid="dfs-inj-line" head={<><b>Injuries:</b> Week {j.slateWeek}'s report is not in yet</>}><Typography variant="body2"><b>Injury report on hand: Week {j.week}, not this week's.</b> Week {j.slateWeek}'s report is not in yet, so nobody is removed or discounted on it.{st.stale ? ` ${st.stale} player${st.stale > 1 ? "s" : ""} on this slate carr${st.stale > 1 ? "y" : "ies"} a Week ${j.week} status, shown with that week in the player list.` : ""} Game statuses for Sunday's teams are published on Friday afternoon.</Typography></Adj>);
  return (<Adj testid="dfs-inj-line" label="Who" head={<><b>Injuries (Week {j.week} report):</b> {outs.length} left out{qOn ? `, ${U.qCut ? `${qs.length} Questionable at ${Math.round(100 * j.cut)}%` : "Questionable at full value"}` : ""}</>}
    control={qOn ? sw(U.qCut, (v) => { U.qCut = v; U.result = null; re(); }, "dfs-qcut", qLabel) : null}>
    <Typography variant="body2"><b>Injury report: Week {j.week} (this week's).</b> {outs.length ? `Left out as Out or Doubtful: ${names(outs)}.` : "Nobody on this slate is listed Out or Doubtful on it so far."}{qs.length || anyQ ? "" : " Nobody with a projection is listed Questionable."}{!outs.length && !anyQ ? " Teams give game statuses on Friday afternoon (Saturday for a Monday game), and a report without them names nobody, so this can change at the app's next full refresh." : ""}{siteOut || siteQ ? ` By the site's own marks in the salary list, ${pl(siteOut)} on this slate ${siteOut === 1 ? "is" : "are"} left out${siteQ ? ` and ${siteQ} ${siteQ === 1 ? "is" : "are"} marked questionable (flagged, not discounted)` : ""}.` : ""}</Typography>
    {qOn && <>
      <Typography variant="body2">The switch: {qLabel}.</Typography>
      <Est>{U.qCut ? `Counted at ${Math.round(100 * j.cut)}%: ${names(qs)}. ` : ""}</Est><Why label="Why 70%?">In 2021–2026, Questionable players at these positions played 77% of the time and scored 69% of what an unflagged player with the same average did. Switch it off when you know he plays.</Why></>}
  </Adj>);
}
/* High wind (Derek's rule, Dec 6 2026): QB, WR, TE and K in an open-air game with 15+ mph forecast wind at kickoff
   are counted at 85%. Which of this slate's games are cut, who, and a switch to turn it off. */
export function WindLine({ pool, re }) {
  const w = pool.wind; if (!w) return null;
  const inSlate = w.games.filter((g) => pool.players.some((p) => p.wx && (p.team === g.away || p.team === g.home)));
  if (!inSlate.length) return null;
  const list = (ps) => ps.slice(0, 6).map((p) => p.name).join(", ") + (ps.length > 6 ? ` and ${ps.length - 6} more` : "");
  const cut = pool.players.filter((p) => p.windCut).sort((a, b) => b.preWind - a.preWind), up = pool.players.filter((p) => p.wxBoost).sort((a, b) => b.preWind - a.preWind);
  const why = (g) => { const bits = []; if (g.mph != null) bits.push(`${g.mph.toFixed(1)} mph wind`); if (g.pct != null) bits.push(`${Math.round(g.pct)}% ${/snow/.test(g.kind) ? "snow" : "rain"}`); else if (/rain|snow/.test(g.kind)) bits.push(`heavy ${/snow/.test(g.kind) ? "snow" : "rain"}`); return `${g.away} at ${g.home}: ${bits.join(" and ")}, ${Math.round(100 * g.keep)}%`; };
  const wLabel = `Weather changes: quarterbacks, receivers, tight ends and kickers at ${Math.round(100 * w.keep)}% (${Math.round(100 * w.both)}% when windy and wet), running backs at ${Math.round(100 * w.rb)}%, defenses at ${Math.round(100 * (w.dst || 1))}%`;
  return (<Adj testid="dfs-wind-line" head={<><b>Bad weather:</b> {inSlate.map((g) => `${g.away}@${g.home}`).join(", ")}{U.wCut ? `, ${cut.length + up.length} players adjusted` : ", not applied"}</>}
    control={sw(U.wCut, (v) => { U.wCut = v; U.result = null; re(); }, "dfs-wcut", "Weather changes")}>
    <Typography variant="body2"><b>Bad weather: {inSlate.map(why).join("; ")}.</b> Kickoff forecast, open-air stadiums only. Wind is 15+ mph; rain or snow is a {w.wetPct}%+ chance or a moderate to heavy forecast.</Typography>
    <Typography variant="body2">The switch: {wLabel}.</Typography>
    <Est>{U.wCut ? `${cut.length ? `Cut: ${list(cut)}. ` : ""}${up.length ? `Up: ${list(up)}. ` : ""}` : ""}</Est><Why label="Why?">In 2023–2026 open-air games with 15+ mph wind or rain, quarterbacks scored about 8% and receivers about 10% under the app's projections, running backs about 3% under, and defenses about 7% over (mostly in 2023).</Why>
  </Adj>);
}
/* Sportsbook prop lines in the projection (his "Actually 1", Dec 7 2026). Off by default; on, each player with this
   week's prop lines is counted half the app's own number and half the market's (artifact/dfs.js propBlend). Only the
   app's own projection changes: a number from your file is used as it is. */
export function PropsLine({ pool, re, ready }) {
  const used = pool.players.filter((p) => p.propsUsed && p.src === "app" && p.appOwn != null), w = Math.round(100 * DFS.PROPS.w);
  const up = used.filter((p) => p.app - p.appOwn >= 1).sort((a, b) => (b.app - b.appOwn) - (a.app - a.appOwn)), dn = used.filter((p) => p.appOwn - p.app >= 1).sort((a, b) => (a.app - a.appOwn) - (b.app - b.appOwn));
  const list = (ps) => ps.slice(0, 5).map((p) => `${p.name} ${p.appOwn >= p.app ? "" : "+"}${(p.app - p.appOwn).toFixed(1)}`).join(", ") + (ps.length > 5 ? ` and ${ps.length - 5} more` : "");
  return (<Adj testid="dfs-props-line" head={<><b>Prop lines:</b> {!U.propsOn ? "not used" : !ready ? "loading…" : `${used.length} player${used.length === 1 ? "" : "s"} moved toward the sportsbooks`}</>}
    control={sw(!!U.propsOn, (v) => { U.propsOn = v; U.result = null; re(); }, "dfs-props-switch", "Prop lines in projections")}>
    <Typography variant="body2">The switch: prop lines in projections, {w}% sportsbook props and {100 - w}% the app's own (on by default).</Typography>
    {U.propsOn ? <><Est>{!ready ? "Loading this week's prop lines…" : used.length ? `${used.length} players changed. ${up.length ? `Up: ${list(up)}. ` : ""}${dn.length ? `Down: ${list(dn)}. ` : ""}` : "No prop lines for this slate's players this week, so nothing changed. "}</Est><Why label="How this works">Uses FanDuel and DraftKings yards, catches and passing TD lines with the margin taken out, plus anytime TD prices. In Weeks 12 and 13 this cut the big misses a little and helped builder lineups in 14 of 22 Showdowns.</Why></> : null}
  </Adj>);
}
/* Hidden value picks (his spec section 5, Dec 7 2026). Runs the simulated slates, finds the best lineup in each, and
   lists players in few of those best lineups who still have real upside, in four tiers he can change. */
const pct = (v, d = 0) => (v == null || !isFinite(v) ? "–" : `${(100 * v).toFixed(d)}%`);
export function HiddenStep({ pool, rl, model, re }) {
  const [busy, setBusy] = useState(null); const [err, setErr] = useState(null);
  const h = U.hv && U.hv.pool === pool ? U.hv.res : null;
  const run = async () => { setErr(null); setBusy(0); await tick();
    const t = U.hvTiers.map((x) => +x / 100), names = DFS.HIDDEN.tiers.map((x) => x[1]);
    if (t.some((x, i) => !(x > 0 && x < 1) || (i && x <= t[i - 1]))) { setBusy(null); setErr("Tiers need four rising numbers between 0 and 100."); return; }
    try { const res = await DFS.hiddenValue(pool, model, rl, { sims: U.hvSims, tiers: t.map((x, i) => [x, names[i]]), single: rl.single ? { oneRb: U.oneRb } : undefined }, (d, n) => { setBusy(d / n); return tick(); });
      if (res.error) setErr(res.error); else { U.hv = { pool, res }; } } catch (e) { setErr(String(e && e.message || e)); }
    setBusy(null); re(); };
  const tiers = h ? h.tiers : null, list = h ? h.hidden.filter((r) => U.hvTier === "all" || r.tier === U.hvTier) : [];
  const line = (r, i) => (<Box key={r.id} sx={{ borderTop: i ? 1 : 0, borderColor: "divider", py: 0.75 }} data-testid="dfs-hv-row">
    <Typography variant="body2"><b>{i + 1}. {r.name}</b> {r.pos} {r.team}, ${r.salary.toLocaleString()} · {r.tier}</Typography>
    <Est>In {pct(r.share, 1)} of the best simulated lineups. {pct(r.x[2])} chance of 4x value, {pct(r.x[3])} of 5x, {pct(r.x[4])} of 6x. 90th percentile {r.p90.toFixed(1)} points ({r.ceilK.toFixed(1)}x salary), median {r.median.toFixed(1)}.{r.own != null ? ` Ownership ${pct(r.own, 1)} in your file, leverage ${r.lev >= 0 ? "+" : ""}${(100 * r.lev).toFixed(1)} points.` : ""}{r.q ? " Questionable." : ""}</Est>
  </Box>);
  return (
    <Sec id="hidden" title="Hidden value picks" sub="Players in under 15% of the best simulated lineups who still have a real chance at a big game. A low share alone isn't value: players with no clear role or under a 5% chance of 4x value are left off.">
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <TextField select size="small" label="Simulations" value={U.hvSims} onChange={(e) => { U.hvSims = +e.target.value; re(); }} sx={{ minWidth: 140 }} slotProps={{ htmlInput: { "data-testid": "dfs-hv-sims" } }}>
          {[1000, 2500, 5000].map((n) => <MenuItem key={n} value={n}>{n.toLocaleString()}</MenuItem>)}</TextField>
        {U.hvTiers.map((v, i) => <TextField key={i} size="small" type="number" label={`${DFS.HIDDEN.tiers[i][1]} under %`} value={v} onChange={(e) => { U.hvTiers[i] = e.target.value; re(); }} sx={{ width: 150 }} />)}
        <Button variant="contained" onClick={run} disabled={busy !== null} data-testid="dfs-hv-run">{h ? "Run again" : "Find hidden value"}</Button>
      </Stack>
      {busy !== null && <LinearProgress variant="determinate" value={100 * busy} />}
      {err && <Alert severity="error" sx={{ borderRadius: 2 }}>{err}</Alert>}
      {h && <>
        <Est>{h.solved.toLocaleString()} simulated slates. The biggest change in any player's share between the first half of them and all of them was {(100 * h.drift).toFixed(1)} points{h.drift > 0.03 ? ", so more simulations would steady the list" : ""}. {h.left} more low-share players were left off for a small role or little upside.</Est>
        <ToggleButtonGroup size="small" exclusive value={U.hvTier} onChange={(e, v) => { if (v) { U.hvTier = v; re(); } }} sx={{ flexWrap: "wrap" }}>
          <ToggleButton value="all">All ({h.hidden.length})</ToggleButton>
          {tiers.map((t) => <ToggleButton key={t[1]} value={t[1]}>{t[1]} ({h.hidden.filter((r) => r.tier === t[1]).length})</ToggleButton>)}
        </ToggleButtonGroup>
        <Box data-testid="dfs-hv-list">{list.length ? list.slice(0, 25).map(line) : <Est>No player in this tier.</Est>}</Box>
        <Why label="How the score works">Ranked by a Hidden Value Score: mostly the 90th-percentile score per $1,000, plus a little for the share of best lineups. On 23 past Showdowns, the top 3 by this score scored {DFS.HIDDEN.test.top} points per $1,000 of salary against {DFS.HIDDEN.test.base} for all the low-share players with upside, but {DFS.HIDDEN.test.zero} of them scored nothing. These are long shots. Ownership isn't in the score, because there are no past ownership files to test it on.{h.withOwnership ? " Leverage is the share of best lineups minus your file's ownership." : " Load a file with ownership to see leverage."}</Why>
        <FormControlLabel control={<Switch checked={U.hvAll} onChange={(e) => { U.hvAll = e.target.checked; re(); }} />} label="Show every player's simulation numbers" />
        {U.hvAll && <Box sx={{ overflowX: "auto" }} data-testid="dfs-hv-table"><table style={{ borderCollapse: "collapse", fontSize: 12, whiteSpace: "nowrap" }}>
          <thead><tr>{["Player", "Salary", "Best lineups", "Own", "Leverage", "Average", "Median", "90th", "2x", "3x", "4x", "5x", "6x"].map((x) => <th key={x} style={{ textAlign: "left", padding: "2px 6px" }}>{x}</th>)}</tr></thead>
          <tbody>{h.rows.map((r) => <tr key={r.id}><td style={{ padding: "2px 6px" }}>{r.name} {r.pos}</td><td style={{ padding: "2px 6px" }}>${r.salary.toLocaleString()}</td><td style={{ padding: "2px 6px" }}>{pct(r.share, 1)}</td><td style={{ padding: "2px 6px" }}>{pct(r.own, 1)}</td>
            <td style={{ padding: "2px 6px" }}>{r.lev == null ? "–" : `${r.lev >= 0 ? "+" : ""}${(100 * r.lev).toFixed(1)}`}</td><td style={{ padding: "2px 6px" }}>{r.avg.toFixed(1)}</td><td style={{ padding: "2px 6px" }}>{r.median.toFixed(1)}</td><td style={{ padding: "2px 6px" }}>{r.p90.toFixed(1)}</td>
            {r.x.map((v, j) => <td key={j} style={{ padding: "2px 6px" }}>{pct(v)}</td>)}</tr>)}</tbody></table></Box>}
      </>}
    </Sec>);
}
function RulesBox({ rl, slate, re }) {
  const [open, setOpen] = useState(slate.key === "fd:single");
  const setOver = (o) => { U.over[slate.key] = { ...(U.over[slate.key] || {}), ...o }; U.result = null; re(); };
  const flexN = rl.slots.length - 1, capMult = rl.slots[0][3];
  return (
    <Box>
      <Button onClick={() => setOpen(!open)} sx={{ minHeight: 44, ml: -1 }} aria-expanded={open}>{open ? "Hide" : "Show"} the rules this uses and where each was checked</Button>
      {open && <Box sx={{ display: "grid", gap: 0.5 }} data-testid="dfs-rules">
        <Typography variant="body2">Spots: {rl.slots.map((s) => s[0] + (s[2] ? ` (${s[2]}x points${s[3] && s[3] !== 1 ? `, ${s[3]}x salary` : ""})` : "")).join(", ")}.
          {rl.maxPerTeam ? ` At most ${rl.maxPerTeam} players from one team.` : ""}{rl.minGames ? ` Players from at least ${rl.minGames} games.` : ""}{rl.bothTeams ? " At least one player from each team." : ""}</Typography>
        {rl.checked.map((c, i) => <Est key={i}>• {c}</Est>)}
        {slate.key === "fd:single" && <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", mt: 1 }}>
          <TextField select label="Spots besides the MVP" value={flexN} onChange={(e) => setOver({ slots: [rl.slots[0]].concat(Array.from({ length: +e.target.value }, () => ["AnyFLEX", rl.slots[1][1]])) })} sx={{ minWidth: 190 }}>{[4, 5].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}</TextField>
          <TextField select label="MVP salary" value={capMult} onChange={(e) => setOver({ slots: [[rl.slots[0][0], rl.slots[0][1], rl.slots[0][2], +e.target.value]].concat(rl.slots.slice(1)) })} sx={{ minWidth: 190 }}><MenuItem value={1.5}>1.5x (2025 on)</MenuItem><MenuItem value={1}>Same as listed</MenuItem></TextField>
        </Stack>}
      </Box>}
    </Box>
  );
}

// "Build around": the players you pick go in every lineup (the same locks as the Lock buttons under Players and
// projections, kept in step 3 where you build), and the ones you leave out go in none. The builder fills the rest.
const lockOf = (v) => v === "lock" || v === "cpt";
export function aroundNames(pool) { const by = {}; pool.players.forEach((p) => { by[p.id] = p; });
  return Object.keys(U.marks).filter((id) => lockOf(U.marks[id]) && by[id]).map((id) => by[id].name + (U.marks[id] === "cpt" ? " (captain)" : "")); }
export function aroundRoom(pool, rl) { const by = {}; pool.players.forEach((p) => { by[p.id] = p; });
  const ids = Object.keys(U.marks).filter((id) => lockOf(U.marks[id]) && by[id]), mult = (rl.slots[0] && rl.slots[0][3]) || 1;
  const used = ids.reduce((t, id) => t + (U.marks[id] === "cpt" && rl.single ? (by[id].cptSalary || Math.round(by[id].salary * mult)) : by[id].salary), 0), open = rl.slots.length - ids.length;
  return { n: ids.length, used, left: rl.cap - used, open, each: open > 0 ? (rl.cap - used) / open : 0 }; }
/* Build styles (the owner's choice, Dec 4 2026): named starting points with three switches each, the same style for
   every lineup or one per lineup. DFS.styleSpecs turns them into the builder's per-lineup goals. */
const STYLE_ABOUT = { safe: "Built on average projections to beat the cash line more often.", upside: "Built for ceiling, with a different captain in each lineup.", allin: "Built for ceiling, a different captain in each lineup, and a receiver or tight end captain stacked with his quarterback." };
const STYLE_ABOUT_CLASSIC = { safe: "Built on average projections to beat the cash line more often.", upside: "Built for ceiling, with a different quarterback in each lineup.", allin: "Built for ceiling, a different quarterback in each lineup, each with 2 of his pass catchers." };
export function styleList() { return U.styleList && U.styleList.length === U.n ? U.styleList : DFS.styleMix(U.n); }
/* Over 20 lineups a box per lineup is too many: how many of each style instead (Dec 21 2026). All in takes the rest. */
function StyleCounts({ list, re }) {
  const n = list.length, cnt = (id) => list.filter((x) => x === id).length;
  const set = (safe, up) => { safe = Math.max(0, Math.min(n, Math.round(+safe || 0))); up = Math.max(0, Math.min(n - safe, Math.round(+up || 0)));
    U.styleList = Array.from({ length: n }, (_, i) => (i < safe ? "safe" : i < safe + up ? "upside" : "allin")); U.result = null; re(); };
  return (<Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "center" }} data-testid="dfs-style-counts">
    <TextField type="number" label="Safe" value={cnt("safe")} onChange={(e) => set(e.target.value, cnt("upside"))} sx={{ width: 110 }} slotProps={{ htmlInput: { min: 0, max: n, "data-testid": "dfs-style-n-safe" } }} />
    <TextField type="number" label="Upside" value={cnt("upside")} onChange={(e) => set(cnt("safe"), e.target.value)} sx={{ width: 110 }} slotProps={{ htmlInput: { min: 0, max: n, "data-testid": "dfs-style-n-upside" } }} />
    <Typography variant="body2" data-testid="dfs-style-n-allin">All in: {cnt("allin")} (the rest of the {n})</Typography></Stack>);
}
export function StyleBox({ rl, pool, re }) {
  const single = !!rl.single, about = single ? STYLE_ABOUT : STYLE_ABOUT_CLASSIC, list = U.styleSet === "mix" ? styleList() : Array.from({ length: U.n }, () => U.style);
  const used = DFS.STYLE_IDS.filter((id) => list.includes(id)), cpt = rl.slots[0][0] === "MVP" ? "MVP" : "captain";
  const SW = [["ceiling", "Build for ceiling, not average", "Ranks players by their best realistic game (the 85th percentile of what similar players scored), not their average."],
    ["spread", single ? `A different ${cpt} in each lineup` : "A different quarterback in each lineup", single ? `No two lineups in the set share a ${cpt}, so cheaper receivers and tight ends get a turn. Kickers and defenses are not used as ${cpt}.` : "No two lineups in the set are built around the same quarterback."],
    ["cstack", single ? `${cpt[0].toUpperCase() + cpt.slice(1)} receiver stacked with his quarterback` : "Quarterback with 2 of his pass catchers", single ? `The ${cpt} is a wide receiver or tight end, and his own quarterback is in the lineup.` : "Each lineup has its quarterback and 2 of his own wide receivers or tight ends."]];
  const on = (id, k) => { const a = (U.styleAdj[id] || {})[k]; return a === undefined || a === null ? DFS.STYLES[id][k] : a; };
  const flip = (id, k, v) => { U.styleAdj = { ...U.styleAdj, [id]: { ...(U.styleAdj[id] || {}), [k]: v } }; U.result = null; re(); };
  return (<Box sx={{ display: "grid", gap: 1.25 }} data-testid="dfs-style-box">
    <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap" }}>
      <TextField select label="Styles" value={U.styleSet} onChange={(e) => { U.styleSet = e.target.value; U.result = null; re(); }} sx={{ minWidth: 240 }} slotProps={{ htmlInput: { "data-testid": "dfs-style-set" } }}>
        <MenuItem value="same">Same style for every lineup</MenuItem><MenuItem value="mix">A style for each lineup</MenuItem></TextField>
      {U.styleSet === "same" && <TextField select label="Style" value={U.style} onChange={(e) => { U.style = e.target.value; U.result = null; re(); }} sx={{ minWidth: 180 }} slotProps={{ htmlInput: { "data-testid": "dfs-style" } }}>
        {DFS.STYLE_IDS.map((id) => <MenuItem key={id} value={id}>{DFS.STYLES[id].label}</MenuItem>)}</TextField>}
    </Stack>
    {U.styleSet === "mix" && list.length > 20 && <StyleCounts list={list} re={re} />}
    {U.styleSet === "mix" && list.length <= 20 && <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }} data-testid="dfs-style-list">
      {list.map((id, i) => <TextField key={i} select size="small" label={`Lineup ${i + 1}`} value={id} onChange={(e) => { const a = list.slice(); a[i] = e.target.value; U.styleList = a; U.result = null; re(); }} sx={{ width: 120 }}>
        {DFS.STYLE_IDS.map((x) => <MenuItem key={x} value={x}>{DFS.STYLES[x].label}</MenuItem>)}</TextField>)}</Stack>}
    {used.map((id, ui) => { const changed = DFS.styleSpecs(id, 1, U.styleAdj).specs[0].changed;
      return (<Box key={id} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25 }} data-testid={`dfs-style-${id}`}>
        <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}><Typography sx={{ fontWeight: 700 }}>{DFS.STYLES[id].label}{changed ? " (adjusted)" : ""}</Typography>
          {changed && <Button size="small" onClick={() => { const a = { ...U.styleAdj }; delete a[id]; U.styleAdj = a; U.result = null; re(); }}>Back to the style's settings</Button>}</Stack>
        <Typography variant="body2" color="text.secondary">{about[id]}</Typography>
        {SW.map(([k, label, help]) => <Box key={k}><FormControlLabel control={<Switch checked={!!on(id, k)} onChange={(e) => flip(id, k, e.target.checked)} slotProps={{ input: { "data-testid": `dfs-sw-${id}-${k}` } }} />} label={label} />{ui === 0 && <Est>{help}</Est>}</Box>)}
      </Box>); })}
    {(() => { const nSp = DFS.styleSpecs(list, list.length, U.styleAdj).specs.filter((x) => x.spread).length, lim = DFS.spreadLimit(nSp, single);
      return lim > 1 ? <Est data-testid="dfs-spread-limit">{nSp} lineups are set to a different {single ? cpt : "quarterback"} each, more than the {single ? DFS.SPREAD_POOL.single : DFS.SPREAD_POOL.classic} or so worth building around, so each {single ? cpt : "quarterback"} can lead up to {lim} of them.</Est> : null; })()}
    <Est>{pool && pool.hasOwnership ? "Ownership from your file is used the same way in every style." : "No style uses how often players are picked: the app has no ownership data unless you upload a projections file with an ownership column."} Safe aims at the cash line; with ceiling switched off, Upside and All in aim at first place on the average projections.</Est>
  </Box>);
}

export function OwnLimit({ pool, re }) {
  const info = pool.hasOwnership ? DFS.ownLimitInfo(pool) : null, lim = DFS.OWN_LIMIT;
  return (<Box data-testid="dfs-ownlimit">
    <FormControlLabel control={<Switch checked={!!U.ownLim && !!info} disabled={!info} onChange={(e) => { U.ownLim = e.target.checked; U.result = null; re(); }} slotProps={{ input: { "data-testid": "dfs-ownlimit-switch" } }} />} label={`Limit popular players: at most ${lim.maxHigh} over ${Math.round(lim.highAt * 100)}% owned, total ownership under the field's (off by default)`} />
    <Why label="About this">{info ? `Uses the ownership column in your projection file (${info.players} players have one). The field's usual total is about ${Math.round(info.fieldTotal * 100)}%, worked out from that column; players with no ownership in the file count as 0. If no lineup inside the limit fits your locks, the builder says so and builds without it for that lineup. On today's Flea Flicker main slate (one slate, with real % drafted standing in for a projection file) it lowered the lineups' average score and raised their best possible score: a choice, not a default.` : "Needs a projection file with an ownership column (upload it on the Players page). With none, this switch stays off and lineups are built as before: the app has no pregame ownership of its own."}</Why>
  </Box>);
}

export function OwnField({ pool, rl, re }) {
  const n = pool.hasOwnership ? pool.players.filter((p) => p.own != null).length : 0;
  return (<Box data-testid="dfs-ownfield">
    <FormControlLabel control={<Switch checked={!!U.ownField && n > 0} disabled={!n} onChange={(e) => { U.ownField = e.target.checked; U.result = null; re(); }} slotProps={{ input: { "data-testid": "dfs-ownfield-switch" } }} />} label="Rival lineups from my ownership file (off by default)" />
    <Why label="About this">{n ? `Your lineups are scored against ${rl.single ? 400 : 150} simulated rival lineups built so each player shows up about as often as your file's ownership says (${n} players have one), in place of rivals built from the app's projections. ${rl.single ? "In Showdown it also estimates how many other entries likely have the same lineup. " : ""}Tested on one slate only (today's Flea Flicker main): it matched the ownership within about 2 points but changed the lineups very little.` : "Needs a projection file with an ownership column (upload it on the Players page). With none, rivals are built from the app's projections as before."}</Why>
  </Box>);
}

export function Leverage({ L }) {
  const lev = DFS.leverageOf(L).slice(0, 6);
  if (!lev.length) return null;
  return (<Box data-testid="dfs-leverage"><Typography variant="body2" sx={{ fontWeight: 700 }}>Leverage (your lineups vs your file's ownership)</Typography>
    {lev.map((x) => <Typography key={x.id} variant="body2">{x.name} ({x.pos}, {x.team}): in {x.lineups} of {L.length} ({Math.round(x.share * 100)}%), owned {Math.round(x.own * 100)}%, so {x.lev >= 0 ? `${Math.round(x.lev * 100)} points heavier` : `${Math.round(-x.lev * 100)} points lighter`} than the field.</Typography>)}
  </Box>);
}

export function TopGames({ pool, re }) {
  const tot = {}; pool.players.forEach((p) => { if (p.game && p.gameTotal != null) tot[p.game] = p.gameTotal; });
  const n = Object.keys(tot).length, top = DFS.topTotalGames(pool, 3);
  if (n <= 3) return null;
  return (<Box data-testid="dfs-top3">
    <FormControlLabel control={<Switch checked={!!U.top3} onChange={(e) => { U.top3 = e.target.checked; U.result = null; re(); }} slotProps={{ input: { "data-testid": "dfs-top3-switch" } }} />} label="Stack only from the 3 highest-total games (off by default)" />
    <Est>{top.map((g) => `${g} (total ${tot[g]})`).join(", ")}..</Est><Why label="About this"> Quarterback stacks in aggressive, highest-ceiling and All in lineups come only from these games; with no stack rule set, each such lineup gets a quarterback and at least 1 of his pass catchers. On 101 past weeks of Sunday-afternoon games (2021–2026) the week's best quarterback + 2 pass catchers came from one of the 3 highest totals 48% of the time, while those games held 26% of the stacks. Forced on our 3 graded Week 12 slates (one week), it did no better than the builder's own choice. A choice, not a default.</Why>
  </Box>);
}

const POOL_MIN = (rl) => { const need = {}; rl.slots.forEach((sl) => { if (sl[1].length === 1) need[sl[1][0]] = (need[sl[1][0]] || 0) + 1; }); return need; };
export function PlayerPool({ pool, rl, re }) {
  const opts = useMemo(() => pool.players.filter((p) => p.proj !== null || U.marks[p.id]).slice().sort((a, b) => (b.proj || 0) - (a.proj || 0)), [pool]);
  const label = (p) => `${p.name} · ${p.pos} ${p.team} · ${money(p.salary)}${p.proj !== null ? ` · proj ${f1(p.proj)}` : ""}`;
  const val = opts.filter((p) => U.marks[p.id] === "pool");
  const set = (list) => { const want = new Set(list.map((p) => p.id)); Object.keys(U.marks).forEach((id) => { if (U.marks[id] === "pool" && !want.has(id)) delete U.marks[id]; }); list.forEach((p) => { if (!U.marks[p.id] || U.marks[p.id] === "x") U.marks[p.id] = "pool"; }); U.result = null; re(); };
  const inPool = pool.players.filter((p) => U.marks[p.id] === "pool" || lockOf(U.marks[p.id])), by = {}; inPool.forEach((p) => { by[p.pos] = (by[p.pos] || 0) + 1; });
  const need = rl.single ? {} : POOL_MIN(rl), short = Object.keys(need).filter((k) => (by[k] || 0) < need[k]);
  return (<Box sx={{ display: "grid", gap: 1 }} data-testid="dfs-player-pool">
    <Typography variant="subtitle2">My player pool</Typography>
    <Autocomplete multiple options={opts} value={val} onChange={(e, v) => set(v)} getOptionLabel={label} isOptionEqualToValue={(a, b) => a.id === b.id}
      filterSelectedOptions renderInput={(params) => <TextField {...params} label="Only use these players" placeholder={val.length ? "Add another" : "Type a player or team"} slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps?.htmlInput, ...params.inputProps, "data-testid": "dfs-pool-in" } }} />}
      renderValue={(v, getItemProps) => v.map((p, i) => { const { key, ...rest } = getItemProps({ index: i }); return <Chip key={key} {...rest} label={`${p.name} ${p.pos}`} />; })} />
    {val.length ? <Est>{`Every lineup is built only from these ${inPool.length} players${inPool.length > val.length ? " (with the ones you locked)" : ""}: ${Object.keys(by).sort().map((k) => `${by[k]} ${k}`).join(", ")}. A pool like 3 QB, 4 RB, 6 WR, 2 TE and 2 defenses leaves room for different lineups.`}{short.length ? ` Too few to fill a lineup: ${short.map((k) => `${k} needs ${need[k]}`).join(", ")}${rl.slots.some((sl) => sl[1].length > 1 && sl[1].length < 4) ? ", plus one more running back, receiver or tight end for the flex" : ""}.` : ""}</Est>
      : <Est>Leave empty to let the builder use every player. Put players here and nobody else is used.</Est>}
  </Box>);
}

export function BuildAround({ pool, rl, re }) {
  const opts = useMemo(() => pool.players.filter((p) => p.proj !== null || U.marks[p.id]).slice().sort((a, b) => (b.proj || 0) - (a.proj || 0)), [pool]);
  const label = (p) => `${p.name} · ${p.pos} ${p.team} · ${money(p.salary)}${p.proj !== null ? ` · proj ${f1(p.proj)}` : ""}${p.out ? ` · ${p.status}` : ""}`;
  const pick = (kind) => opts.filter((p) => (kind === "x" ? U.marks[p.id] === "x" : lockOf(U.marks[p.id])));
  const setKind = (kind, list) => { const want = new Set(list.map((p) => p.id));
    Object.keys(U.marks).forEach((id) => { const m = U.marks[id]; if ((kind === "x" ? m === "x" : lockOf(m)) && !want.has(id)) delete U.marks[id]; });
    list.forEach((p) => { if (kind === "x" ? U.marks[p.id] !== "x" : !lockOf(U.marks[p.id])) U.marks[p.id] = kind === "x" ? "x" : "lock"; });
    U.result = null; re(); };
  const room = aroundRoom(pool, rl), outIds = new Set(pick("x").map((p) => p.id)), inIds = new Set(pick("lock").map((p) => p.id));
  return (
    <Box sx={{ display: "grid", gap: 1 }} data-testid="dfs-around">
      <Typography variant="subtitle2">Build around players you pick</Typography>
      <Autocomplete multiple options={opts.filter((p) => !outIds.has(p.id))} value={pick("lock")} onChange={(e, v) => setKind("lock", v)} getOptionLabel={label} isOptionEqualToValue={(a, b) => a.id === b.id}
        filterSelectedOptions renderInput={(params) => <TextField {...params} label="In every lineup" placeholder={inIds.size ? "Add another" : "Type a player or team"} slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps?.htmlInput, ...params.inputProps, "data-testid": "dfs-around-in" } }} />}
        renderValue={(v, getItemProps) => v.map((p, i) => { const { key, ...rest } = getItemProps({ index: i }); return <Chip key={key} {...rest} color="primary" label={`${p.name}${U.marks[p.id] === "cpt" ? ` (${rl.slots[0][0]})` : ""} ${money(U.marks[p.id] === "cpt" ? (p.cptSalary || Math.round(p.salary * ((rl.slots[0] && rl.slots[0][3]) || 1))) : p.salary)}`} />; })} />
      <Autocomplete multiple options={opts.filter((p) => !inIds.has(p.id))} value={pick("x")} onChange={(e, v) => setKind("x", v)} getOptionLabel={label} isOptionEqualToValue={(a, b) => a.id === b.id}
        filterSelectedOptions renderInput={(params) => <TextField {...params} label="Leave out" placeholder="Type a player or team" slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps?.htmlInput, ...params.inputProps, "data-testid": "dfs-around-out" } }} />}
        renderValue={(v, getItemProps) => v.map((p, i) => { const { key, ...rest } = getItemProps({ index: i }); return <Chip key={key} {...rest} label={p.name} />; })} />
      {room.n > 0 ? (room.n >= rl.slots.length ? <Alert severity={room.left < 0 ? "error" : "info"} sx={{ borderRadius: 2 }}>You picked a full lineup{room.left < 0 ? `, ${money(-room.left)} over the cap` : ""}. Every lineup would be the same, so the builder can make only one.</Alert>
        : room.left < 0 ? <Alert severity="error" sx={{ borderRadius: 2 }}>These players cost {money(room.used)}, {money(-room.left)} over the {money(rl.cap)} cap. Take one out.</Alert>
        : <Est>In every lineup: {room.n} player{room.n > 1 ? "s" : ""} for {money(room.used)}. The builder fills the other {room.open} spot{room.open > 1 ? "s" : ""} with {money(room.left)} (about {money(room.each)} each){U.mode === "auto" ? ", still picking the setup that suits your contest" : ""}.{rl.single ? ` To make one of them ${rl.slots[0][0]}, use the ${rl.slots[0][0]} button on the Players page.` : ""}</Est>)
        : <Est>Pick the players you want in every lineup and the builder fills the rest within the salary cap. Leave both empty to let it choose everyone.</Est>}
    </Box>);
}

/* Every player on the slate (Players page). Sort by what matters for the decision; tap a player for his full range,
   usage and flags. A table on wide screens, rows on a phone; Lock, Pool and Out on both. */
const SORTS_P = [["proj", "Projection"], ["ceil", "Ceiling"], ["value", "Points per $1K"], ["salary", "Salary"], ["own", "Ownership (your file)"]];
const sortKey = { proj: (p) => p.proj, ceil: (p) => p.ceil, value: (p) => (p.proj == null ? null : p.proj / p.salary * 1000), salary: (p) => p.salary, own: (p) => p.own };
function PoolStep({ pool, rl, re }) {
  const [q, setQ] = useState(""); const [pos, setPos] = useState("ALL"); const [n, setN] = useState(40); const [openIds, setOpenIds] = useState({});
  const wide = useMediaQuery((t) => t.breakpoints.up("md"));
  const onProj = (text, name) => { const f = DFS.readProjectionFile(text, (U.slate && U.slate.site) || "dk"); if (!f.rows.length) { toast(f.problems[0] || "No projections found in that file."); return; } U.upl = { ...f, name, at: new Date().toISOString() }; U.src = f.columns.proj ? "upload" : "app"; U.result = null; bump(); re(); };
  const sort = U.psort === "own" && !pool.hasOwnership ? "proj" : SORTS_P.some((x) => x[0] === U.psort) ? U.psort : "proj", key = sortKey[sort];
  const rows = pool.players.filter((p) => (pos === "ALL" || p.pos === pos || (pos === "VALUE" && p.value) || (pos === "NONE" && p.proj === null) || (pos === "MARKED" && U.marks[p.id])) && (!q || p.name.toLowerCase().includes(q.toLowerCase()) || p.team.toLowerCase() === q.toLowerCase()))
    .sort((a, b) => (sort === "proj" ? (U.marks[b.id] ? 1 : 0) - (U.marks[a.id] ? 1 : 0) : 0) || ((key(b) == null ? -1e9 : key(b)) - (key(a) == null ? -1e9 : key(a))));
  const mark = (id, v) => { markPlayer(id, v); re(); };
  const locked = Object.values(U.marks).filter((v) => v === "lock" || v === "cpt").length, excl = Object.values(U.marks).filter((v) => v === "x").length;
  const st = pool.stats, toggle = (id) => setOpenIds({ ...openIds, [id]: !openIds[id] });
  const marks = (p) => (<Stack direction="row" sx={{ gap: 0.5, justifyContent: "flex-end" }}>
    {rl.single && <ToggleButton size="small" value="cpt" selected={U.marks[p.id] === "cpt"} onChange={() => mark(p.id, "cpt")} sx={{ minHeight: 40, px: 1 }} aria-label={`Lock ${p.name} as ${rl.slots[0][0]}`}>{rl.slots[0][0]}</ToggleButton>}
    <ToggleButton size="small" value="lock" selected={U.marks[p.id] === "lock"} onChange={() => mark(p.id, "lock")} sx={{ minHeight: 40, px: 1 }} aria-label={`Lock ${p.name} into every lineup`}>Lock</ToggleButton>
    <ToggleButton size="small" value="pool" selected={U.marks[p.id] === "pool"} onChange={() => mark(p.id, "pool")} sx={{ minHeight: 40, px: 1 }} aria-label={`Put ${p.name} in your player pool`}>Pool</ToggleButton>
    <ToggleButton size="small" value="x" selected={U.marks[p.id] === "x"} onChange={() => mark(p.id, "x")} sx={{ minHeight: 40, px: 1 }} aria-label={`Exclude ${p.name}`}>Out</ToggleButton>
  </Stack>);
  const detail = (p) => (<Collapse in={!!openIds[p.id]}><Box sx={{ pt: 0.25 }}>
    <Typography variant="body2" color="text.secondary">{p.proj === null ? `No projection: ${p.why || "unknown"}` : `Proj ${f1(p.proj)} (${p.src})${U.src === "app" && p.up != null ? ` · your file ${f1(p.up)}` : ""}${U.src === "upload" && p.app != null ? ` · app ${f1(p.app)}` : ""} · floor ${f1(p.floor)} · ceiling ${f1(p.ceil)}${p.own != null ? ` · own ${pc(p.own)}` : ""}`}
                  {(() => { const t = p.proj === null ? null : DFS.pctiles(p); return t ? ` · median ${f1(t.p50)} · middle half ${f1(t.p25)} to ${f1(t.p75)} · 90th ${f1(t.p90)} · 95th ${f1(t.p95)}${p.fcSrc === "your file" ? " (app's ranges at your projection)" : ""}` : ""; })()}
                  {p.usage && (p.usage.proj_tgt != null || p.usage.proj_car != null) ? ` · ${p.pos === "QB" ? `${f1(p.usage.proj_att)} pass att` : `${f1(p.usage.proj_car)} car, ${f1(p.usage.proj_tgt)} tgt`}${p.usage.snap != null ? `, ${pc(p.usage.snap)} snaps` : ""}` : ""}</Typography>
  </Box></Collapse>);
  const flagChips = (p) => (<Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap", mt: 0.25 }}>
                  {p.value && <Chip size="small" color="success" label="Value" />}{p.status && <Chip size="small" color={p.out ? "error" : "warning"} label={p.status} />}{p.outBy === "report" && <Chip size="small" color="error" label={p.inj} />}{p.flags.slice(0, 3).map((f) => <Chip key={f} size="small" variant="outlined" label={f} />)}
                </Stack>);
  const nameBtn = (p) => (<ButtonBase onClick={() => toggle(p.id)} aria-expanded={!!openIds[p.id]} sx={{ justifyContent: "flex-start", textAlign: "left", borderRadius: 1, maxWidth: "100%" }}>
    <Typography sx={{ fontWeight: 700 }} noWrap>{p.name}{p.value ? " ★" : ""}</Typography></ButtonBase>);
  const H = ({ k, children, right = true }) => (<th scope="col" style={{ textAlign: right ? "right" : "left" }} aria-sort={sort === k ? "descending" : undefined}>
    {k ? <ButtonBase onClick={() => { U.psort = k; re(); }} sx={{ font: "inherit", color: sort === k ? "text.primary" : "inherit", fontWeight: sort === k ? 700 : "inherit", borderRadius: 1, px: 0.5, minHeight: 32 }}>{children}{sort === k ? " ↓" : ""}</ButtonBase> : children}</th>);
  return (
    <Sec id="pool" title="All players" sub={`${st.matched} of ${pool.players.length} players have a projection${st.ambiguous ? `; ${st.ambiguous} left out because two players share a name` : ""}. ${locked} locked, ${excl} excluded. Tap a name for his full range.`}>
      <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
        <ToggleButtonGroup exclusive size="small" value={U.src} onChange={(e, v) => { if (v && (v === "app" || (U.upl && U.upl.columns.proj))) { U.src = v; U.result = null; bump(); re(); } }} aria-label="Projection source">
          <ToggleButton value="app" sx={{ minHeight: 44, px: 2 }}>App projections</ToggleButton><ToggleButton value="upload" disabled={!U.upl || !U.upl.columns.proj} sx={{ minHeight: 44, px: 2 }}>My file</ToggleButton>
        </ToggleButtonGroup>
        <FileButton label={U.upl ? "Replace projections file" : "Upload projections file"} onText={onProj} testid="dfs-upload-proj" />
      </Stack>
      {U.upl && <Est>Your file "{U.upl.name}": {U.upl.rows.length} rows, columns used: {Object.values(U.upl.columns).join(", ")}. {st.uploadUnmatched ? `${st.uploadUnmatched} rows matched no player in this slate. ` : ""}{U.src === "app" && U.upl.columns.proj ? "Shown beside the app's numbers for comparison." : ""}{U.upl.kind === "standings" ? " This is a finished contest's standings file: only how often each player was really picked is read, never anyone's score or name. It fits reviewing that slate; before a slate locks nobody knows real ownership." : ""}</Est>}
      <Why label="What these numbers mean">Floor and ceiling are the 15th and 85th percentile of what past players projected in the same range scored. Each player also shows his median, his middle half (25th to 75th) and his 90th and 95th. In Weeks 12 and 13, of {DFS.PCT_CHECK.n} players, {pc(DFS.PCT_CHECK.under.p25)} scored under their 25th, {pc(DFS.PCT_CHECK.under.p50)} under their median, {pc(DFS.PCT_CHECK.under.p75)} under their 75th, {pc(DFS.PCT_CHECK.under.p90)} under their 90th and {pc(DFS.PCT_CHECK.under.p95)} under their 95th. Ownership: {pool.hasOwnership ? "from your file" : "unavailable (no free reliable source; upload a file with an ownership column to use it)"}. Routes run: unavailable during the season.</Why>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        <TextField label="Find a player or team" value={q} onChange={(e) => setQ(e.target.value)} size="small" sx={{ flex: 1, minWidth: 180 }} />
        <TextField select label="Show" size="small" value={pos} onChange={(e) => setPos(e.target.value)} sx={{ minWidth: 150 }}>{[["ALL", "Everyone"], ["QB", "QB"], ["RB", "RB"], ["WR", "WR"], ["TE", "TE"], ["DST", "Defenses"], ["K", "Kickers"], ["VALUE", "Value plays"], ["MARKED", "My locks and outs"], ["NONE", "No projection"]].map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
        {!wide && <TextField select label="Sort by" size="small" value={sort} onChange={(e) => { U.psort = e.target.value; re(); }} sx={{ minWidth: 160 }} slotProps={{ htmlInput: { "data-testid": "dfs-pool-sort" } }}>{SORTS_P.filter((x) => x[0] !== "own" || pool.hasOwnership).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>}
      </Stack>
      {wide ? <Box sx={{ overflowX: "auto" }}><Box component="table" data-testid="dfs-pool-list" aria-label="Players on this slate" sx={{ width: "100%", borderCollapse: "collapse", fontVariantNumeric: "tabular-nums",
          "& th": { color: "text.secondary", fontWeight: 600, fontSize: 13, textTransform: "uppercase", letterSpacing: "0.04em", py: 0.75, px: 0.75, borderBottom: 2, borderColor: "divider", whiteSpace: "nowrap", position: "sticky", top: 0, bgcolor: "background.paper", zIndex: 1 },
          "& td": { py: 0.5, px: 0.75, borderBottom: 1, borderColor: "divider", verticalAlign: "top", fontSize: 14 }, "& td.n": { textAlign: "right", whiteSpace: "nowrap" } }}>
        <thead><tr><H right={false}>Player</H><H k="salary">Salary</H><H k="proj">Proj</H><H>Floor</H><H k="ceil">Ceiling</H><H k="value">Pts/$1K</H>{pool.hasOwnership && <H k="own">Own</H>}<H right={false}><span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Lock, pool or out</span></H></tr></thead>
        <tbody>{rows.slice(0, n).map((p) => (<tr key={p.id} style={{ opacity: p.out ? 0.6 : 1 }}>
          <td style={{ minWidth: 220 }}>{nameBtn(p)}<Typography variant="body2" color="text.secondary">{p.pos} · {p.team}{p.opp ? ` v ${p.opp}` : ""}</Typography>{flagChips(p)}{detail(p)}</td>
          <td className="n">{money(p.salary)}</td><td className="n"><b>{f1(p.proj)}</b></td><td className="n">{f1(p.floor)}</td><td className="n">{f1(p.ceil)}</td><td className="n">{p.proj == null ? "—" : f1(p.proj / p.salary * 1000)}</td>
          {pool.hasOwnership && <td className="n">{p.own != null ? pc(p.own) : "—"}</td>}<td>{marks(p)}</td></tr>))}</tbody>
      </Box></Box>
      : <Box sx={{ display: "grid", gap: 0.75 }} data-testid="dfs-pool-list">
        {rows.slice(0, n).map((p) => (
          <Box key={p.id} sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 1, alignItems: "start", py: 0.5, borderBottom: 1, borderColor: "divider", opacity: p.out ? 0.6 : 1 }}>
            <Box sx={{ minWidth: 0 }}>
              {nameBtn(p)}
              <Typography variant="body2" color="text.secondary">{p.pos} {p.team}{p.opp ? ` v ${p.opp}` : ""} · {money(p.salary)} · <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>{p.proj === null ? "no projection" : `${f1(sort === "ceil" ? p.ceil : sort === "value" ? p.proj / p.salary * 1000 : p.proj)}${sort === "ceil" ? " ceiling" : sort === "value" ? " per $1K" : " proj"}`}</Box>{p.proj !== null && sort !== "ceil" ? ` · ceiling ${f1(p.ceil)}` : p.proj !== null ? ` · proj ${f1(p.proj)}` : ""}</Typography>
              {flagChips(p)}{detail(p)}
            </Box>
            {marks(p)}
          </Box>))}
      </Box>}
      {rows.length > n && <Button onClick={() => setN(n + 60)} sx={{ minHeight: 44 }}>Show more ({rows.length - n} left)</Button>}
      {(locked > 0 || excl > 0 || Object.values(U.marks).some((v) => v === "pool")) && <Button onClick={() => { U.marks = {}; U.result = null; re(); }} sx={{ minHeight: 44 }}>Clear all locks, exclusions and your pool</Button>}
    </Sec>
  );
}

function ContestStep({ slate, contest, rl, list, fits, pick, re, mine }) {
  const set = (o) => { Object.assign(contest, o); U.result = null; re(); };
  const onEntries = (text) => { const ef = DFS.readEntriesFile(text); if (!ef.entries.length) { toast(ef.problems[0]); return; } U.entries = ef; const mineHere = ef.entries.filter((e) => !contest.siteId || e.contestId === String(contest.siteId));
    if (contest.siteId) set({ have: mineHere.length }); else if (new Set(ef.entries.map((e) => e.contestId)).size === 1) set({ siteId: ef.entries[0].contestId, name: contest.name || ef.entries[0].contestName, fee: contest.fee || ef.entries[0].fee || 0, have: ef.entries.length }); else re(); };
  const ef = U.entries, byContest = ef ? Object.entries(ef.entries.reduce((m, e) => { (m[e.contestId] = m[e.contestId] || { name: e.contestName, fee: e.fee, n: 0 }).n++; return m; }, {})) : [];
  const cost = (+contest.fee || 0) * U.n;
  return (
    <Sec id="contest" title="2. Contest" sub={contest.siteId ? null : "The type and field size steer how lineups are built. Pick a real DraftKings contest to use its prizes and entry limits."}>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "2fr 1fr" }, gap: 1.5 }} data-testid="dfs-contest-quick">
        <TextField select label="Contest type" value={contest.kind} onChange={(e) => set({ kind: e.target.value })} slotProps={{ htmlInput: { "data-testid": "dfs-kind" } }}>{KINDS.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
        <TextField label="Field size" type="number" value={contest.field} onChange={(e) => set({ field: Math.max(2, Math.round(+e.target.value)) })} slotProps={{ htmlInput: { min: 2, "data-testid": "dfs-field" } }} />
      </Box>
      <Typography variant="body2" data-testid="dfs-contest-summary">{contest.name ? <b>{contest.name}</b> : "No contest picked: a typical one is assumed."} {money(contest.fee)} entry{contest.maxPerUser ? ` · up to ${contest.maxPerUser} each` : ""}.</Typography>
      <Typography variant="body2" data-testid="dfs-cost">Cost of {U.n} new entr{U.n > 1 ? "ies" : "y"}: {money(cost)}{contest.source ? ` · contest details: ${contest.source}` : ""}</Typography>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        {list.length > 0 && <Button variant={U.cOpen === "find" ? "contained" : "outlined"} onClick={() => { U.cOpen = U.cOpen === "find" ? null : "find"; re(); }} aria-expanded={U.cOpen === "find"} sx={{ minHeight: 44 }} data-testid="dfs-contest-find">{U.cOpen === "find" ? "Hide contests" : `Find a DraftKings contest (${list.length})`}</Button>}
        <Button variant={U.cOpen === "edit" ? "contained" : "outlined"} onClick={() => { U.cOpen = U.cOpen === "edit" ? null : "edit"; re(); }} aria-expanded={U.cOpen === "edit"} sx={{ minHeight: 44 }} data-testid="dfs-contest-edit">{U.cOpen === "edit" ? "Hide details" : "Fee, entries and payouts"}</Button>
      </Stack>
      <Collapse in={U.cOpen === "find"} data-testid="dfs-contest-find-box"><Box sx={{ pt: 0.5 }}>{list.length > 0 && <ContestFinder list={list} contest={contest} fits={fits} pick={pick} re={re} />}</Box></Collapse>
      <Collapse in={U.cOpen === "edit"} data-testid="dfs-contest-edit-box"><Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.5, pt: 0.5 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "2fr 1fr 1fr" }, gap: 1.5 }}>
          <TextField label="Contest name" value={contest.name} onChange={(e) => set({ name: e.target.value })} sx={{ gridColumn: { xs: "1 / -1", sm: "auto" } }} />
          <TextField label="Entry fee ($)" type="number" value={contest.fee} onChange={(e) => set({ fee: Math.max(0, +e.target.value) })} slotProps={{ htmlInput: { min: 0, step: "any", "data-testid": "dfs-fee" } }} />
          <TextField label="Max entries per person" type="number" value={contest.maxPerUser == null ? "" : contest.maxPerUser} onChange={(e) => set({ maxPerUser: e.target.value === "" ? null : Math.max(1, Math.round(+e.target.value)) })} slotProps={{ htmlInput: { min: 1, "data-testid": "dfs-max" } }} />
        </Box>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
          <TextField label="Entries I already have in this contest" type="number" value={contest.have} onChange={(e) => set({ have: Math.max(0, Math.round(+e.target.value)) })} slotProps={{ htmlInput: { min: 0, "data-testid": "dfs-have" } }} helperText={mine ? `${mine} lineup${mine > 1 ? "s" : ""} saved in the app for it` : " "} />
        </Box>
        <TextField label="Payout table (optional; one line per place or range, e.g. 1: 100000 / 2-5: 20000)" multiline minRows={2} value={contest.tableText || ""} onChange={(e) => { const t = DFS.parsePayoutTable(e.target.value); set({ tableText: e.target.value, table: t.length ? t : null }); }}
          helperText={contest.table ? `${contest.table.length} prize rows read: paid places = top ${pc(DFS.paidShare(contest))} of the field` : `Assumed without a table: top ${pc(DFS.paidShare(contest))} of the field is paid (typical for this structure)`} />
        <FormControlLabel control={<Switch checked={!!contest.lateSwap} disabled={rl.single} onChange={(e) => set({ lateSwap: e.target.checked })} />} label={rl.single ? "Late swap: none (single game locks at kickoff)" : `Late swap allowed in this contest${slate.site === "fd" ? " (FanDuel decides per contest: check the contest page)" : ""}`} />
        <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
          <FileButton label={ef ? "Replace entries file" : "Upload my entries file"} onText={onEntries} testid="dfs-upload-entries" />
        </Stack>
        {ef && <Est>Entries file ({SITE[ef.site]}): {ef.entries.length} entr{ef.entries.length > 1 ? "ies" : "y"} in {byContest.length} contest{byContest.length > 1 ? "s" : ""}: {byContest.slice(0, 4).map(([id, c]) => `${c.name || id} ×${c.n}`).join("; ")}.
          {byContest.length > 1 && !contest.siteId ? " Pick which contest this is:" : ""}</Est>}
        {ef && byContest.length > 1 && <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>{byContest.map(([id, c]) => <Chip key={id} label={`${c.name || id} ×${c.n}`} color={contest.siteId === id ? "primary" : "default"} onClick={() => set({ siteId: id, name: c.name || contest.name, fee: c.fee || contest.fee, have: c.n })} />)}</Stack>}
      </Box></Collapse>
    </Sec>
  );
}

/* Contest finder: the slate's imported DraftKings contests, filtered by entry fee range and type, and ranked for the
   lineups you built (DFS.contestFit) once there are some. Before a build it sorts by real numbers only. */
function cutOf(c) { const x = DFS.houseCut(c); return x == null ? 1 : x; }
const SORTS = { fit: null, cut: (a, b) => cutOf(a) - cutOf(b), field: (a, b) => a.field - b.field, fee: (a, b) => a.fee - b.fee, prizes: (a, b) => (b.prizes || 0) - (a.prizes || 0) };
export function filterContests(list, f) {
  return list.filter((c) => DFS.feeIn(c, f.feeLo, f.feeHi) && (f.ctype === "all" || (f.ctype === "cash") === DFS.isCash(c)) && (!f.roomOnly || !c.max_per_user || c.max_per_user >= f.n));
}
function ContestRow({ c, fit, best, chosen, onUse, testid }) {
  const cut = DFS.houseCut(c);
  return (
    <Box sx={{ border: 1, borderColor: chosen ? "primary.main" : "divider", borderRadius: 2, p: 1, display: "flex", gap: 1, alignItems: "center" }} data-testid={testid}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{c.name}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{money(c.fee)} entry · {Number(c.field).toLocaleString()} entries · {c.max_per_user === 1 ? "single entry" : `up to ${c.max_per_user} each`} · {KIND_SHORT[c.kind] || c.kind}{cut != null ? ` · house keeps ${Math.round(cut * 100)}%` : ""}</Typography>
        {fit && (fit.full ? <Typography variant="caption" color="warning.main" sx={{ display: "block" }}>No room: you already have the most entries this contest allows.</Typography>
          : <Typography variant="caption" sx={{ display: "block" }} data-testid="dfs-fit-line"><b>Fit {best ? Math.max(1, Math.round(100 * fit.back / best)) : "—"}</b> · enter {fit.entries === 1 ? "your best lineup for it" : `your best ${fit.entries}`}{fit.lineups ? ` (L${fit.lineups.map((x) => x + 1).join(", L")})` : ""}: {fit.entries === 1 ? "it" : "one"} reaches the paid places on {pc(fit.anyCash)} of simulated slates and the top {pc(fit.tail)} on {pc(fit.anyTop)} · cost {money(fit.entries * (+c.fee || 0))}</Typography>)}
      </Box>
      {chosen ? <Chip size="small" color="primary" label="Picked" /> : <Button size="small" variant="outlined" onClick={onUse} sx={{ minHeight: 36, flexShrink: 0 }}>Use</Button>}
    </Box>
  );
}
export function ContestFinder({ list, contest, fits, pick, re }) {
  const [more, setMore] = useState(false);
  const set = (o) => { Object.assign(U, o); setMore(false); re(); };
  const fitBy = fits ? Object.fromEntries(fits.map((r) => [String(r.contest.id), r])) : null;
  const sort = U.csort === "fit" && !fitBy ? "prizes" : U.csort;
  const rows = filterContests(list, { ...U, n: U.n });
  if (sort === "fit") rows.sort((a, b) => { const x = fitBy[String(a.id)], y = fitBy[String(b.id)]; return (y && !y.full ? y.back : -1) - (x && !x.full ? x.back : -1); }); else rows.sort(SORTS[sort]);
  const best = fitBy ? Math.max(0, ...rows.map((c) => { const f = fitBy[String(c.id)]; return f && !f.full ? f.back : 0; })) : 0;
  const shown = more ? rows : rows.slice(0, 6), band = FEES.findIndex((f) => f[1] === U.feeLo && f[2] === U.feeHi);
  const goal = U.goal === "ceiling" || U.aggr >= U.n ? "gpp" : U.aggr === 0 ? "cash" : "both";
  return (
    <Box sx={{ display: "grid", gap: 1 }} data-testid="dfs-finder">
      <Typography variant="subtitle2">Find a DraftKings contest</Typography>
      <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap" }} role="group" aria-label="Entry fee range">
        {FEES.map(([l, lo, hi], i) => <Chip key={l} label={l} color={band === i ? "primary" : "default"} variant={band === i ? "filled" : "outlined"} onClick={() => set({ feeLo: lo, feeHi: hi })} data-testid={`dfs-fee-${i}`} />)}
      </Stack>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <TextField size="small" label="Fee from ($)" type="number" value={U.feeLo == null ? "" : U.feeLo} onChange={(e) => set({ feeLo: e.target.value === "" ? null : Math.max(0, +e.target.value) })} sx={{ width: 120 }} slotProps={{ htmlInput: { min: 0, step: "any", "data-testid": "dfs-fee-lo" } }} />
        <TextField size="small" label="Fee to ($)" type="number" value={U.feeHi == null ? "" : U.feeHi} onChange={(e) => set({ feeHi: e.target.value === "" ? null : Math.max(0, +e.target.value) })} sx={{ width: 120 }} slotProps={{ htmlInput: { min: 0, step: "any", "data-testid": "dfs-fee-hi" } }} />
        <TextField size="small" select label="Type" value={U.ctype} onChange={(e) => set({ ctype: e.target.value })} sx={{ minWidth: 150 }}>
          <MenuItem value="all">All types</MenuItem><MenuItem value="cash">Cash games</MenuItem><MenuItem value="gpp">Tournaments</MenuItem></TextField>
        <TextField size="small" select label="Sort" value={sort} onChange={(e) => set({ csort: e.target.value })} sx={{ minWidth: 210 }} slotProps={{ htmlInput: { "data-testid": "dfs-sort" } }}>
          <MenuItem value="fit" disabled={!fitBy}>Best fit for my lineups{fitBy ? "" : " (build first)"}</MenuItem><MenuItem value="cut">Lowest house cut</MenuItem>
          <MenuItem value="field">Smallest field</MenuItem><MenuItem value="fee">Lowest entry fee</MenuItem><MenuItem value="prizes">Biggest prize pool</MenuItem></TextField>
        <FormControlLabel control={<Switch size="small" checked={U.roomOnly} onChange={(e) => set({ roomOnly: e.target.checked })} />} label={`Takes all ${U.n} of my lineups`} />
      </Stack>
      <Est>{rows.length} of {list.length} imported contests on this slate match.{" "}
        {fitBy ? "Fit compares contests for the lineups you built: on simulated slates against the assumed field, it is the prize money each contest would pay those lineups per dollar of entry fees, with the best one at 100. A real field is stronger, so use it to compare contests, not as a return."
          : goal === "cash" ? "Balanced lineups suit cash games (double-ups and 50/50s, where about half the field is paid). Build your lineups to rank these contests for them."
          : goal === "gpp" ? "Aggressive and highest-ceiling lineups suit tournaments, where a small top slice wins most of the money. Smaller fields and lower entry limits give them a better shot. Build your lineups to rank these contests for them."
          : "Aggressive lineups suit tournaments; balanced ones suit cash games (double-ups, 50/50s). Build your lineups to rank these contests for them."}</Est>
      {shown.map((c) => <ContestRow key={c.id} c={c} fit={fitBy && fitBy[String(c.id)]} best={best} chosen={String(contest.siteId) === String(c.id)} onUse={() => pick(c, !!fitBy)} testid="dfs-contest-row" />)}
      {!rows.length && <Alert severity="info" sx={{ borderRadius: 2 }}>No imported contest on this slate matches. The import keeps each slate's biggest contests, so try a wider range, or type a contest's details below.</Alert>}
      {rows.length > shown.length && <Button size="small" onClick={() => setMore(true)} sx={{ justifySelf: "start" }}>Show {rows.length - shown.length} more</Button>}
    </Box>
  );
}

function LineupTable({ lu }) {
  return (
    <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", "& td, & th": { py: 0.5, pr: 1, textAlign: "left", verticalAlign: "top", fontSize: 14 }, "& th": { color: "text.secondary", fontWeight: 500 } }}>
        <thead><tr><th scope="col">Spot</th><th scope="col">Player and game</th><th scope="col" style={{ textAlign: "right" }}>Salary</th><th scope="col" style={{ textAlign: "right" }}>Proj</th><th scope="col" style={{ textAlign: "right" }}>Ceil</th></tr></thead>
        <tbody>{lu.slots.map((x, k) => { const p = x.player, m = x.captain ? lu.capPtsMult : 1; return (
          <tr key={k}><td>{x.slot}</td><td><b>{p.name}</b>{p.value ? " ★" : ""}{p.out ? ` (${p.outBy === "report" ? p.inj : p.status})` : p.status === "Q" ? " (Q)" : ""}
            <span style={{ display: "block", opacity: 0.75, fontSize: 13 }}>{p.pos} {p.team}{p.opp ? ` v ${p.opp}` : ""}{p.startMs ? ` · ${FB.fmtEt(p.startMs, {})}` : ""}</span></td>
            <td style={{ textAlign: "right" }}>{money(x.captain ? (p.cptSalary || p.salary * (lu.capSalMult || 1)) : p.salary)}</td><td style={{ textAlign: "right" }}>{f1(p.proj == null ? null : m * p.proj)}</td><td style={{ textAlign: "right" }}>{f1(p.ceil == null ? null : m * p.ceil)}</td></tr>); })}</tbody>
      </Box>
  );
}
export function LineupCard({ lu, i, rl, pool, children }) {
  const ex = DFS.explain(lu, rl), unused = rl.cap - lu.salary, why = DFS.lineupWhy(lu, rl, pool);
  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25, display: "grid", gap: 0.75 }} data-testid="dfs-lineup">
      <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
        <Typography sx={{ fontWeight: 700 }}>Lineup {i + 1}</Typography>{lu.spec ? <Chip size="small" color={lu.style === "safe" ? "primary" : lu.style === "allin" ? "secondary" : "warning"} label={lu.spec.label} data-testid="dfs-style-chip" /> : lu.type && TYPE[lu.type] && <Chip size="small" color={TYPE[lu.type][1]} label={TYPE[lu.type][0]} />}
        {lu.forContest && <Chip size="small" color="primary" variant="outlined" label={`For ${shortContest(lu.forContest.name)} (${(lu.forContest.field || 0).toLocaleString()} entries)`} data-testid="dfs-for-chip" />}
        {scriptText(lu) && <Chip size="small" variant="outlined" color="info" label={`Script: ${scriptText(lu)}`} data-testid="dfs-script-chip" />}
        {lu.edited ? <Chip size="small" variant="outlined" label={`Edited by you${lu.builtAs ? ` (built as ${TYPE[lu.builtAs] ? TYPE[lu.builtAs][0] : lu.builtAs})` : ""}`} data-testid="dfs-edited-chip" /> : null}
        <Typography variant="body2" color="text.secondary">{money(lu.salary)} used · {money(unused)} left · projected {f1(lu.proj)}{lu.sim ? ` · floor ${f1(lu.sim.p15)} · ceiling ${f1(lu.sim.p85)}` : ""}{lu.sim && lu.sim.p75 != null ? ` · median ${f1(lu.sim.p50)} · middle half ${f1(lu.sim.p25)} to ${f1(lu.sim.p75)} · 90th ${f1(lu.sim.p90)} · 95th ${f1(lu.sim.p95)}` : ""}</Typography>
      </Stack>
      <LineupTable lu={lu} />
      {scriptText(lu) && lu.scriptProj != null && <Typography variant="body2" data-testid="dfs-script-line">Built for: <b>{scriptText(lu)}</b>. If that happens this lineup projects {f1(lu.scriptProj)}; with no script it projects {f1(lu.proj)}.</Typography>}
      {why.head ? <Typography variant="body2">{why.head}</Typography> : ex.notes.map((n, k) => <Typography key={k} variant="body2">{n}</Typography>)}
      <Box data-testid="dfs-why"><Why label="Why each player">
        {why.players.map((p) => <Typography key={(p.captain ? "c" : "") + p.id} variant="body2" color="text.primary"><b>{p.name}</b>{p.captain ? ` (${rl.slots[0][0]})` : ""}: projects {f1(p.proj)}, ceiling {f1(p.ceil)}. {p.role}</Typography>)}</Why></Box>
      {lu.dup && <Typography variant="body2" data-testid="dfs-dup-line">{lu.dup.seen ? `Duplicates: this exact lineup showed up ${lu.dup.seen} time${lu.dup.seen === 1 ? "" : "s"} in ${lu.dup.of} simulated rival lineups, about ${Math.round(lu.dup.expected)} other entr${Math.round(lu.dup.expected) === 1 ? "y" : "ies"} in a contest this size.` : `Duplicates: not seen in ${lu.dup.of} simulated rival lineups, so probably fewer than about ${Math.max(1, Math.round(lu.dup.under))} other entries in a contest this size.`} An estimate from your file's ownership.</Typography>}
      {lu.ownInfo && <Typography variant="body2" data-testid="dfs-own-line">Ownership (your file): {Math.round(lu.ownInfo.total * 100)}% in total, {lu.ownInfo.high} player{lu.ownInfo.high === 1 ? "" : "s"} over 20%.</Typography>}
      {lu.forContest && <Est data-testid="dfs-for-line">Picked for this contest: in it, this lineup paid back {lu.forContest.back.toFixed(2)} times its entry fee on simulated slates and finished in its top 1% {pct(lu.forContest.top1, 1)} of the time. Simulated, not odds.</Est>}
      {lu.sim && <Est>On simulated slates against an assumed field: beat its cash line {pc(lu.sim.cash)} of the time, finished in its top {pc(lu.sim.tail)} {pc(lu.sim.top1)} of the time. Unvalidated: use these to compare lineups, not as odds.</Est>}
      {ex.value.length > 0 && <Box><Typography variant="body2" sx={{ fontWeight: 700 }}>Value plays (★)</Typography>
        {ex.value.map((v) => <Typography key={v.id} variant="body2"><b>{v.name}</b> ({v.pos}, {money(v.salary)}): {v.upside}. Risk: {v.risk}.</Typography>)}</Box>}
      {children}
    </Box>
  );
}

/* Game scripts (the owner's item A). The lifts are measured (research/game_scripts.py); which script happens is not known. */
const LIFT_ROWS = [["QB1", "Quarterback"], ["RB1", "Lead running back"], ["RB2", "Second running back"], ["WR1", "Top wide receiver"], ["WR2", "Second wide receiver"], ["WR3", "Third wide receiver"], ["TE1", "Tight end"], ["DST", "Defense"], ["K", "Kicker"]];
const liftPct = (v) => (v == null ? "—" : (v >= 1 ? "+" : "−") + Math.abs(Math.round((v - 1) * 100)) + "%");
export function ScriptBox({ pool, rl, proj, re }) {
  const { games, game, info, odds } = scriptPick(pool, proj); if (!game) return <Alert severity="warning" sx={{ borderRadius: 2 }}>This slate's file does not say which games it covers, so a script cannot be set.</Alert>;
  const [away, home] = game.split("@"), L = DFS.SCRIPT_LIFT, many = games.length > 1;
  const names = { home: `${home} controls the game`, away: `${away} controls the game`, shootout: "Shootout", low: "Low-scoring game" };
  const cols = U.script === "home" || U.script === "away" ? [["controls", `${U.script === "home" ? home : away} (in control)`], ["controlled", `${U.script === "home" ? away : home} (trailing)`]] : U.script === "shootout" ? [["shootout", "Both teams"]] : U.script === "low" ? [["low", "Both teams"]] : [["controls", "Team in control"], ["controlled", "Team trailing"], ["shootout", "Shootout"], ["low", "Low-scoring"]];
  const m = info && info.implied ? info.implied[info.home] - info.implied[info.away] : null;
  return (<Box sx={{ display: "grid", gap: 1.25 }} data-testid="dfs-script-box">
    <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap" }}>
      {many && <TextField select label="Game" value={game} onChange={(e) => { U.scriptGame = e.target.value; U.result = null; re(); }} sx={{ minWidth: 170 }} slotProps={{ htmlInput: { "data-testid": "dfs-script-game" } }}>
        {games.map((g) => <MenuItem key={g} value={g}>{g.replace("@", " @ ")}</MenuItem>)}</TextField>}
      <TextField select label={many ? "How that game goes" : "How the game goes"} value={U.script} onChange={(e) => { U.script = e.target.value; U.result = null; re(); }} sx={{ minWidth: 280, flex: 1 }} slotProps={{ htmlInput: { "data-testid": "dfs-script" } }}
        helperText={U.script === "spread" ? `Lineup 1 is the builder's best with no script. Each of the others is built for one script${U.n < 5 ? ` (the ${U.n - 1} most likely by the line come first)` : ""} and labeled with it.${U.n > 5 ? " Spreading makes 5 lineups at most: one with no script and one for each of the 4 scripts. For more, pick one script for all of them." : ""}` : `All ${U.n} lineups are built for this script and labeled with it.`}>
        <MenuItem value="spread">Spread the lineups across the scripts</MenuItem>
        {DFS.SCRIPT_IDS.map((k) => <MenuItem key={k} value={k}>{names[k]}{odds ? ` (${pc(odds[k])} of similar games)` : ""}</MenuItem>)}</TextField>
    </Stack>
    {U.script === "spread" && U.n < 2 && <Alert severity="info" sx={{ borderRadius: 2 }}>With one lineup there is nothing to spread: it is built with no script. Ask for two or more, or pick one script.</Alert>}
    <Typography variant="body2">{odds ? <>In past games with a line like this one ({m === 0 ? "even" : `${m > 0 ? home : away} favoured by ${f1(Math.abs(m))}`}, total {f1(info.total)}): {home} won by 10 or more {pc(odds.home)} of the time, {away} did {pc(odds.away)}, a shootout (closer than 10, 51+ points) {pc(odds.shootout)}, a low-scoring game (closer than 10, 37 or fewer) {pc(odds.low)}.</>
      : "The app has no betting line for this game, so the scripts are not ranked by how likely they are."}</Typography>
    <Box component="table" aria-label="How much each role scored against its projection under each script" sx={{ borderCollapse: "collapse", width: "100%", "& td, & th": { py: 0.4, pr: 1, textAlign: "right", fontSize: 14 }, "& th": { color: "text.secondary", fontWeight: 500 }, "& td:first-of-type, & th:first-of-type": { textAlign: "left" } }} data-testid="dfs-script-lifts">
      <thead><tr><th scope="col">Role</th>{cols.map((c) => <th key={c[0]} scope="col">{c[1]}</th>)}</tr></thead>
      <tbody>{LIFT_ROWS.filter((r) => !(rl.noDst && r[0] === "DST")).map((r) => <tr key={r[0]}><th scope="row" style={{ fontWeight: 400, color: "inherit" }}>{r[1]}</th>{cols.map((c) => <td key={c[0]}>{liftPct(L[c[0]][r[0]])}</td>)}</tr>)}</tbody>
    </Box>
    <Why label="How this was measured">Points scored against the app's projection when the game went that way, every regular-season game 2021-2026 (520 to 690 team-games per cell). "In control" = won by 10 or more. A trailing team's passing game did not gain: its quarterback scored 22% under his projection.</Why>
    <Why label="How this was tested">{many ? "Spreading a set across scripts was tested on single-game slates only; on a slate with several games this is your call and is untested." : "Tested on 1,538 past games as single-game slates with stand-in salaries: the best of five script lineups beat the best of five lineups built around the five best captains by 3.4 points, about two thirds of it from variety of any kind. Against this builder's usual five on Week 12's 11 real single-game slates the two were level (best lineup 99.5 against 100.8 points, within noise)."}</Why>
  </Box>);
}

const PLAN_WORD = { aggressive: "chasing first place", balanced: "steady", ceiling: "highest ceiling" };
function planWords(plan) { const c = {}; plan.forEach((t) => { c[t] = (c[t] || 0) + 1; }); return Object.keys(c).map((t) => `${c[t]} ${PLAN_WORD[t]}`).join(", "); }
function riskWord(r) { return r < 0.34 ? "low" : r < 0.67 ? "medium" : "high"; }
export function AutoNote({ contest, n, rl }) {
  const setups = DFS.autoSetups(contest || {}, n, rl), cash = DFS.isCash(contest || {});
  // changed at the merge (Dec 25 2026): over DFS.AUTO_TRIAL lineups the setups are compared at that size, and the text says so
  const T = DFS.AUTO_TRIAL, big = n > T;
  return (<Typography variant="body2" data-testid="dfs-auto-note"><b>Builder decides:</b> it tries {setups.length} ways of building {big ? `${T} lineups` : `${n} lineup${n > 1 ? "s" : ""}`} for {contest && contest.name ? contest.name : cash ? "this cash game" : "this tournament"} and keeps the {big ? `way that wins back the most prize money on simulated slates, then builds all ${n} lineups that way` : "set that wins back the most prize money on simulated slates"}. A few times slower than one build.
    {!(contest && (contest.prizes || (contest.table && contest.table.length))) && " Picking a real contest in step 2 lets it use the real prizes and field."}</Typography>);
}
export function AutoPicked({ auto, contest }) {
  const t = auto.tried, best = t[0], next = t[1], close = next && best.back > 0 && (best.back - next.back) / best.back < 0.03;
  return (<Alert severity="success" sx={{ borderRadius: 2 }} data-testid="dfs-auto-picked">
    <b>Builder's pick for {contest && contest.name ? contest.name : "this contest"}:</b> {best.label.toLowerCase()} ({planWords(auto.trial && auto.picked && auto.picked.plan ? auto.picked.plan : best.plan)}; {riskWord(best.risk)} risk, {riskWord(best.value)} value emphasis).
    {" "}Of the {t.length} setups tried{auto.trial ? `, each with ${auto.trial} lineups to keep the build quick` : ""}, it got the most prize money back in this contest's payout{close ? `, though ${next.label.toLowerCase()} was close behind` : ""}.{auto.trial ? " The full set was then built that way; the setups were not compared at full size." : ""}
    {" "}That comparison is against an assumed field of other lineups, so it ranks setups and is not a promise of winning.</Alert>);
}

/* Editing a built lineup by hand (Dec 7 2026): swap any player for another who fits the spot; the cap, positions and team
   limits are checked by DFS.swapPlayer, and a swap that breaks one is refused with the reason. */
export function LineupEdit({ lu, i, rl, pool, res, re, startOpen }) {
  const [open, setOpen] = useState(!!startOpen), [err, setErr] = useState(null);
  const orig = res.orig && res.orig[i];
  const swap = (k, o) => { if (!o) return; const r = DFS.swapPlayer(lu, k, o.player, rl, pool); if (r.error) { setErr(r.error); return; }
    setErr(null); if (!res.orig) res.orig = {}; if (!res.orig[i]) res.orig[i] = lu; res.lineups[i] = r; re(); };
  const undo = () => { res.lineups[i] = res.orig[i]; delete res.orig[i]; setErr(null); re(); };
  const lab = (o) => `${o.player.name} · ${o.player.pos} ${o.player.team} · ${money(o.salary)} · proj ${f1(o.proj)} · ${o.fits ? `${money(o.left)} left` : `over the cap by ${money(-o.left)}`}`;
  return (<Box data-testid="dfs-edit" sx={{ display: "grid", gap: 1 }}>
    <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
      <Button size="small" variant="outlined" onClick={() => { setOpen(!open); setErr(null); }} sx={{ minHeight: 40 }} data-testid="dfs-edit-btn">{open ? "Done editing" : "Edit this lineup"}</Button>
      {orig && <Button size="small" onClick={undo} sx={{ minHeight: 40 }} data-testid="dfs-edit-undo">Undo my changes</Button>}
    </Stack>
    {open && <>
      {lu.slots.map((x, k) => <Autocomplete key={k + ":" + x.player.id} size="small" options={DFS.swapOptions(lu, k, rl, pool)} value={null} onChange={(e, v) => swap(k, v)} getOptionLabel={lab}
        getOptionDisabled={(o) => !o.fits} blurOnSelect clearOnBlur isOptionEqualToValue={(a, b) => a.player.id === b.player.id} renderInput={(p) => <TextField {...p} label={`${x.slot}: swap ${x.player.name} for…`} slotProps={{ ...p.slotProps, htmlInput: { ...p.slotProps?.htmlInput, ...p.inputProps, "data-testid": `dfs-swap-${k}` } }} />} />)}
      {err && <Alert severity="error" sx={{ borderRadius: 2 }} data-testid="dfs-swap-err">That swap breaks a rule, so the lineup is unchanged: {err}</Alert>}
      <Est>Each list holds every player who fits that spot, best projection first; players over the cap are greyed out. Your edited lineup is saved, copied and downloaded the same way as the builder's.</Est>
    </>}
  </Box>);
}

export function Results({ res, rl, pool, model, contest, slate, onSave, download, re, saved, fits, pick }) {
  const [rescoring, setRescoring] = useState(false), [shown, setShown] = useState({ at: null, n: 12 });
  const L = res.lineups, showN = shown.at === res.at ? shown.n : 12, firstOf = (arr, k = 20) => arr.slice(0, k).join(" | ") + (arr.length > k ? ` | … and ${arr.length - k} more` : ""), expo = DFS.exposure(L), ov = DFS.overlap(L), teams = DFS.teamExposure(L);
  const avg = (t, f) => { const a = L.filter((l) => l.type === t).map(f).filter((v) => v != null && !Number.isNaN(v)); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; };
  const A = { proj: avg("aggressive", (l) => l.proj), ceil: avg("aggressive", (l) => l.sim && l.sim.p85), cash: avg("aggressive", (l) => l.sim && l.sim.cash), top: avg("aggressive", (l) => l.sim && l.sim.top1) }, B = { proj: avg("balanced", (l) => l.proj), ceil: avg("balanced", (l) => l.sim && l.sim.p85), cash: avg("balanced", (l) => l.sim && l.sim.cash), top: avg("balanced", (l) => l.sim && l.sim.top1) };
  const ef = U.entries && U.entries.site === slate.site && U.entries.slots.length === rl.slots.length ? U.entries : null;
  const multiIds = res.multi ? new Set(L.map((l) => l.forContest && String(l.forContest.siteId))) : null;
  const targets = ef ? ef.entries.filter((e) => (multiIds ? multiIds.has(e.contestId) : !contest.siteId || e.contestId === String(contest.siteId))) : [];
  const exportNew = () => download(`${slate.site === "dk" ? "DraftKings" : "FanDuel"}-lineups-${new Date().toISOString().slice(0, 10)}.csv`, DFS.exportUpload(L, rl, ef ? ef.slots : null));
  const exportEntries = () => { const empty = targets.filter((e) => e.cells.every((c) => !c)), order = empty.concat(targets.filter((e) => !empty.includes(e))), assign = {}; if (multiIds) L.forEach((l) => { const e = order.find((x) => x.contestId === String(l.forContest.siteId) && !assign[x.entryId]); if (e) assign[e.entryId] = l; }); else L.forEach((l, i) => { if (order[i]) assign[order[i].entryId] = l; });
    const out = DFS.exportEntries(ef, assign, rl); download(`${slate.site === "dk" ? "DKEntries" : "FanDuel-entries"}-updated.csv`, out.text); toast(`${out.changed} entr${out.changed === 1 ? "y" : "ies"} filled in the file. Upload it on ${SITE[slate.site]} to make the change real.`); };
  const warn = res.warnings || [];
  return (
    <Sec id="results" title="5. Lineups" sub={`${res.around && res.around.length ? `Built around ${res.around.join(", ")}. ` : ""}${L.length} of ${res.multi ? res.multi.contests.length : U.n} built from ${res.candidates} candidates in ${(res.ms / 1000).toFixed(1)} s. The numbers shown come from ${res.reportSims} simulated slates that were not used to build or choose the lineups.`}>
      {!res.multi && L.length < U.n && <Alert severity="warning" sx={{ borderRadius: 2 }}>Only {L.length} of the {U.n} lineups you asked for could be built.</Alert>}
      {res.auto && <AutoPicked auto={res.auto} contest={res.contest} />}
      {res.multi && <Typography variant="body2" data-testid="dfs-multi-line">One lineup for each of {res.multi.contests.length} contests, smallest field first: {L.map((l, i) => `L${i + 1} ${l.slots[0].player.name}${rl.single ? " captain" : ""} for ${shortContest(l.forContest && l.forContest.name)}`).join("; ")}. Any two share {f1(res.multi.avgShared)} players on average (at most {res.multi.shared}). Chosen from {res.multi.candidates} candidates judged on {res.multi.judgeSims.toLocaleString()} simulated slates in each contest. Save them to keep each one under its contest.</Typography>}
      {warn.map((w, i) => <Alert key={i} severity="warning" sx={{ borderRadius: 2 }}>{w}</Alert>)}
      {L.length > 3 && <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }} data-testid="dfs-top-actions">
        <Button variant="contained" onClick={exportNew} sx={{ minHeight: 48 }} data-testid="dfs-export-top">Download all {L.length} for {slate.site === "dk" ? "DraftKings" : "FanDuel"}</Button>
        <Button variant="outlined" onClick={() => onSave(L)} disabled={L.every((l) => saved.has(l.key))} sx={{ minHeight: 48 }} data-testid="dfs-save-top">Save in the app</Button></Stack>}
      <Est>{res.fieldNote}</Est>
      {pool.hasOwnership && <Leverage L={L} />}
      {res.contest && (res.contest.siteId || res.contest.name) && (String(res.contest.siteId || "") !== String(contest.siteId || "") || res.contest.name !== contest.name) &&
        <Alert severity="info" sx={{ borderRadius: 2 }} data-testid="dfs-built-for">These lineups were built for {res.contest.name || "the contest you had before"}. Rebuild to tune them for {contest.name || "this contest"}: its paid places and top slice are different.</Alert>}
      <BestContests fits={fits} contest={contest} pick={pick} n={L.length} />
      {L.some((l) => l.edited && !l.sim) && <Alert severity="info" sx={{ borderRadius: 2 }} data-testid="dfs-edited-note" action={<Button color="inherit" size="small" disabled={rescoring} onClick={async () => {
          setRescoring(true);
          try { const r = await DFS.checkLineups(pool, model, L, { rules: rl, contest: res.contest || contest, useOwnership: pool.hasOwnership, ownField: U.ownField && pool.hasOwnership ? true : undefined }, () => {}, tick);
            if (r.error) toast(r.error); else { res.set = { anyTop: r.set.anyTop, anyCash: r.set.anyCash, tail: r.tail, paid: r.paid }; res.rescored = { at: new Date().toISOString(), sims: r.sims }; } }
          catch (e) { toast("Scoring stopped: " + ((e && e.message) || e)); }
          setRescoring(false); re(); }} data-testid="dfs-rescore">{rescoring ? "Scoring…" : "Score the set again"}</Button>}>
        You changed {L.filter((l) => l.edited).length} lineup{L.filter((l) => l.edited).length === 1 ? "" : "s"}. Salary, projection, stack, ownership and reasons are up to date; floors, ceilings, finish rates and the set numbers are from the build until you score the set again.</Alert>}
      {res.rescored && !L.some((l) => l.edited && !l.sim) && L.some((l) => l.edited) && <Est data-testid="dfs-rescored-note">Scored again after your changes: every lineup in the set measured together on {res.rescored.sims.toLocaleString()} fresh simulated slates, so the numbers differ a little from the build's.</Est>}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" }, gap: 1.25, alignItems: "start" }} data-testid="dfs-lineups">
        {L.slice(0, showN).map((l, i) => <LineupCard key={res.at + ":" + i} lu={l} i={i} rl={rl} pool={pool}><LineupEdit lu={l} i={i} rl={rl} pool={pool} res={res} re={re} /></LineupCard>)}</Box>
      {L.length > showN && <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }} data-testid="dfs-more-lineups">
        <Button variant="outlined" onClick={() => setShown({ at: res.at, n: showN + 20 })} sx={{ minHeight: 48 }}>Show {Math.min(20, L.length - showN)} more lineups ({L.length - showN} not shown)</Button>
        <Button onClick={() => setShown({ at: res.at, n: L.length })} sx={{ minHeight: 48 }}>Show all {L.length}</Button></Stack>}
      <Box data-testid="dfs-set"><Typography variant="subtitle1" sx={{ fontWeight: 700 }}>The set as a whole</Typography>
        <Typography variant="body2">Entry cost: {money((+contest.fee || 0) * L.length)} ({L.length} × {money(contest.fee)}){contest.name ? ` in ${contest.name}` : ""}.</Typography>
        {L.some((l) => l.type === "ceiling") && <Typography variant="body2">Ceilings (85th-percentile total on simulated slates): {L.slice(0, 20).map((l, i) => `L${i + 1} ${f1(l.sim ? l.sim.p85 : null)}`).join(", ")}{L.length > 20 ? `, … and ${L.length - 20} more` : ""}. For comparison, the highest-projection lineup's ceiling is {f1(res.reference.sim.p85)} (projection {f1(res.reference.proj)}).</Typography>}
        {A.proj != null && B.proj != null && <Typography variant="body2">Aggressive vs balanced (averages): projection {f1(A.proj)} vs {f1(B.proj)}; ceiling {f1(A.ceil)} vs {f1(B.ceil)}; beat the assumed cash line {pc(A.cash)} vs {pc(B.cash)}; reached the top slice {pc(A.top)} vs {pc(B.top)}.</Typography>}
        {res.set && L.length > 1 && <Typography variant="body2">As a set, on the simulated slates: at least one lineup beat the assumed cash line on {pc(res.set.anyCash)} of them, and at least one reached the top {pc(res.set.tail)} on {pc(res.set.anyTop)}. Unvalidated, like the single-lineup rates.</Typography>}
        {res.limits && res.limits.text && <Typography variant="body2" data-testid="dfs-limits-used"><b>Your player limits:</b> {res.limits.text}.</Typography>}
        {res.diversity && !L.some((l) => l.edited) && L.length > 1 && res.diversity.corr !== null && <Typography variant="body2" data-testid="dfs-diversity">How alike the lineups are: any two share {f1(res.diversity.shared)} players on average and their simulated scores correlate {res.diversity.corr.toFixed(2)} ({res.diversity.rule === "corr" ? `rule: at most ${res.diversity.maxCorr}, in place of the two fixed limits` : `limits: two lineups share at most ${res.diversity.maxShared}, one player is in at most ${res.diversity.maxExposure}${res.around && res.around.length ? ", the players you put in every lineup aside" : ""}`}{res.diversity.loosened ? "; loosened for at least one lineup" : ""}).</Typography>}
        <Typography variant="body2" sx={{ mt: 0.5 }}><b>Player exposure:</b> {expo.filter((e) => e.count > 1).map((e) => `${e.name} ${e.count}/${L.length}`).join(", ") || "no player appears twice"}. {expo.filter((e) => e.count === 1).length} players appear once.</Typography>
        {res.script && <Typography variant="body2" data-testid="dfs-script-set"><b>Scripts:</b> {firstOf(L.map((l, i) => `L${i + 1}: ${scriptText(l) || "no script"}`))}. A script lineup is the highest-projected lineup if that script happens; its floor, ceiling and finish rates above are measured with no script, like every other lineup.</Typography>}
        <Typography variant="body2"><b>Stacks:</b> {firstOf(L.map((l, i) => `L${i + 1}: ${rl.single ? `${l.slots[0].player.name} ${rl.slots[0][0]}` : l.stack.label}`))}</Typography>
        <Typography variant="body2"><b>Teams:</b> {teams.slice(0, 8).map((t) => `${t.team} ${t.players} spots in ${t.lineups} lineup${t.lineups > 1 ? "s" : ""}`).join(", ")}</Typography>
        {L.length > 8 && (() => { let mx = 0, mi = 0, mj = 1; ov.forEach((row, i) => row.forEach((v, j) => { if (j > i && v > mx) { mx = v; mi = i; mj = j; } }));
          return <Typography variant="body2" data-testid="dfs-pairs">Most players any two lineups share: {mx} of {rl.slots.length} (L{mi + 1} and L{mj + 1}). The table of every pair is shown for 8 lineups or fewer.</Typography>; })()}
        {L.length > 1 && L.length <= 8 && <Box component="table" aria-label="Players shared between each pair of lineups" sx={{ mt: 0.5, borderCollapse: "collapse", "& td, & th": { px: 1, py: 0.25, textAlign: "center", fontSize: 14, border: 1, borderColor: "divider" } }}>
          <thead><tr><th scope="col">Shared</th>{L.map((_, i) => <th key={i} scope="col">L{i + 1}</th>)}</tr></thead>
          <tbody>{ov.map((row, i) => <tr key={i}><th scope="row">L{i + 1}</th>{row.map((v, j) => <td key={j} style={{ opacity: i === j ? 0.4 : 1 }}>{i === j ? "–" : v}</td>)}</tr>)}</tbody></Box>}
        <Est>Data used: salaries {slate.source} {stamp(slate.at)}; built {stamp(res.at)}. Ownership and duplication estimates: {pool.hasOwnership ? "ownership from your file steers aggressive lineups; duplication is not estimated" : "not shown (no ownership data)"}.</Est>
      </Box>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        <Button variant="contained" onClick={() => onSave(L)} disabled={L.every((l) => saved.has(l.key))} sx={{ minHeight: 44 }} data-testid="dfs-save">Save in the app</Button>
        <Button variant="outlined" onClick={exportNew} sx={{ minHeight: 44 }} data-testid="dfs-export">Download upload file</Button>
        {ef && targets.length > 0 && <Button variant="outlined" onClick={exportEntries} sx={{ minHeight: 44 }} data-testid="dfs-export-entries">Fill my entries file ({Math.min(L.length, targets.length)} of {targets.length})</Button>}
      </Stack>
      <Est>{slate.site === "dk" ? "DraftKings: on a computer, open Lineups → Upload Lineups and choose the downloaded file (the upload page does not work on a phone); to change entries you already made, use Edit Entries → upload the filled entries file. " : "FanDuel: open Upcoming → Upload / CSV Edit and choose the downloaded file. "}
        On a phone, type the lineups in by hand from the tables above. The app cannot see your {SITE[slate.site]} account: an entry exists only after {SITE[slate.site]} confirms it.</Est>
    </Sec>
  );
}

/* Your own lineups: typed, pasted or read from an entries file, scored with the same projections, simulated slates and
   assumed field as the builder's (DFS.checkLineups). Nothing here goes to the site. */
export function entriesText(ef, rl, contest) {
  const here = ef.entries.filter((e) => contest && contest.siteId && e.contestId === String(contest.siteId)), use = here.length ? here : ef.entries;
  return use.filter((e) => e.cells.every((c) => c && cellOk(c))).map((e) => e.cells.map((c, i) => (rl.single && i === 0 ? rl.slots[0][0] + " " : "") + c).join(", ")).join("\n\n");
}
const cellOk = (c) => !!DFS.cellId(c);
const TONE = { bad: "error.main", warn: "warning.main", info: "text.primary" };
const range = (a) => (a.length ? (a.length === 1 ? f1(a[0]) : `${f1(Math.min(...a))} to ${f1(Math.max(...a))}`) : "—");
export function CheckMine({ slate, pool, rl, contest, model, re }) {
  const [busy, setBusy] = useState(null), [err, setErr] = useState(null);
  const read = U.mineText.trim() ? DFS.readLineups(U.mineText, pool, rl) : null, good = read ? read.lineups.filter((l) => l.lu) : [], badOnes = read ? read.lineups.filter((l) => !l.lu) : [];
  const res = U.mine && U.mine.slateKey === slate.key && U.mine.text === U.mineText ? U.mine : null;
  const setText = (t) => { U.mineText = t; setErr(null); re(); };
  const fromEntries = (ef) => { if (!ef || !ef.entries.length) { toast((ef && ef.problems[0]) || "No entries found in that file."); return; }
    if (ef.site !== slate.site || ef.slots.length !== rl.slots.length) { toast(`That file is for a different ${ef.site !== slate.site ? "site" : "format"} than this slate.`); return; }
    const t = entriesText(ef, rl, contest); if (!t) { toast("None of the entries in that file has a full lineup yet."); return; } setText(t); };
  const builder = U.result && U.result.slateKey === slate.key ? U.result.lineups : [];
  const [reading, setReading] = useState(null);
  async function fromPictures(list) {
    if (!list || !list.length) return; setErr(null); setReading([0, list.length]);
    try {
      const names = pool.players.filter((p) => p.pos !== "DST").map((p) => p.name).concat(pool.players.filter((p) => p.pos === "DST").map((p) => p.name + " DST"));
      const lines = await readLineupShots(list, { names: rl.single || names.length <= 400 ? names : [], capLabel: rl.single ? rl.slots[0][0] : null, progress: (i, n) => setReading([i, n]) });
      if (lines && lines.length) { setText((U.mineText.trim() ? U.mineText.trim() + "\n\n" : "") + lines.join("\n\n")); toast(`Read ${lines.length} lineup${lines.length === 1 ? "" : "s"} from the picture${list.length > 1 ? "s" : ""}. Check the names below before you check the lineups.`); }
      else if (lines) toast("No lineups found in that picture.");
    } catch (e) { setErr("Reading the picture stopped: " + ((e && e.message) || e)); }
    setReading(null);
  }
  async function check() {
    setErr(null); setBusy([0, "Starting"]); await tick();
    try {
      const r = await DFS.checkLineups(pool, model, good.map((l) => l.lu), { rules: rl, contest, compare: builder, useOwnership: pool.hasOwnership }, (f, t) => setBusy([f, t]), tick);
      if (r.error) setErr(r.error); else U.mine = { ...r, slateKey: slate.key, text: U.mineText, at: new Date().toISOString(), contestName: contest.name || "", fromBuilder: builder.length };
    } catch (e) { setErr("The check stopped: " + ((e && e.message) || e)); }
    setBusy(null); re();
  }
  const mine = res ? res.lineups.map((x) => x.lu) : [], cmp = res ? res.compare : [], expo = res ? res.exposure.filter((e) => e.count > 1) : [];
  const label = rl.single ? rl.slots[0][0] : null;
  return (
    <Sec id="mine" title="Check my own lineups" sub={`Paste or type lineups you made, one per line or with a blank line between them${label ? `. Put ${label} before the ${label === "MVP" ? "MVP" : "captain"} (or the ${label === "MVP" ? "MVP" : "captain"} first)` : ""}. Names can be full, like Patrick Mahomes, or short, like P. Mahomes. Or read a photo or screenshot of your lineups: Claude reads the names into the box, and you check them before scoring. They are scored with the same projections and simulated slates as the builder's lineups. Nothing is sent to ${SITE[slate.site]}.`}>
      <TextField multiline minRows={3} maxRows={14} fullWidth label="My lineups" value={U.mineText} onChange={(e) => setText(e.target.value)}
        placeholder={rl.single ? `${label} First player, second player, third player, ...` : "First player, second player, ..."}
        slotProps={{ htmlInput: { "data-testid": "dfs-mine-text", "aria-describedby": "dfs-mine-read" } }} />
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <Button component="label" variant="contained" disabled={!!reading} sx={{ minHeight: 44 }} data-testid="dfs-mine-photo">{reading ? (reading[1] > 1 ? `Reading picture ${reading[0] + 1} of ${reading[1]}…` : "Reading the picture…") : "Read a photo or screenshot"}
          <input hidden type="file" accept="image/*" multiple onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ""; fromPictures(l); }} /></Button>
        <FileButton label={`Read my ${SITE[slate.site]} entries file`} onText={(t) => fromEntries(DFS.readEntriesFile(t))} testid="dfs-mine-file" />
        {U.entries && <Button variant="outlined" onClick={() => fromEntries(U.entries)} sx={{ minHeight: 44 }} data-testid="dfs-mine-step2">Use the entries file from the contest step</Button>}
        {U.mineText && <Button onClick={() => { setText(""); U.mine = null; re(); }} sx={{ minHeight: 44 }}>Clear</Button>}
      </Stack>
      {read && <Typography id="dfs-mine-read" variant="body2" aria-live="polite" data-testid="dfs-mine-read">{good.length} complete lineup{good.length === 1 ? "" : "s"} read{badOnes.length ? `, ${badOnes.length} with a problem` : ""}{read.skipped ? `. ${read.skipped} line${read.skipped === 1 ? "" : "s"} with no player name skipped` : ""}.</Typography>}
      {badOnes.map((l, k) => <Alert key={k} severity="warning" sx={{ borderRadius: 2 }}><b>{l.text.length > 90 ? l.text.slice(0, 90) + "…" : l.text}</b>: {l.problems.join(" ")}</Alert>)}
      {err && <Alert severity="error" sx={{ borderRadius: 2 }}>{err}</Alert>}
      {busy ? <Box aria-live="polite"><LinearProgress variant="determinate" value={Math.round(busy[0] * 100)} /><Est>{busy[1]}…</Est></Box>
        : <Button variant="contained" onClick={check} disabled={!good.length} sx={{ minHeight: 48 }} data-testid="dfs-mine-go">Check {good.length || ""} lineup{good.length === 1 ? "" : "s"}</Button>}
      {res && <Box sx={{ display: "grid", gap: 1 }} data-testid="dfs-mine-result">
        <Typography variant="body1"><b>Your {mine.length} project {range(mine.map((l) => l.proj))}</b>{cmp.length ? `; the builder's ${cmp.length} for this slate project ${range(cmp.map((l) => l.proj))}` : ""}. The highest-projected lineup that fits projects {res.best ? f1(res.best.proj) : "—"}.</Typography>
        {res.set && <Typography variant="body2">As a set, on {res.sims.toLocaleString()} simulated slates against an assumed field for {res.contestName || "this contest"}: at least one of yours beat the cash line on {pc(res.set.anyCash)} and reached the top {pc(res.tail)} on {pc(res.set.anyTop)}.{res.compareSet ? ` The builder's ${cmp.length}: ${pc(res.compareSet.anyCash)} and ${pc(res.compareSet.anyTop)}.` : " Build lineups on the Build page to compare them with the builder's."}</Typography>}
        {mine.length > 1 && <Typography variant="body2"><b>Overlap:</b> your lineups share {f1(res.avgShared)} players on average, {res.maxShared} at most. {expo.length ? `In more than one: ${expo.map((e) => `${e.name} ${e.count}/${mine.length}`).join(", ")}.` : "No player is in more than one."}</Typography>}
        <Est>These are projections and estimates from simulated slates, not predictions. They rank lineups against each other; they are not odds of winning.</Est>
        {res.lineups.map((x, i) => (
          <Box key={i} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25, display: "grid", gap: 0.75 }} data-testid="dfs-mine-lineup">
            <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
              <Typography sx={{ fontWeight: 700 }}>Your lineup {i + 1}</Typography>
              <Typography variant="body2" color="text.secondary">{money(x.lu.salary)} used · {money(rl.cap - x.lu.salary)} left · projected {f1(x.lu.proj)} · floor {f1(x.lu.sim.p15)} · ceiling {f1(x.lu.sim.p85)}</Typography>
            </Stack>
            <LineupTable lu={x.lu} />
            {x.notes.map((n, k) => <Typography key={k} variant="body2" sx={{ color: TONE[n.tone] || "text.primary" }}>{n.text}</Typography>)}
            <Est>On the simulated slates: beat the assumed cash line on {pc(x.lu.sim.cash)} of them and finished in the top {pc(res.tail)} on {pc(x.lu.sim.top1)}. Estimates for comparing lineups, not odds.</Est>
          </Box>))}
        <Est>Checked {stamp(res.at)} with the app's projections{pool.hasOwnership ? " and the ownership in your file" : ""}.</Est>
      </Box>}
    </Sec>
  );
}

/* The top three imported contests for the lineups just built, inside your fee range and type filters. */
export function BestContests({ fits, contest, pick, n }) {
  if (!fits) return null;
  const ok = new Set(filterContests(fits.map((r) => r.contest), { ...U, n }).map((c) => String(c.id)));
  const top = fits.filter((r) => !r.full && ok.has(String(r.contest.id))), best = top.length ? top[0].back : 0;
  const range = FEES.find((f) => f[1] === U.feeLo && f[2] === U.feeHi), feeTxt = U.feeLo == null && U.feeHi == null ? "" : range ? ` (${range[0]})` : ` ($${U.feeLo == null ? 0 : U.feeLo} to ${U.feeHi == null ? "any" : "$" + U.feeHi})`;
  return (
    <Box sx={{ display: "grid", gap: 0.75 }} data-testid="dfs-best-contests">
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Best contests for these lineups{feeTxt}</Typography>
      {top.slice(0, 3).map((r) => <ContestRow key={r.contest.id} c={r.contest} fit={r} best={best} chosen={String(contest.siteId) === String(r.contest.id)} onUse={() => pick(r.contest, true)} testid="dfs-best-row" />)}
      {!top.length && <Typography variant="body2">No imported contest in your fee range and type has room for these lineups. Widen the range under Find a DraftKings contest.</Typography>}
      <Est>Ranked by Fit (see Find a DraftKings contest). Change the fee range or type there and this list follows.</Est>
    </Box>
  );
}

function Saved({ doc, persist, slate, pool, dk, results, setSlate, download, re }) {
  const [swap, setSwap] = useState({});
  const groups = Object.values(doc.contests).map((c) => ({ c, ls: doc.lineups.filter((l) => l.cid === c.id) })).filter((g) => g.ls.length);
  if (!groups.length) return null;
  const now = Date.now();
  const upd = (id, o) => persist({ ...doc, lineups: doc.lineups.map((l) => (l.id === id ? { ...l, ...o } : l)) });
  const del = (id) => persist({ ...doc, lineups: doc.lineups.filter((l) => l.id !== id) });
  return (
    <Sec id="saved" title="5. Saved lineups, news and late swap" sub="Saved in the app is not the same as entered on the site. Tick a lineup as entered after the site confirms it.">
      {groups.map(({ c, ls }) => { const here = slate && pool && slate.key === c.slateKey && ls[0].saved.slots.some((x) => pool.players.some((p) => p.id === x.id)); const rl = DFS.rules(c.slateKey, { ...(U.over[c.slateKey] || {}) });
        const site = String(c.slateKey || "").split(":")[0] || c.site, grades = Object.fromEntries(ls.map((l) => [l.id, results ? DFS.gradeLineup(l.saved, results, site, rl.single ? rl.slots[0][2] || 1.5 : 1, { savedAt: l.savedAt }) : null]));
        const done = ls.map((l) => grades[l.id]).filter((g) => g && g.complete);
        const again = !here && c.slateId && dk && (dk.slates || []).find((s) => s.id === c.slateId);
        return (<Box key={c.id} sx={{ display: "grid", gap: 1 }} data-testid="dfs-saved-contest">
          <Typography sx={{ fontWeight: 700 }}>{c.name || "Contest"} <Typography component="span" variant="body2" color="text.secondary">· {c.slateLabel} · {money(c.fee)} × {ls.length} = {money((+c.fee || 0) * ls.length)} · {ls.filter((l) => l.entered).length} marked entered</Typography></Typography>
          {!here && done.length < ls.length && <Alert severity="info" sx={{ borderRadius: 2 }} action={again ? <Button color="inherit" onClick={() => setSlate(slateFromDk(again, dk.fetched_at))}>Load it</Button> : null}>Load this slate again to check these lineups for injury news and late swaps.</Alert>}
          {done.length > 0 && <Typography variant="body2" data-testid="dfs-set-scored"><b>Results for this set:</b> {done.length === ls.length ? "" : `${done.length} of ${ls.length} lineups final. `}Best {f1(Math.max(...done.map((g) => g.total)))}, average {f1(done.reduce((s, g) => s + g.total, 0) / done.length)} {SITE[site] || ""} points.</Typography>}
          {ls.map((l, i) => { const lu = here ? DFS.unpack(l.saved, pool, rl) : null, al = here ? DFS.alerts(l.saved, pool) : [], sw = swap[l.id];
            const locked = l.saved.slots.filter((x) => x.startMs && x.startMs <= now).length;
            return (<Box key={l.id} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25, display: "grid", gap: 0.75 }} data-testid="dfs-saved-lineup">
              <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                <Typography sx={{ fontWeight: 700 }}>Lineup {i + 1}</Typography>{l.saved.type && TYPE[l.saved.type] && <Chip size="small" label={TYPE[l.saved.type][0]} color={TYPE[l.saved.type][1]} />}
                {l.saved.script && <Chip size="small" variant="outlined" color="info" label={`Script: ${l.saved.script}`} />}
                <Chip size="small" variant={l.entered ? "filled" : "outlined"} color={l.entered ? "success" : "default"} label={l.entered ? `Marked entered ${stamp(l.enteredAt)}` : "Saved in the app only"} />
                {l.changedAt && <Chip size="small" color="warning" label={`Changed here ${stamp(l.changedAt)}: update it on the site`} />}
              </Stack>
              <Typography variant="body2">{l.saved.slots.map((x) => `${x.slot} ${x.name}`).join(" · ")} · {money(l.saved.salary)} · projected {f1(l.saved.proj)}{locked ? ` · ${locked} spot${locked > 1 ? "s" : ""} locked (game started)` : ""}</Typography>
              {grades[l.id] && grades[l.id].counted > 0 && <Scored g={grades[l.id]} proj={l.saved.proj} />}
              {al.filter((a) => a.level !== "low").map((a, k) => <Alert key={k} severity={a.level === "high" ? "error" : "warning"} sx={{ borderRadius: 2 }}>{a.text}</Alert>)}
              {here && !al.some((a) => a.level !== "low") && <Est>No injury or status change found in the loaded salary file ({stamp(slate.at)}).{al.length ? " " + al.map((a) => a.text).join(" ") : ""}</Est>}
              <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                <FormControlLabel control={<Checkbox checked={!!l.entered} onChange={(e) => upd(l.id, { entered: e.target.checked, enteredAt: e.target.checked ? new Date().toISOString() : null, changedAt: e.target.checked ? null : l.changedAt })} />} label="I entered this on the site" />
                {here && <Button onClick={() => setSwap({ ...swap, [l.id]: DFS.lateSwap(lu, pool, rl, { now: Date.now(), lateSwap: !!c.lateSwap, mode: "fix" }) })} sx={{ minHeight: 44 }} data-testid="dfs-swap-fix">Check swaps for news</Button>}
                {here && <Button onClick={() => setSwap({ ...swap, [l.id]: DFS.lateSwap(lu, pool, rl, { now: Date.now(), lateSwap: !!c.lateSwap, mode: "reoptimize" }) })} sx={{ minHeight: 44 }}>Re-optimize open spots</Button>}
                <Button color="error" onClick={() => del(l.id)} sx={{ minHeight: 44 }}>Remove</Button>
              </Stack>
              {sw && <Box sx={{ bgcolor: "action.hover", borderRadius: 2, p: 1 }} data-testid="dfs-swap">
                {sw.reason && <Typography variant="body2">{sw.reason}</Typography>}
                {sw.changes.map((ch, k) => <Typography key={k} variant="body2">{ch.slot}: <b>{ch.out.name}</b> → <b>{ch.in.name}</b> ({ch.in.pos} {ch.in.team}, {money(ch.in.salary)}, proj {f1(ch.in.proj)}): {ch.why}.</Typography>)}
                {sw.changes.length > 0 && <Stack direction="row" sx={{ gap: 1, mt: 1, flexWrap: "wrap" }}>
                  <Button variant="contained" onClick={async () => { await upd(l.id, { saved: { ...DFS.pack(sw.lineup), type: l.saved.type, sim: null }, changedAt: new Date().toISOString() }); setSwap({ ...swap, [l.id]: null }); toast(`Updated here. Make the same change on ${SITE[slate.site]}: it is not sent for you.`); }} sx={{ minHeight: 44 }}>Apply to the saved lineup</Button>
                  <Button onClick={() => download(`${slate.site === "dk" ? "DraftKings" : "FanDuel"}-swap-lineup-${i + 1}.csv`, DFS.exportUpload([sw.lineup], rl))} sx={{ minHeight: 44 }}>Download this lineup</Button>
                  <Est>New total {money(sw.lineup.salary)} of {money(rl.cap)}.</Est></Stack>}
              </Box>}
            </Box>); })}
        </Box>); })}
      {results && <Est>Scores are the app's own count from the official game stats, using each site's scoring rules as the app has them. A site can score a play differently or correct stats later, and the app never sees contest results: a score here does not say whether an entry won or cashed.</Est>}
    </Sec>
  );
}

/* what a saved lineup's players actually scored (graded by the refresh once a game's stats are posted) */
function Scored({ g, proj }) {
  const n = g.rows.length, wait = g.pending + g.unknown;
  return (
    <Box sx={{ bgcolor: "action.hover", borderRadius: 2, p: 1 }} data-testid="dfs-scored">
      <Typography variant="body2"><b>{g.complete ? `Scored ${f1(g.total)}` : `${f1(g.total)} so far`}</b>{g.complete ? ` · projected ${f1(proj)}` : ` from ${g.counted} of ${n} spots · ${wait} still to be graded · projected ${f1(proj)} in all`}</Typography>
      <Typography variant="body2" color="text.secondary">{g.rows.map((r) => `${r.slot} ${r.name} ${r.state === "final" ? f1(r.pts) : r.state === "nostat" ? "0.0 (no stat line)" : r.state === "pending" ? "…" : "?"}`).join(" · ")}</Typography>
      {g.unknown > 0 && <Est>{g.unknown} spot{g.unknown > 1 ? "s" : ""} could not be matched to a graded game (older than the weeks the app keeps, or the salary file had no game time).</Est>}
    </Box>
  );
}

/* how the projections did against real results, week by week: the only real-world check the app has */
/* Learning from results (owner's item C). The weekly check and the rule live in artifact/dfs.js; this section runs the
   check on request, keeps each week's numbers and the recorded winners in the person's private space, and shows a
   proposal only when the rule is met. Applying one changes that person's own default for single-game slates; the app
   never changes a setting by itself, and a recorded winner is only ever a yardstick. */
const weekName = (k) => "Week " + +String(k).split("-")[1];
const sgn = (v) => (v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1));
const HOW = { home: (w) => `${w.home} controlled the game`, away: (w) => `${w.away} controlled the game`, shootout: () => "a shootout", low: () => "a low-scoring game", close: () => "a close game with an ordinary score" };
const NO_REC = { slate: "", ids: ["", "", "", "", "", ""], contest: "", field: "", shown: "" };
export function applyLearned(applied, changed) { const a = (U.applied = applied || {});
  if (a.twoBacks) U.oneRb = false; else if (changed === "twoBacks") U.oneRb = true;
  if (a.noDstVsQb) U.noDstQb = true; else if (changed === "noDstVsQb") U.noDstQb = false;
  if (changed === "scriptSet" && U.slate && (DFS.rules(U.slate.key) || {}).single) U.mode = a.scriptSet ? "script" : "auto"; }
export function learnState(v, applied) {
  if (applied) return v.propose ? ["Applied", "success"] : ["Applied; no longer meets the rule", "warning"];
  if (v.propose) return ["Proposed", "success"];
  return v.weeks < v.need ? [`No proposal: ${v.weeks} of ${v.need} weeks on record`, "default"] : ["No change: the rule is not met", "default"]; }
export function LearnBox({ doc, persist, model }) {
  const store = useStore(); const [open, setOpen] = useKept("learn", false); const [busy, setBusy] = useState(null); const [err, setErr] = useState(null); const [rec, setRec] = useState(NO_REC);
  const arc = store.dfsArchive, L = DFS.LEARN;
  useEffect(() => { if (open) ensureDfsArchive(); }, [open]);
  const learn = { weeks: {}, winners: [], applied: {}, ...(doc.learn || {}) };
  const list = useMemo(() => (arc ? DFS.archiveList(arc) : []), [arc]);
  const weeks = useMemo(() => (arc ? DFS.learnWeeks(arc) : []), [arc]);
  const sum = useMemo(() => DFS.learnSummary(learn), [doc.learn]);
  const save = (next) => persist({ ...doc, learn: { ...learn, ...next } });
  const todo = weeks.filter((w) => { const d = learn.weeks[w.week]; return w.final > 0 && (!d || d.v !== L.version || d.n + (d.skipped || 0) < w.final); });
  const waiting = weeks.filter((w) => w.final < w.slates), done = Object.keys(learn.weeks).length;
  const check = async (w) => { setErr(null); setBusy({ week: w.week, f: 0, label: "" });
    try { const r = await DFS.weeklyCheck(arc, model, w.week, {}, (f, label) => setBusy({ week: w.week, f, label }), tick);
      if (!r.n) setErr(`No slate of ${weekName(w.week)} could be replayed.`); else await save({ weeks: { ...learn.weeks, [w.week]: { ...r, at: new Date().toISOString() } } }); }
    catch (e) { setErr("The check stopped: " + ((e && e.message) || e)); }
    setBusy(null); };
  const apply = (id, on) => { const a = { ...learn.applied }; if (on) a[id] = new Date().toISOString(); else delete a[id]; applyLearned(a, id); save({ applied: a }); };
  const as = rec.slate ? list.find((a) => a.key === rec.slate) : null, players = as ? as.slate.players.slice().sort((a, b) => b.salary - a.salary) : [];
  const saveWinner = async () => { setErr(null); const picks = rec.ids.map((id, i) => ({ id, captain: i === 0 })).filter((x) => x.id), pre = DFS.winnerCompare(as, picks, null);
    if (!pre.ok) { setErr(pre.problems.join(" ")); return; }
    setBusy({ winner: true, f: 0.3, label: as.label }); await tick(); let ours = null;
    try { const r = await DFS.replaySlate(as, model, { seeds: [L.seeds[0]], candidates: [] }, tick); ours = r && r.ours; } catch (e) { ours = null; }
    const cmp = DFS.winnerCompare(as, picks, ours), by = Object.fromEntries(as.slate.players.map((p) => [p.id, p]));
    const row = { id: "w" + Date.now(), at: new Date().toISOString(), slate: as.key, label: as.label, week: as.week, away: as.away, home: as.home, picks: picks.map((x) => ({ n: by[x.id].name, p: by[x.id].pos, t: by[x.id].team, c: x.captain ? 1 : 0 })),
      contest: rec.contest.trim() || null, field: +rec.field > 0 ? Math.round(+rec.field) : null, shown: rec.shown !== "" && isFinite(+rec.shown) ? +rec.shown : null, cmp };
    await save({ winners: [row, ...learn.winners] }); setRec(NO_REC); setBusy(null); };
  const W = learn.winners, yes = (b) => (b ? "yes" : "no"), tally = (k) => W.filter((w) => w.cmp && w.cmp[k]).length;
  return (
    <Sec id="learn" title="Learning from results" sub="A weekly check of the builder's settings on real results, and the winning lineups you record. Nothing changes unless you apply it."
      action={<Button onClick={() => setOpen(!open)} aria-expanded={open} sx={{ minHeight: 44 }} data-testid="dfs-learn-toggle">{open ? "Hide" : "Open"}</Button>}>
      {open && arc === undefined && <Typography variant="body2" color="text.secondary">Loading past slates…</Typography>}
      {open && arc === null && <Alert severity="warning" sx={{ borderRadius: 2 }}>The record of past slates could not be loaded. Try again later.</Alert>}
      {open && arc && <Box sx={{ display: "grid", gap: 1.5 }} data-testid="dfs-learn-body">
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>The weekly check</Typography>
        <Typography variant="body2">Three alternative settings are rebuilt on every single-game slate that has finished and scored with the real points, next to today's settings. A change is proposed only when it was better in {L.agree} of the last {L.weeks} weeks and the likely range of those weeks together is above zero.</Typography>
        <Why label="How the rule did">How the rule did on 2021–2026 results: it took up a real 3-point improvement in 90% of weeks and never took up the two settings that hurt. An edge of about 1 point is mostly too small for it to see, so “no change” does not prove a setting is worthless.</Why>
        {todo.map((w) => <Button key={w.week} variant="contained" disabled={!!busy} onClick={() => check(w)} sx={{ minHeight: 48 }} data-testid="dfs-learn-check">Check {weekName(w.week)} ({w.final} finished single-game slate{w.final > 1 ? "s" : ""}; a minute or two)</Button>)}
        {busy && <Box data-testid="dfs-learn-busy"><LinearProgress variant="determinate" value={Math.round(100 * (busy.f || 0))} aria-label="Progress of the check" /><Est>{busy.winner ? `Rebuilding the usual five for ${busy.label}…` : `${weekName(busy.week)}: ${busy.label || "starting"}…`} Keep this tab open.</Est></Box>}
        {err && <Alert severity="error" sx={{ borderRadius: 2 }} data-testid="dfs-learn-error">{err}</Alert>}
        <Typography variant="body2" data-testid="dfs-learn-weeks">{done ? `On record: ${Object.keys(learn.weeks).sort().map((k) => `${weekName(k)} (${learn.weeks[k].n} slates)`).join(", ")}.` : "No week has been checked yet."}{!todo.length && done ? " Every finished week is checked." : ""}{waiting.map((w) => ` ${weekName(w.week)}: ${w.final} of ${w.slates} single-game slates on file have finished.`).join("")}</Typography>
        {done > 0 && sum.map((c) => { const v = c.verdict, on = !!learn.applied[c.id], st = learnState(v, on);
          return (<Box key={c.id} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25, display: "grid", gap: 0.5 }} data-testid="dfs-learn-cand">
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}><Typography variant="body2" sx={{ fontWeight: 700 }}>{c.label}</Typography><Chip size="small" color={st[1]} variant={st[1] === "default" ? "outlined" : "filled"} label={st[0]} data-testid="dfs-learn-state" /></Stack>
            <Est>Today: {c.now}.</Est>
            <Typography variant="body2">Best lineup of five: <b>{sgn(v.mean)}</b> points a slate against today's setting (likely range {sgn(v.lo)} to {sgn(v.hi)}; {v.n} slates in {v.weeks} week{v.weeks > 1 ? "s" : ""}). Average lineup: {sgn(c.average.mean)}.</Typography>
            <Typography variant="body2">Weeks it was better: {v.better} of {v.weeks} on record. The rule needs {L.agree} of the last {L.weeks}{v.weeks < L.weeks ? `, so nothing can be proposed for ${L.weeks - v.weeks} more week${L.weeks - v.weeks > 1 ? "s" : ""}` : ""}.</Typography>
            <Est>By week: {c.weeks.map((x) => `${weekName(x.week)} ${sgn(x.best)} (${x.n})`).join(", ")}</Est>
            {(v.propose || on) && <Box>{on ? <Button onClick={() => apply(c.id, false)} sx={{ minHeight: 44 }} data-testid="dfs-learn-undo">Undo (back to: {c.now})</Button>
              : <Button variant="contained" onClick={() => apply(c.id, true)} sx={{ minHeight: 44 }} data-testid="dfs-learn-apply">Make this my default on single-game slates</Button>}</Box>}
          </Box>); })}

        <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 1 }}>Winning lineups you record</Typography>
        <Typography variant="body2">After a contest, enter the lineup that won it. The app shows how far it was from the best possible lineup and from the usual five. It is a yardstick only: settings are never read off winners.</Typography>
        <TextField select label="Finished single-game slate" value={rec.slate} onChange={(e) => { setErr(null); setRec({ ...NO_REC, slate: e.target.value }); }} slotProps={{ htmlInput: { "data-testid": "dfs-win-slate" } }}>
          {list.filter((a) => a.final).slice().reverse().map((a) => <MenuItem key={a.key} value={a.key}>{a.label} · {weekName(a.week)} · {a.away} {a.score[0]}, {a.home} {a.score[1]}</MenuItem>)}</TextField>
        {as && <Box sx={{ display: "grid", gap: 1 }} data-testid="dfs-win-form">
          {rec.ids.map((id, i) => <TextField key={i} select label={i === 0 ? "Captain" : `Player ${i + 1}`} value={id} onChange={(e) => setRec({ ...rec, ids: rec.ids.map((x, j) => (j === i ? e.target.value : x === e.target.value ? id : x)) })} slotProps={{ htmlInput: { "data-testid": "dfs-win-pick" } }}>
            {players.map((p) => <MenuItem key={p.id} value={p.id}>{p.name} · {p.pos} {p.team} · ${p.salary.toLocaleString()} · scored {f1(as.act[p.id])}</MenuItem>)}</TextField>)}
          <TextField label="Contest name (optional)" value={rec.contest} onChange={(e) => setRec({ ...rec, contest: e.target.value })} />
          <Stack direction="row" sx={{ gap: 1 }}><TextField label="Entries (optional)" type="number" value={rec.field} onChange={(e) => setRec({ ...rec, field: e.target.value })} sx={{ flex: 1 }} /><TextField label="Score shown (optional)" type="number" value={rec.shown} onChange={(e) => setRec({ ...rec, shown: e.target.value })} sx={{ flex: 1 }} /></Stack>
          <Button variant="contained" disabled={!!busy || rec.ids.some((x) => !x)} onClick={saveWinner} sx={{ minHeight: 48 }} data-testid="dfs-win-save">Save this winner</Button>
        </Box>}
        {W.map((w) => { const c = w.cmp || {}, cap = w.picks.find((x) => x.c) || w.picks[0];
          return (<Box key={w.id} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25, display: "grid", gap: 0.5 }} data-testid="dfs-win-card">
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{w.label} · {weekName(w.week)}{w.contest ? ` · ${w.contest}` : ""}{w.field ? ` (${w.field.toLocaleString()} entries)` : ""}</Typography>
            <Typography variant="body2">Captain {cap.n} ({cap.p} {cap.t}); {w.picks.filter((x) => x !== cap).map((x) => `${x.n} (${x.p} ${x.t})`).join(", ")}.</Typography>
            <Typography variant="body2">Winner: <b>{f1(c.score)}</b> points by our grading. The best possible lineup scored {f1(c.best)}, so the winner reached {pc(c.shareOfBest)} of it.{w.shown != null ? ` The site showed ${w.shown}${Math.abs(w.shown - c.score) > 0.5 ? ", which differs from our grading: check the players entered." : "."}` : ""}</Typography>
            <Typography variant="body2">{c.ours ? `The usual five for this slate: best ${f1(c.ours.best)} (${pc(c.ours.shareOfWinner)} of the winner, ${pc(c.ours.shareOfBest)} of the best possible), average ${f1(c.ours.avg)}. In the 2021–2026 replay a set of five reached ${pc(L.share)} of the best possible on average.` : "The usual five could not be rebuilt for this slate."}</Typography>
            <Est>{c.final ? `Final: ${w.away} ${c.final[0]}, ${w.home} ${c.final[1]} (${HOW[c.script] ? HOW[c.script](w) : "—"}). ` : ""}Build: {cap.p} at captain; {c.split} split; ${(c.salary || 0).toLocaleString()} used; two running backs from one team: {yes(c.twoBacks)}; defense beside the opposing quarterback at captain: {yes(c.dstVsQbCaptain)}; quarterback with one of his catchers: {yes(c.qbWithCatcher)}.</Est>
            <Box><Button color="inherit" onClick={() => save({ winners: W.filter((x) => x.id !== w.id) })} sx={{ minHeight: 44 }} data-testid="dfs-win-delete">Remove</Button></Box>
          </Box>); })}
        {W.length > 0 && <Est><span data-testid="dfs-win-tally">Across your {W.length} recorded winner{W.length > 1 ? "s" : ""}: two running backs from one team in {tally("twoBacks")}; a running back at captain in {tally("rbCaptain")}. For scale, the best possible lineup had two backs from one team in {pc(L.twoBacks)} of {L.games.toLocaleString()} past single-game slates and a running back at captain in {pc(L.rbCaptain)}. Copying the last four winners would have dropped the one-back rule {pc(L.dropRule)} of the time, though that rule helps on average.</span></Est>}
      </Box>}
    </Sec>);
}

function ReportCard({ results, site }) {
  const weeks = ((results && results.weeks) || []).filter((w) => w.summary && w.summary[site] && w.summary[site].n > 0);
  const [open, setOpen] = useKept("report", false);
  if (!weeks.length) return null;
  const w = weeks[0], s = w.summary, a = s[site], POS = ["QB", "RB", "WR", "TE", "DST", "K"], sh = (v) => (v == null ? "—" : pc(v));
  const col = site === "fd" ? 5 : 4, pj = site === "fd" ? 7 : 6, rated = w.players.filter((r) => r[pj] != null && ["QB", "RB", "WR", "TE"].includes(r[2])).sort((x, y) => (y[col] - y[pj]) - (x[col] - x[pj]));
  const line = (r) => `${r[0]} ${f1(r[col])} (projected ${f1(r[pj])})`;
  return (
    <Sec id="report" title="How the projections did" sub={`Week ${w.week}: ${s.games_graded} of ${s.games} games graded against the official stats, ${SITE[site]} scoring. One week is a small sample.`}
      action={<Button onClick={() => setOpen(!open)} aria-expanded={open} sx={{ minHeight: 44 }} data-testid="dfs-report-toggle">{open ? "Hide" : "Details"}</Button>}>
      <Typography variant="body2" data-testid="dfs-report-headline">{a.n} quarterbacks, running backs, receivers and tight ends who played: projected {f1(a.avg_proj)} on average, scored {f1(a.avg_act)}. Typical miss {f1(a.typical_miss)} points{a.correlation != null ? `; correlation ${a.correlation.toFixed(2)}` : ""}. {sh(a.above_ceil)} finished above their ceiling and {sh(a.below_floor)} below their floor (each is meant to be about 15%).{a.dnp ? ` ${a.dnp} projected players did not play.` : ""}</Typography>
      {s.late_games > 0 && <Est>{s.late_games === s.games_graded ? "All" : s.late_games + " of"} these {s.games_graded} games' projections were first kept after kickoff (the archive started during Week {w.week}). They were built from stats of earlier games only, but they are not a record of what the app showed before the game.{s.before_kickoff ? ` The ${s.before_kickoff.games} game${s.before_kickoff.games > 1 ? "s" : ""} kept before kickoff: ${s.before_kickoff[site].n} players, typical miss ${f1(s.before_kickoff[site].typical_miss)}.` : ""}</Est>}
      {open && <>
        <Box component="table" aria-label="Projection accuracy by position" sx={{ width: "100%", borderCollapse: "collapse", "& td, & th": { py: 0.5, pr: 1, textAlign: "right", fontSize: 14 }, "& th": { color: "text.secondary", fontWeight: 500 }, "& td:first-of-type, & th:first-of-type": { textAlign: "left" } }}>
          <thead><tr><th scope="col">Position</th><th scope="col">Players</th><th scope="col">Projected</th><th scope="col">Scored</th><th scope="col">Typical miss</th><th scope="col">Above ceiling</th><th scope="col">Below floor</th></tr></thead>
          <tbody>{POS.filter((p) => a.by_pos && a.by_pos[p]).map((p) => { const v = a.by_pos[p]; return (
            <tr key={p}><td>{p}</td><td>{v.n}</td><td>{f1(v.avg_proj)}</td><td>{f1(v.avg_act)}</td><td>{f1(v.typical_miss)}</td><td>{sh(v.above_ceil)}</td><td>{sh(v.below_floor)}</td></tr>); })}</tbody>
        </Box>
        {rated.length >= 6 && <Typography variant="body2"><b>Biggest surprises.</b> Scored far more: {rated.slice(0, 3).map(line).join("; ")}. Scored far less: {rated.slice(-3).reverse().map(line).join("; ")}.</Typography>}
        {weeks.length > 1 && <Typography variant="body2"><b>Earlier weeks:</b> {weeks.slice(1).map((x) => `Week ${x.week}: ${x.summary[site].n} players, typical miss ${f1(x.summary[site].typical_miss)}, above ceiling ${sh(x.summary[site].above_ceil)}, below floor ${sh(x.summary[site].below_floor)}`).join(" | ")}</Typography>}
        <Est>Graded {stamp(results.generated_at)} from {results.source}. Kicker estimates are weak and defense estimates modest (see the test numbers in the app's notes); a few dozen players per position is too few to judge one week on its own.</Est>
      </>}
    </Sec>
  );
}
