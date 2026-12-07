import { Box, Stack, TextField, Typography } from "@mui/material";
import LINES from "../../artifact/line_moves.js";
import { FB } from "./store.js";
import { Adj, sw, Est } from "./dfs.jsx";
import { Why } from "./dfs_ux.jsx";

/* Game lines on the DFS page (Dec 7 2026, new file on top of live Version 232). Shows the line each game's projections
   were made with, any newer line in the odds feed, and lets you type your own total or spread for a game. A moved line
   adjusts that game's players by the app model's own rate (artifact/line_moves.js). Nothing here is sent anywhere. */
export const LM = { on: true, edit: {}, v: 0 };   // kept while you move between tabs
const bump = () => { LM.v++; };

// the lines buildPool should use: newer feed lines (switch on), then anything you typed, which wins
export function linesFor(proj, feed) {
  const out = LM.on ? { ...LINES.feedLines(proj, feed) } : {}, base = LINES.baseLines(proj);
  Object.entries(LM.edit).forEach(([gid, e]) => { if (!base[gid]) return; const t = e.total === "" || e.total == null ? null : +e.total, hs = e.spread === "" || e.spread == null ? null : +e.spread;
    if ((t === null || !isFinite(t)) && (hs === null || !isFinite(hs))) return;
    const cur = out[gid] || base[gid]; out[gid] = { total: t !== null && isFinite(t) ? t : cur.total, spread: hs !== null && isFinite(hs) ? -hs : cur.spread, src: "you" }; });
  return out;
}
export const lineAdjFor = (proj, feed) => (proj ? LINES.makeAdj(proj, linesFor(proj, feed)) : null);

const pct = (k) => `${k >= 1 ? "+" : ""}${Math.round((k - 1) * 1000) / 10}%`;
export function LineMoveLine({ pool, proj, feed, re }) {
  if (!proj || !pool) return null;
  const base = LINES.baseLines(proj), fl = LINES.feedLines(proj, feed);
  const keys = new Set(pool.players.map((p) => p.game).filter(Boolean));
  const games = Object.entries(base).filter(([, b]) => keys.has(`${b.away}@${b.home}`) || keys.has(`${b.away === "LA" ? "LAR" : b.away}@${b.home === "LA" ? "LAR" : b.home}`));
  if (!games.length) return null;
  const moved = pool.players.filter((p) => p.lineMove).sort((a, b) => Math.abs(b.proj - b.preLine) - Math.abs(a.proj - a.preLine));
  const T = LINES.LINE_TEST, Sx = LINES.LINE_SENS, nFeed = Object.keys(fl).length, nYours = Object.values(LM.edit).filter((e) => (e.total !== "" && e.total != null) || (e.spread !== "" && e.spread != null)).length;
  const head = moved.length ? `${moved.length} players adjusted for a moved line` : nFeed && !LM.on ? "newer lines in the feed, not applied" : "no line has moved since the projections";
  return (<Adj testid="dfs-line-moves" label="Lines" head={<><b>Game lines:</b> {head}{nYours ? ` (${nYours} typed by you)` : ""}</>}
    control={nFeed ? sw(LM.on, (v) => { LM.on = v; bump(); re(); }, "dfs-line-on", "Use newer lines from the odds feed") : null}>
    {nFeed > 0 && <Typography variant="body2">The switch: use newer lines from the odds feed ({nFeed} game{nFeed > 1 ? "s" : ""}).</Typography>}
    {games.map(([gid, b]) => { const f = fl[gid], ed = LM.edit[gid] || {};
      return (<Box key={gid} sx={{ display: "grid", gap: 0.5 }} data-testid="dfs-line-game">
        <Typography variant="body2"><b>{b.away} at {b.home}:</b> projections used {LINES.fmtLine(b.total, b.spread, b.home, b.away)}.
          {f ? ` Newer from ${f.book || "the feed"}${f.at ? ` (${FB.fmtEt(Date.parse(f.at), {})} ET)` : ""}: ${LINES.fmtLine(f.total, f.spread, b.home, b.away)}.` : ""}</Typography>
        <Stack direction="row" spacing={1}>
          <TextField size="small" label="Your total" value={ed.total ?? ""} placeholder={b.total == null ? "" : String(b.total)} slotProps={{ htmlInput: { inputMode: "decimal", "data-testid": `dfs-line-total-${gid}` } }} sx={{ width: 120 }}
            onChange={(e) => { LM.edit = { ...LM.edit, [gid]: { ...ed, total: e.target.value } }; bump(); re(); }} />
          <TextField size="small" label={`${b.home} spread`} value={ed.spread ?? ""} placeholder={b.spread == null ? "" : String(-b.spread)} slotProps={{ htmlInput: { inputMode: "decimal", "data-testid": `dfs-line-spread-${gid}` } }} sx={{ width: 120 }}
            onChange={(e) => { LM.edit = { ...LM.edit, [gid]: { ...ed, spread: e.target.value } }; bump(); re(); }} />
        </Stack>
      </Box>); })}
    <Est>Spread as the sportsbooks show it: {"-"}7 means the home team is favored by 7.{moved.length ? ` Adjusted: ${moved.slice(0, 6).map((p) => `${p.name} ${pct(p.lineMove.keep)}`).join(", ")}${moved.length > 6 ? ` and ${moved.length - 6} more` : ""}.` : ""}</Est>
    <Why label="How much a line moves players">Each point of total moves quarterbacks {Sx.QB.t}%, receivers about {Sx.WR.t}%, running backs {Sx.RB.t}% up and defenses {Math.abs(Sx.DST.t)}% down; each point a team is favored by moves its running backs {Sx.RB.s}% and its defense {Sx.DST.s}%. That is the app model's own rate on {T.n.WR.toLocaleString()} receiver and {T.n.RB.toLocaleString()} running back games, 2023–2026. On real results, players on teams with a high betting total beat their projections by about 5%, so these rates are if anything small. Estimates only.</Why>
  </Adj>);
}
