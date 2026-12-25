import { useEffect, useState } from "react";
import { Box, Button, ButtonBase, Chip, Collapse, LinearProgress, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { FB } from "./store.js";

/* DFS layout pieces (UX pass, Dec 7 2026): research notes folded behind "Why", settings remembered on this device,
   the slate picked for you, "Players to know" lists, and a Build bar that stays in reach. Nothing here changes how
   projections or lineups are made: it only arranges what the page already had. */

const money = (n) => (n == null || !isFinite(n) ? "—" : "$" + Math.round(n).toLocaleString());
const f1 = (v) => (v == null || !isFinite(v) ? "—" : (Math.round(v * 10) / 10).toFixed(1));

/* A research note or method, folded: the result stays on screen and the evidence is one tap away. The text stays in
   the page (hidden), so screen readers reach it after the button and nothing about it is lost. */
export function Why({ children, label = "Why?", testid, sx }) {
  const [open, setOpen] = useState(false);
  return (
    <Box sx={sx}>
      <ButtonBase onClick={() => setOpen(!open)} aria-expanded={open} data-testid={testid ? testid + "-why" : undefined}
        sx={{ typography: "caption", fontWeight: 700, color: "primary.main", minHeight: 36, px: 0.75, ml: -0.75, borderRadius: 1 }}>{open ? "Hide" : label}</ButtonBase>
      <Collapse in={open}><Typography variant="caption" color="text.secondary" component="div" sx={{ display: "block", pb: 0.5 }} data-testid={testid}>{children}</Typography></Collapse>
    </Box>
  );
}

/* Settings kept on this device between visits (a convenience only: a private window or cleared site data starts from
   the defaults). The slate, locks and lineups are not kept here: lineups are saved with "Save in the app". */
const PREFS = "fb.dfs.prefs.v1";
const KINDS = { n: "int", mode: ["auto", "manual", "style", "script"], goal: ["mix", "ceiling"], aggr: "int", risk: "num", value: "num", stack: ["none", "1", "2", "1b", "2b"],
  qCut: "bool", wCut: "bool", oneRb: "bool", noDstQb: "bool", top3: "bool", ownLim: "bool", ownField: "bool", propsOn: "bool", scoreRule: "bool",
  styleSet: ["same", "mix"], more: "bool", style: "str", ctype: ["all", "cash", "gpp"], csort: ["fit", "cut", "field", "fee", "prizes"], feeLo: "numOrNull", feeHi: "numOrNull", roomOnly: "bool",
  hvSims: "int", hvTier: "str", spot: "str", psort: "str" };
const okVal = (k, v) => { const t = KINDS[k]; if (Array.isArray(t)) return t.includes(v);
  return t === "int" ? Number.isInteger(v) && v > 0 && v <= 5000 : t === "num" ? typeof v === "number" && v >= 0 && v <= 1 : t === "bool" ? typeof v === "boolean" : t === "numOrNull" ? v === null || (typeof v === "number" && v >= 0) : typeof v === "string" && v.length < 40; };
export function loadPrefs(U, maxN) {
  let p = null; try { p = JSON.parse(localStorage.getItem(PREFS) || "null"); } catch (e) { p = null; }
  if (!p || typeof p !== "object") return;
  Object.keys(KINDS).forEach((k) => { if (k in p && okVal(k, p[k])) U[k] = p[k]; });
  if (U.n > maxN) U.n = maxN; if (U.aggr > U.n) U.aggr = U.n;
  if (typeof p.slateId === "number" || typeof p.slateId === "string") U.lastSlateId = p.slateId;
}
let lastSaved = "";
export function savePrefs(U) {
  const o = {}; Object.keys(KINDS).forEach((k) => { if (U[k] !== undefined) o[k] = U[k]; });
  o.slateId = (U.slate && U.slate.slateId) || U.lastSlateId || null;
  const s = JSON.stringify(o); if (s === lastSaved) return; lastSaved = s;
  try { localStorage.setItem(PREFS, s); } catch (e) { /* storage off: settings last for this visit only */ }
}

/* The slate to open with: the one you used last if it is still imported, else the next Main classic slate, else the
   upcoming classic slate with the most games, else the most recent one. */
export function pickSlate(slates, lastId, now) {
  if (!slates || !slates.length) return null;
  const last = lastId != null && slates.find((s) => String(s.id) === String(lastId)); if (last) return last;
  const start = (s) => FB.etToUtcMs(s.start_et) || 0, classic = slates.filter((s) => s.format !== "showdown"), up = classic.filter((s) => start(s) > now);
  return up.find((s) => /^main$/i.test(s.label)) || up.slice().sort((a, b) => b.games - a.games)[0]
    || classic.find((s) => /^main$/i.test(s.label)) || classic.slice().sort((a, b) => start(b) - start(a) || b.games - a.games)[0] || slates[0];
}

/* Players to know: short ranked lists from the projections already on the page, with Lock and Out right there. */
const LISTS = [["top", "Top projected"], ["value", "Best value"], ["ceil", "Ceiling"], ["cheap", "Cheap upside"], ["games", "Games"], ["hidden", "Hidden value"]];
const ABOUT = {
  top: "Highest projected points.",
  value: "Projected points per $1,000 of salary, players projected 5 or more.",
  ceil: "Highest ceiling: the 85th percentile of what players projected like him scored.",
  cheap: "Salary at most 10% of the cap, ranked by ceiling per $1,000: the cheap players with the most room to pay off.",
  games: "The slate's games by betting total, the usual place to look for stacks. Bad weather is the forecast at kickoff.",
  hidden: "Players in few of the best simulated lineups who still have real upside (Players page).",
};
export function spotRows(pool, rl, kind) {
  const live = pool.players.filter((p) => p.proj !== null && !p.out && p.salary > 0);
  if (kind === "value") return live.filter((p) => p.proj >= 5).sort((a, b) => b.proj / b.salary - a.proj / a.salary);
  if (kind === "ceil") return live.filter((p) => p.ceil != null).sort((a, b) => b.ceil - a.ceil);
  if (kind === "cheap") return live.filter((p) => p.ceil != null && p.salary <= 0.1 * rl.cap).sort((a, b) => b.ceil / b.salary - a.ceil / a.salary);
  return live.slice().sort((a, b) => b.proj - a.proj);
}
export function slateGames(pool, games) {
  const keys = new Set(pool.players.map((p) => p.game).filter(Boolean)), bad = new Set(((pool.wind && pool.wind.games) || []).map((g) => g.away + "@" + g.home));
  return (games || []).filter((g) => keys.has(g.away + "@" + g.home)).map((g) => ({ ...g, key: g.away + "@" + g.home, bad: bad.has(g.away + "@" + g.home) }))
    .sort((a, b) => (+b.total || 0) - (+a.total || 0));
}
export function Spotlight({ pool, rl, marks, mark, games, hidden, U, re }) {
  const tab = LISTS.some((l) => l[0] === U.spot) ? U.spot : "top", setTab = (v) => { if (v) { U.spot = v; re(); } };
  const rows = tab === "games" || tab === "hidden" ? [] : spotRows(pool, rl, tab).slice(0, 6), G = tab === "games" ? slateGames(pool, games) : [];
  const num = (p) => tab === "value" ? `${f1(p.proj / p.salary * 1000)} per $1K` : tab === "cheap" ? `ceiling ${f1(p.ceil)}, ${f1(p.ceil / p.salary * 1000)} per $1K` : tab === "ceil" ? `ceiling ${f1(p.ceil)}` : `proj ${f1(p.proj)}`;
  return (
    <Box sx={{ display: "grid", gap: 1 }} data-testid="dfs-spotlight">
      <ToggleButtonGroup exclusive size="small" value={tab} onChange={(e, v) => setTab(v)} aria-label="Players to know" sx={{ flexWrap: "wrap", gap: 0.5, "& .MuiToggleButton-root": { border: 1, borderColor: "divider", borderRadius: "16px !important", px: 1.25, minHeight: 36, textTransform: "none", fontWeight: 600 } }}>
        {LISTS.map(([k, l]) => <ToggleButton key={k} value={k} data-testid={`dfs-spot-${k}`}>{l}</ToggleButton>)}
      </ToggleButtonGroup>
      <Typography variant="caption" color="text.secondary">{ABOUT[tab]}</Typography>
      {tab === "games" ? <Box data-testid="dfs-spot-list">{G.length ? G.map((g, i) => (
        <Box key={g.key} sx={{ display: "flex", gap: 1, alignItems: "baseline", flexWrap: "wrap", py: 0.75, borderTop: i ? 1 : 0, borderColor: "divider" }}>
          <Typography sx={{ fontWeight: 700, minWidth: 92 }}>{g.away} @ {g.home}</Typography>
          <Typography variant="body2">total {g.total != null ? g.total : "—"}{g.implied ? ` · ${g.away} ${f1(g.implied[g.away])}, ${g.home} ${f1(g.implied[g.home])}` : ""}{g.kickoff_et ? ` · ${FB.fmtEt(FB.etToUtcMs(g.kickoff_et), {})}` : ""}</Typography>
          {g.bad && <Chip size="small" color="warning" variant="outlined" label="Bad weather" />}
        </Box>)) : <Typography variant="body2">No betting totals for this slate's games yet.</Typography>}</Box>
      : tab === "hidden" ? <Box data-testid="dfs-spot-list">{hidden && hidden.length ? hidden.slice(0, 6).map((r, i) => (
        <Box key={r.id} sx={{ py: 0.75, borderTop: i ? 1 : 0, borderColor: "divider" }}>
          <Typography variant="body2"><b>{r.name}</b> {r.pos} {r.team} · {money(r.salary)} · {r.tier}</Typography>
          <Typography variant="caption" color="text.secondary">In {(100 * r.share).toFixed(1)}% of the best simulated lineups · 90th percentile {f1(r.p90)}</Typography>
        </Box>)) : <Typography variant="body2">Not run yet for this slate.</Typography>}
        <Button href="#dfs-players" sx={{ minHeight: 44, ml: -1 }} data-testid="dfs-spot-hidden-link">{hidden && hidden.length ? "All hidden value picks" : "Find hidden value"} ›</Button></Box>
      : <Box data-testid="dfs-spot-list">{rows.map((p, i) => { const m = marks[p.id];
        return (<Box key={p.id} sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 1, alignItems: "center", py: 0.5, borderTop: i ? 1 : 0, borderColor: "divider" }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 700 }}>{p.name}{p.value ? " ★" : ""} <Typography component="span" variant="body2" color="text.secondary">{p.pos} {p.team}{p.opp ? ` v ${p.opp}` : ""}</Typography></Typography>
            <Typography variant="body2" color="text.secondary">{money(p.salary)} · <Box component="span" sx={{ color: "text.primary", fontWeight: 600 }}>{num(p)}</Box>{tab !== "top" ? ` · proj ${f1(p.proj)}` : p.ceil != null ? ` · ceiling ${f1(p.ceil)}` : ""}{p.q || p.status === "Q" ? " · Questionable" : ""}</Typography>
          </Box>
          <Stack direction="row" sx={{ gap: 0.5 }}>
            <ToggleButton size="small" value="lock" selected={m === "lock"} onChange={() => mark(p.id, "lock")} sx={{ minHeight: 40, px: 1 }} aria-label={`Lock ${p.name} into every lineup`}>Lock</ToggleButton>
            <ToggleButton size="small" value="x" selected={m === "x"} onChange={() => mark(p.id, "x")} sx={{ minHeight: 40, px: 1 }} aria-label={`Leave ${p.name} out`}>Out</ToggleButton>
          </Stack>
        </Box>); })}
        {!rows.length && <Typography variant="body2">No player with a projection fits this list.</Typography>}</Box>}
      {tab !== "games" && tab !== "hidden" && <Button href="#dfs-players" sx={{ minHeight: 44, justifySelf: "start", ml: -1 }} data-testid="dfs-spot-all">All {pool.stats.matched} players ›</Button>}
    </Box>
  );
}

/* The Build button kept in reach: shown at the bottom of the screen while the page's own Build button is off screen
   (or on the Players page). From Players it goes back to Build and builds with the locks just made. */
export function BuildBar({ label, sub, busy, disabled, onBuild, always }) {
  const [show, setShow] = useState(!!always);
  useEffect(() => {
    if (always) { setShow(true); return undefined; }
    const on = () => { const el = document.querySelector("[data-testid=dfs-go]") || document.querySelector("[data-testid=dfs-easy-go]"), res = document.querySelector("[data-testid=dfs-results]");
      if (!el) { setShow(false); return; } const r = el.getBoundingClientRect(), r2 = res && res.getBoundingClientRect();
      setShow((r.bottom < 0 || r.top > window.innerHeight - 90) && !(r2 && r2.top < window.innerHeight && r2.bottom > 0)); };
    on(); window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on); const t = setInterval(on, 800);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); clearInterval(t); };
  }, [always]);
  if (!show && !busy) return null;
  return (
    <Box sx={{ position: "fixed", left: 0, right: 0, bottom: "calc(68px + env(safe-area-inset-bottom, 0px))", zIndex: 1050, px: "max(12px, env(safe-area-inset-left, 0px))", pointerEvents: "none" }}>
      <Paper elevation={6} sx={{ maxWidth: 720, mx: "auto", borderRadius: 3, px: 1.5, py: 1, display: "flex", alignItems: "center", gap: 1.5, pointerEvents: "auto" }} data-testid="dfs-buildbar">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {busy ? <><Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>Building… {Math.round(busy[0] * 100)}%</Typography><LinearProgress variant="determinate" value={Math.round(busy[0] * 100)} sx={{ mt: 0.5 }} /></>
            : <><Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{sub}</Typography></>}
        </Box>
        {!busy && <Button variant="contained" onClick={onBuild} disabled={disabled} sx={{ minHeight: 44, flexShrink: 0 }} data-testid="dfs-go-bar">{label}</Button>}
      </Paper>
    </Box>
  );
}
